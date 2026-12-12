const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function validRoomCode(code) {
  return typeof code === "string" && /^[A-Z]{5}$/.test(code);
}

// FIREBASE AUTHENTICATION
async function authenticate(request, env) {
  const header = request.headers.get("Authorization") || "";
  let token = header.startsWith("Bearer ")
    ? header.slice(7)
    : "";

  // The beforeunload request uses text/plain to avoid a CORS preflight.
  // Its Firebase ID token is therefore included in the JSON request body.
  if (!token) {
    try {
      const payload = await request.clone().json();
      token =
        typeof payload.idToken === "string"
          ? payload.idToken
          : "";
    } catch {
      // Return the standard authentication error below.
    }
  }

  if (!token) {
    throw new Error("Authentication required.");
  }

  const result = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
    }
  );

  if (!result.ok) {
    throw new Error("Invalid Firebase authentication.");
  }

  const data = await result.json();
  const uid = data.users?.[0]?.localId;

  if (!uid) {
    throw new Error("Could not identify player.");
  }

  return { uid, token };
}

// READ FIREBASE ROOM
async function getFirebaseRoom(env, roomCode, token) {
  const url =
    `${env.FIREBASE_DATABASE_URL}/rooms/${roomCode}.json` +
    `?auth=${encodeURIComponent(token)}`;

  const result = await fetch(url);

  if (!result.ok) {
    throw new Error("Could not read Firebase room.");
  }

  return result.json();
}

// UPDATE FIREBASE ROOM STATUS
async function updateFirebaseRoomStatus(env, roomCode, token, status) {
  const url =
    `${env.FIREBASE_DATABASE_URL}/rooms/${roomCode}/status.json` +
    `?auth=${encodeURIComponent(token)}`;

  const result = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(status),
  });

  if (!result.ok) {
    throw new Error("Could not update Firebase room status.");
  }
}

// UPDATE FIREBASE ROOM STATUS WITH SERVICE-ACCOUNT PERMISSIONS.
// Used when a host action must update a field that client Firebase
// security rules intentionally do not permit the host to change.
async function updateFirebaseRoomStatusAsAdmin(env, roomCode, status) {
  const accessToken = await getFirebaseAdminToken(env);

  const url =
    `${env.FIREBASE_DATABASE_URL}/rooms/${roomCode}/status.json` +
    `?access_token=${encodeURIComponent(accessToken)}`;

  const result = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(status),
  });

  if (!result.ok) {
    const errorBody = await result.text();
    throw new Error(
      `Could not update Firebase room status: HTTP ${result.status} - ${errorBody}`
    );
  }
}

// SHUFFLE
function shuffle(array) {
  const result = [...array];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

// SECRET HITLER ROLE DISTRIBUTION
function assignRoles(players) {
  const count = players.length;
  const fascists = count <= 6 ? 1 : count <= 8 ? 2 : 3;
  const liberals = count - fascists - 1;

  const roles = shuffle([
    ...Array(liberals).fill("Liberal"),
    ...Array(fascists).fill("Fascist"),
    "Hitler",
  ]);

  const assigned = players.map(([slot, player], index) => ({
    slot,
    uid: player.uid,
    playerName: player.name,
    role: roles[index],
  }));

  return assigned.map((player) => {
    let teammates = [];

    if (count <= 6) {
      if (player.role === "Hitler" || player.role === "Fascist") {
        teammates = assigned.filter(
          (other) =>
            other.uid !== player.uid &&
            (other.role === "Hitler" || other.role === "Fascist")
        );
      }
    } else if (player.role === "Fascist") {
      teammates = assigned.filter(
        (other) =>
          other.uid !== player.uid &&
          (other.role === "Hitler" || other.role === "Fascist")
      );
    }

    return {
      ...player,
      teammates: teammates.map((mate) => ({
        name: mate.playerName,
        role: mate.role,
      })),
    };
  });
}

// START GAME
async function startGame(request, env, user) {
  const { roomCode } = await request.json();

  if (!validRoomCode(roomCode)) {
    return response({ error: "Invalid room code." }, 400);
  }

  const room = await getFirebaseRoom(env, roomCode, user.token);

  if (!room || room.hostUid !== user.uid) {
    return response({
      error: "Only the host can start the game.",
    }, 403);
  }

  if (room.status !== "waiting") {
    return response({ error: "Room is not waiting." }, 400);
  }

  const players = Object.entries(room.players || {}).sort(
    ([a], [b]) =>
      Number(a.replace("slot", "")) -
      Number(b.replace("slot", ""))
  );

  const count = Number(room.playerCount);

  if (count < 5 || count > 10 || players.length !== count) {
    return response({ error: "Invalid player count." }, 400);
  }

  if (
    players.some(
      ([, player]) =>
        player.claimed !== true || !player.uid || !player.name
    )
  ) {
    return response({
      error: "Every player must join first.",
    }, 400);
  }

  if (!players.some(([, player]) => player.uid === user.uid)) {
    return response({
      error: "Host must join as a player.",
    }, 403);
  }

  const assignments = assignRoles(players);

  const statements = [
    env.DB.prepare(`
      INSERT INTO game_rooms
      (
        room_code,
        host_uid,
        player_count,
        status,
        started_at,
        checked_slots,
        search_owners,
        lock_until,
        permanent_lock
      )
      VALUES (?, ?, ?, 'started', ?, '{}', '{}', 0, 0)
    `).bind(roomCode, user.uid, count, Date.now()),
    env.DB.prepare(`
      INSERT INTO room_activity (room_code, host_uid, last_active)
      VALUES (?, ?, ?)
      ON CONFLICT(room_code) DO UPDATE SET
        host_uid = excluded.host_uid,
        last_active = excluded.last_active
    `).bind(roomCode, user.uid, Date.now()),
  ];

  for (const player of assignments) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO game_players
        (room_code, slot, uid, player_name, role, teammates_json)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(
        roomCode,
        player.slot,
        player.uid,
        player.playerName,
        player.role,
        JSON.stringify(player.teammates)
      )
    );
  }

  try {
    await env.DB.batch(statements);

    await updateFirebaseRoomStatus(
      env,
      roomCode,
      user.token,
      "started"
    );
  } catch (error) {
    console.error("Start game error:", error);

    await env.DB.batch([
      env.DB.prepare(
        "DELETE FROM game_players WHERE room_code = ?"
      ).bind(roomCode),
      env.DB.prepare(
        "DELETE FROM game_rooms WHERE room_code = ?"
      ).bind(roomCode),
    ]).catch((cleanupError) => {
      console.error("Cleanup error:", cleanupError);
    });

    return response({
      error: "Could not start game. " + error.message,
    }, 500);
  }

  return response({
    success: true,
    status: "started",
    investigationEnabled: false,
    playerCount: count,
    playerSlots: assignments.map((player) => ({
      slot: player.slot,
      name: player.playerName,
    })),
  });
}

// END ROOM — HOST ONLY
// END ROOM — HOST ONLY — DELETE EVERYTHING
async function endGame(request, env, user) {
  const { roomCode } = await request.json();

  if (!validRoomCode(roomCode)) {
    return response({ error: "Invalid room code." }, 400);
  }

  const room = await getFirebaseRoom(env, roomCode, user.token);

  if (!room || room.hostUid !== user.uid) {
    return response({
      error: "Only the host can end this room.",
    }, 403);
  }

  if (room.status !== "waiting" && room.status !== "started") {
    return response({
      error: "This room cannot be ended.",
    }, 400);
  }

  try {
    await deleteRoomCompletely(env, roomCode);

    return response({
      success: true,
      deleted: true,
      roomCode,
    });
  } catch (error) {
    console.error("End room deletion failed:", error);

    return response({
      error: "Could not completely delete the room. " + error.message,
    }, 500);
  }
}

// HOST ACTIVITY HEARTBEAT
async function hostHeartbeat(request, env, user) {
  const { roomCode } = await request.json();

  if (!validRoomCode(roomCode)) {
    return response({ error: "Invalid room code." }, 400);
  }

  const room = await getFirebaseRoom(env, roomCode, user.token);

  if (!room || room.hostUid !== user.uid) {
    return response({ error: "Only the host can send this heartbeat." }, 403);
  }

  if (room.status !== "waiting" && room.status !== "started") {
    return response({ error: "This room is no longer active." }, 410);
  }

  await env.DB.prepare(`
    INSERT INTO room_activity (room_code, host_uid, last_active)
    VALUES (?, ?, ?)
    ON CONFLICT(room_code) DO UPDATE SET
      host_uid = excluded.host_uid,
      last_active = excluded.last_active
  `).bind(roomCode, user.uid, Date.now()).run();

  return response({ success: true });
}

// DELETE A ROOM AND ALL ASSOCIATED GAME DATA.
async function deleteRoomCompletely(env, roomCode) {
  let accessToken;

  try {
    accessToken = await getFirebaseAdminToken(env);
  } catch (error) {
    console.error("FIREBASE ADMIN TOKEN ERROR:", error.message);
    throw error;
  }

  const firebaseUrl =
    `${env.FIREBASE_DATABASE_URL}/rooms/${roomCode}.json`;

  const authenticatedUrl =
    `${firebaseUrl}?access_token=${encodeURIComponent(accessToken)}`;

  const firebaseResult = await fetch(authenticatedUrl, {
    method: "DELETE",
  });

  if (!firebaseResult.ok) {
    const errorBody = await firebaseResult.text();

    console.error("FIREBASE DELETE FAILED:", {
      roomCode,
      status: firebaseResult.status,
      statusText: firebaseResult.statusText,
      response: errorBody,
    });

    throw new Error(
      `Firebase DELETE failed: HTTP ${firebaseResult.status} - ${errorBody}`
    );
  }

  await env.DB.batch([
    env.DB.prepare(
      "DELETE FROM player_investigations WHERE room_code = ?"
    ).bind(roomCode),

    env.DB.prepare(
      "DELETE FROM game_players WHERE room_code = ?"
    ).bind(roomCode),

    env.DB.prepare(
      "DELETE FROM game_rooms WHERE room_code = ?"
    ).bind(roomCode),

    env.DB.prepare(
      "DELETE FROM room_activity WHERE room_code = ?"
    ).bind(roomCode),

    env.DB.prepare(
      "DELETE FROM pending_room_closures WHERE room_code = ?"
    ).bind(roomCode),

    env.DB.prepare(
      "DELETE FROM host_page_sessions WHERE room_code = ?"
    ).bind(roomCode),

    env.DB.prepare(
      "DELETE FROM host_page_tab_sessions WHERE room_code = ?"
    ).bind(roomCode),
  ]);

  console.log(`Successfully deleted room ${roomCode} from Firebase and D1.`);
}

// NAME SELECTION HOST CLOSE — FIVE-SECOND GRACE PERIOD.
// This endpoint only deletes rooms whose Firebase status is "waiting".
// NAME SELECTION HOST CLOSE — MULTI-TAB SUPPORT
async function scheduleHostClose(request, env, user, ctx) {
  const { roomCode, sessionId } = await request.json();

  if (
    !validRoomCode(roomCode) ||
    typeof sessionId !== "string" ||
    !sessionId
  ) {
    return response({ error: "Invalid close request." }, 400);
  }

  const room = await getFirebaseRoom(env, roomCode, user.token);

  if (!room || room.hostUid !== user.uid) {
    return response(
      { error: "Only the host can close this room." },
      403
    );
  }

  if (room.status !== "waiting") {
    return response({
      error: "The five-second close applies only during Name Selection."
    }, 409);
  }

  // Remove only the tab that is closing.
  await env.DB.prepare(`
    DELETE FROM host_page_tab_sessions
    WHERE room_code = ?
      AND host_uid = ?
      AND session_id = ?
  `).bind(roomCode, user.uid, sessionId).run();

  // Count remaining host tabs.
  const activeTabs = await env.DB.prepare(`
    SELECT COUNT(*) AS total
    FROM host_page_tab_sessions
    WHERE room_code = ?
      AND host_uid = ?
  `).bind(roomCode, user.uid).first();

  // If another tab is open, keep the room alive.
  if (Number(activeTabs?.total || 0) > 0) {
    await env.DB.prepare(`
      DELETE FROM pending_room_closures
      WHERE room_code = ?
    `).bind(roomCode).run();

    return response({
      success: true,
      deletionScheduled: false,
      remainingTabs: Number(activeTabs.total)
    });
  }

  // No tabs remain: start five-second countdown.
  const closeToken = crypto.randomUUID();

  await env.DB.prepare(`
    INSERT INTO pending_room_closures
      (room_code, host_uid, close_token, scheduled_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(room_code) DO UPDATE SET
      host_uid = excluded.host_uid,
      close_token = excluded.close_token,
      scheduled_at = excluded.scheduled_at
  `).bind(
    roomCode,
    user.uid,
    closeToken,
    Date.now()
  ).run();

  ctx.waitUntil((async () => {
    await new Promise(resolve => setTimeout(resolve, 5000));

    const pending = await env.DB.prepare(`
      SELECT host_uid, close_token
      FROM pending_room_closures
      WHERE room_code = ?
    `).bind(roomCode).first();

    if (
      !pending ||
      pending.host_uid !== user.uid ||
      pending.close_token !== closeToken
    ) {
      return;
    }

    // Recheck room and all registered tabs.
    const [latestRoom, latestTabs] = await Promise.all([
      getFirebaseRoom(env, roomCode, user.token).catch(() => null),

      env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM host_page_tab_sessions
        WHERE room_code = ?
          AND host_uid = ?
      `).bind(roomCode, user.uid).first()
    ]);

    if (
      !latestRoom ||
      latestRoom.status !== "waiting" ||
      Number(latestTabs?.total || 0) > 0
    ) {
      await env.DB.prepare(`
        DELETE FROM pending_room_closures
        WHERE room_code = ?
          AND close_token = ?
      `).bind(roomCode, closeToken).run();

      return;
    }

    try {
      await deleteRoomCompletely(env, roomCode);

      console.log(
        `Deleted Name Selection room after all host tabs closed: ${roomCode}`
      );
    } catch (error) {
      console.error(
        `Could not delete room ${roomCode}:`,
        error
      );
    }
  })());

  return response({
    success: true,
    deletionScheduledInMs: 5000
  });
}

// NAME SELECTION HOST RECONNECT — CANCEL PENDING CLOSE.
// NAME SELECTION HOST RECONNECT — MULTI-TAB SUPPORT
async function hostReconnect(request, env, user) {
  const { roomCode, sessionId } = await request.json();

  if (
    !validRoomCode(roomCode) ||
    typeof sessionId !== "string" ||
    !sessionId
  ) {
    return response({ error: "Invalid reconnect request." }, 400);
  }

  const room = await getFirebaseRoom(env, roomCode, user.token);

  if (!room || room.hostUid !== user.uid) {
    return response({
      error: "Only the host can reconnect to this room."
    }, 403);
  }

  if (room.status !== "waiting") {
    return response({
      success: true,
      closeCancellationRequired: false
    });
  }

  await env.DB.batch([
    // Cancel pending room deletion.
    env.DB.prepare(`
      DELETE FROM pending_room_closures
      WHERE room_code = ?
        AND host_uid = ?
    `).bind(roomCode, user.uid),

    // Register this tab independently.
    env.DB.prepare(`
      INSERT INTO host_page_tab_sessions
        (room_code, host_uid, session_id, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(room_code, session_id) DO UPDATE SET
        host_uid = excluded.host_uid,
        created_at = excluded.created_at
    `).bind(
      roomCode,
      user.uid,
      sessionId,
      Date.now()
    ),

    // Preserve existing room activity tracking.
    env.DB.prepare(`
      INSERT INTO room_activity (room_code, host_uid, last_active)
      VALUES (?, ?, ?)
      ON CONFLICT(room_code) DO UPDATE SET
        host_uid = excluded.host_uid,
        last_active = excluded.last_active
    `).bind(roomCode, user.uid, Date.now())
  ]);

  return response({
    success: true,
    closeCancellationRequired: true
  });
}

// ENABLE INVESTIGATION — HOST ONLY
async function enableInvestigation(request, env, user) {
  const { roomCode } = await request.json();

  if (!validRoomCode(roomCode)) {
    return response({ error: "Invalid room code." }, 400);
  }

  const game = await env.DB.prepare(`
    SELECT
      host_uid,
      player_count,
      status,
      investigation_enabled,
      checked_slots,
      lock_until,
      permanent_lock
    FROM game_rooms
    WHERE room_code = ?
  `).bind(roomCode).first();

  if (!game || game.status !== "started") {
    return response({ error: "Game not found or has ended." }, 404);
  }

  if (game.host_uid !== user.uid) {
    return response({
      error: "Only the host can enable investigation.",
    }, 403);
  }

  if (Number(game.player_count) <= 6) {
    return response({
      error: "Investigation is unavailable in 5–6 player games.",
    }, 403);
  }

  if (game.investigation_enabled) {
    return response({
      success: true,
      investigationEnabled: true,
    });
  }

  const checked = JSON.parse(game.checked_slots || "{}");
  const checkedCount = Object.values(checked).filter(Boolean).length;
  const largeGame = Number(game.player_count) >= 9;
  const now = Date.now();

  if (game.permanent_lock || (!largeGame && checkedCount >= 1)) {
    return response({
      error: "The investigation limit has been reached.",
    }, 403);
  }

  if (largeGame && checkedCount >= 2) {
    return response({
      error: "The investigation limit has been reached.",
    }, 403);
  }

  // After the first unique search in a 9–10 player game,
  // the host must wait for the complete two-minute lock.
  if (
    largeGame &&
    checkedCount === 1 &&
    Number(game.lock_until || 0) > now
  ) {
    return response({
      error: "The two-minute investigation lock is still active.",
      remainingMs: Number(game.lock_until) - now,
    }, 403);
  }

  const result = await env.DB.prepare(`
    UPDATE game_rooms
    SET investigation_enabled = 1
    WHERE room_code = ?
      AND host_uid = ?
      AND status = 'started'
      AND investigation_enabled = 0
      AND permanent_lock = 0
      AND lock_until = ?
  `).bind(
    roomCode,
    user.uid,
    game.lock_until
  ).run();

  if (result.meta.changes === 0) {
    return response({
      error: "Could not enable investigation. Please refresh and try again.",
    }, 409);
  }

  return response({
    success: true,
    investigationEnabled: true,
  });
}

// GET MY ROLE
async function getMyRole(request, env, user) {
  const { roomCode } = await request.json();

  if (!validRoomCode(roomCode)) {
    return response({ error: "Invalid room code." }, 400);
  }

  const player = await env.DB.prepare(`
    SELECT
      slot,
      player_name,
      role,
      teammates_json
    FROM game_players
    WHERE room_code = ? AND uid = ?
  `).bind(roomCode, user.uid).first();

  if (!player) {
    return response({
      error: "You are not part of this game.",
    }, 403);
  }

  const investigations = await env.DB.prepare(`
    SELECT target_slot, party
    FROM player_investigations
    WHERE room_code = ? AND investigator_uid = ?
  `).bind(roomCode, user.uid).all();

  return response({
    slot: player.slot,
    playerName: player.player_name,
    role: player.role,
    teammates: JSON.parse(player.teammates_json || "[]"),
    investigations: investigations.results,
  });
}

// GET GAME STATE
async function getGameState(request, env, user) {
  const { roomCode } = await request.json();

  if (!validRoomCode(roomCode)) {
    return response({ error: "Invalid room code." }, 400);
  }

  const game = await env.DB.prepare(`
    SELECT
      player_count,
      status,
      investigation_enabled,
      checked_slots,
      search_owners,
      lock_until,
      permanent_lock
    FROM game_rooms
    WHERE room_code = ?
  `).bind(roomCode).first();

  if (!game) {
    return response({ error: "Game not found." }, 404);
  }

  const membership = await env.DB.prepare(`
    SELECT slot
    FROM game_players
    WHERE room_code = ? AND uid = ?
  `).bind(roomCode, user.uid).first();

  if (!membership) {
    return response({ error: "You are not in this game." }, 403);
  }

  const players = await env.DB.prepare(`
    SELECT slot, player_name AS name,uid
    FROM game_players
    WHERE room_code = ?
    ORDER BY CAST(SUBSTR(slot, 5) AS INTEGER)
  `).bind(roomCode).all();

  const investigations = await env.DB.prepare(`
    SELECT target_slot, party
    FROM player_investigations
    WHERE room_code = ? AND investigator_uid = ?
  `).bind(roomCode, user.uid).all();

  const checkedSlots = JSON.parse(game.checked_slots || "{}");
  const searchOwners = JSON.parse(game.search_owners || "{}");
  const playerNamesByUid = Object.fromEntries(
    players.results.map(({ uid, name }) => [uid, name])
  );

  const investigatedBy = Object.fromEntries(
    Object.entries(searchOwners)
      .filter(([slot, owner]) => checkedSlots[slot] && playerNamesByUid[owner])
      .map(([slot, owner]) => [slot, playerNamesByUid[owner]])
  );

  const myCheckedSlots = {};

  for (const [slot, owner] of Object.entries(searchOwners)) {
    if (owner === user.uid) {
      myCheckedSlots[slot] = true;
    }
  }

  // Convert investigation rows into an object keyed by player slot.
  const myInvestigations = Object.fromEntries(
    investigations.results.map(({ target_slot, party }) => [
      target_slot,
      party,
    ])
  );

  return response({
    status: game.status,
    playerCount: game.player_count,
    investigationEnabled: Boolean(game.investigation_enabled),
    playerSlots: players.results,
    myInvestigations,
    investigatedBy,
    searchState: {
      checkedSlots,
      myCheckedSlots,
      lockUntil: game.lock_until,
      permanentLock: Boolean(game.permanent_lock),
    },
  });
}

// SEARCH A PLAYER
async function searchPlayer(request, env, user) {
  const { roomCode, targetSlot } = await request.json();

  if (
    !validRoomCode(roomCode) ||
    !/^slot([1-9]|10)$/.test(targetSlot || "")
  ) {
    return response({
      error: "Invalid search request.",
    }, 400);
  }

  const membership = await env.DB.prepare(`
    SELECT uid
    FROM game_players
    WHERE room_code = ? AND uid = ?
  `).bind(roomCode, user.uid).first();

  if (!membership) {
    return response({
      error: "You are not in this game.",
    }, 403);
  }

  const target = await env.DB.prepare(`
    SELECT role
    FROM game_players
    WHERE room_code = ?
      AND slot = ?
      AND uid != ?
  `).bind(roomCode, targetSlot, user.uid).first();

  if (!target) {
    return response({
      error: "Player not found or you cannot investigate yourself.",
    }, 404);
  }

  const now = Date.now();

  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await env.DB.prepare(`
      SELECT
        status,
        player_count,
        investigation_enabled,
        checked_slots,
        search_owners,
        lock_until,
        permanent_lock
      FROM game_rooms
      WHERE room_code = ?
    `).bind(roomCode).first();

    if (!current) {
      return response({ error: "Game not found." }, 404);
    }

    if (current.status !== "started") {
      return response({
        error: "This game has ended.",
      }, 410);
    }

    if (Number(current.player_count) <= 6) {
    return response({
      error: "Investigation is unavailable in 5–6 player games.",
    }, 403);
  }

    const largeGame = Number(current.player_count) >= 9;
    const checked = JSON.parse(current.checked_slots || "{}");
    const owners = JSON.parse(current.search_owners || "{}");

    const alreadyChecked = Boolean(checked[targetSlot]);

    // Only the original investigator can revisit a searched player.
    if (alreadyChecked && owners[targetSlot] !== user.uid) {
      return response({
        error: "This player has already been searched by another player.",
      }, 403);
    }

    if (alreadyChecked && owners[targetSlot] === user.uid) {
      const party =
        target.role === "Liberal" ? "Liberal" : "Fascist";

      await env.DB.prepare(`
        INSERT OR REPLACE INTO player_investigations
        (room_code, investigator_uid, target_slot, party, investigated_at)
        VALUES (?, ?, ?, ?, ?)
      `).bind(
        roomCode,
        user.uid,
        targetSlot,
        party,
        Date.now()
      ).run();

      return response({ party });
    }

    if (!current.investigation_enabled) {
      return response({
        error: "Investigation is disabled. The host must enable it.",
      }, 403);
    }

    const checkedCount =
      Object.values(checked).filter(Boolean).length;

    // 5–8 players: only one unique investigation.
    if (!largeGame && checkedCount >= 1) {
      return response({
        error: "Further investigations are locked.",
      }, 403);
    }

    // 9–10 players: permanent lock after the second unique investigation.
    if (largeGame && current.permanent_lock) {
      return response({
        error: "Investigation limit reached.",
      }, 403);
    }

    // 9–10 players: enforce the first two-minute lock.
    if (
      largeGame &&
      checkedCount === 1 &&
      Number(current.lock_until || 0) > now
    ) {
      return response({
        error: "Other players are temporarily locked.",
      }, 403);
    }

    checked[targetSlot] = true;
    owners[targetSlot] = user.uid;

    let lockUntil = Number(current.lock_until || 0);
    let permanentLock = Number(current.permanent_lock || 0);
    let investigationEnabled = 1;

    if (!largeGame) {
      permanentLock = 1;
    } else if (checkedCount === 0) {
      // First unique investigation:
      // Start the two-minute timer and disable investigation.
      lockUntil = now + 120000;
      investigationEnabled = 0;
    } else if (checkedCount === 1) {
      // Second unique investigation:
      // Permanently lock further investigations.
      permanentLock = 1;
      investigationEnabled = 0;
    }

    const updated = await env.DB.prepare(`
      UPDATE game_rooms
      SET
        checked_slots = ?,
        search_owners = ?,
        lock_until = ?,
        permanent_lock = ?,
        investigation_enabled = ?
      WHERE room_code = ?
        AND checked_slots = ?
        AND search_owners = ?
        AND lock_until = ?
        AND permanent_lock = ?
        AND investigation_enabled = 1
        AND status = 'started'
    `).bind(
      JSON.stringify(checked),
      JSON.stringify(owners),
      lockUntil,
      permanentLock,
      investigationEnabled,
      roomCode,
      current.checked_slots,
      current.search_owners,
      current.lock_until,
      current.permanent_lock
    ).run();

    if (updated.meta.changes === 0) {
      continue;
    }

    const party =
      target.role === "Liberal" ? "Liberal" : "Fascist";

    await env.DB.prepare(`
      INSERT OR REPLACE INTO player_investigations
      (room_code, investigator_uid, target_slot, party, investigated_at)
      VALUES (?, ?, ?, ?, ?)
    `).bind(
      roomCode,
      user.uid,
      targetSlot,
      party,
      Date.now()
    ).run();

    return response({
      party,
      investigationEnabled: Boolean(investigationEnabled),
      lockUntil,
      permanentLock: Boolean(permanentLock),
    });
  }

  return response({
    error: "Search conflict. Please try again.",
  }, 409);
}

// FIREBASE ADMIN ACCESS TOKEN
function base64url(data) {
  return btoa(String.fromCharCode(...new Uint8Array(data)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getFirebaseAdminToken(env) {
  if (!env.FIREBASE_SERVICE_ACCOUNT) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT secret is missing.");
  }

  const serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);

  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(
      atob(
        serviceAccount.private_key
          .replace(/-----BEGIN PRIVATE KEY-----/g, "")
          .replace(/-----END PRIVATE KEY-----/g, "")
          .replace(/\s/g, "")
      ),
      (c) => c.charCodeAt(0)
    ),
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );

  const now = Math.floor(Date.now() / 1000);

  const header = base64url(
    new TextEncoder().encode(
      JSON.stringify({ alg: "RS256", typ: "JWT" })
    )
  );

  const claim = base64url(
    new TextEncoder().encode(
      JSON.stringify({
        iss: serviceAccount.client_email,

        // IMPORTANT: OAuth scopes must be separated by a space.
        scope:
          "https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/firebase.database",

        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      })
    )
  );

  const unsignedToken = `${header}.${claim}`;

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsignedToken)
  );

  const jwt = `${unsignedToken}.${base64url(signature)}`;

  const result = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  const data = await result.json();

  if (!result.ok) {
    console.error("GOOGLE TOKEN ERROR:", {
      status: result.status,
      response: data,
    });

    throw new Error(
      `Google OAuth token request failed: ${data.error_description || data.error || result.status}`
    );
  }

  if (!data.access_token) {
    throw new Error("Google OAuth did not return an access token.");
  }

  return data.access_token;
}

// DELETE ROOMS AFTER 30 MINUTES OF HOST INACTIVITY
async function cleanupInactiveRooms(env) {
  const cutoff = Date.now() - 30 * 60 * 1000;

  const { results: inactiveRooms } = await env.DB.prepare(`
    SELECT room_code
    FROM room_activity
    WHERE last_active <= ?
  `).bind(cutoff).all();

  if (!inactiveRooms.length) return;

  for (const room of inactiveRooms) {
    const roomCode = room.room_code;

    const latest = await env.DB.prepare(`
      SELECT last_active
      FROM room_activity
      WHERE room_code = ?
    `).bind(roomCode).first();

    if (!latest || Number(latest.last_active) > cutoff) {
      continue;
    }

    try {
      await deleteRoomCompletely(env, roomCode);
      console.log(`Deleted inactive room: ${roomCode}`);
    } catch (error) {
      console.error(`Could not delete inactive room ${roomCode}:`, error);
    }
  }
}

// MAIN WORKER
export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: corsHeaders,
      });
    }

    if (request.method !== "POST") {
      return response({ error: "Use POST." }, 405);
    }

    try {
      const user = await authenticate(request, env);
      const path = new URL(request.url).pathname;

      switch (path) {
        case "/start-game":
          return await startGame(request, env, user);

        case "/end-game":
          return await endGame(request, env, user);

        case "/enable-investigation":
          return await enableInvestigation(request, env, user);

        case "/my-role":
          return await getMyRole(request, env, user);

        case "/game-state":
          return await getGameState(request, env, user);

        case "/search":
          return await searchPlayer(request, env, user);

        case "/host-heartbeat":
          return await hostHeartbeat(request, env, user);

        case "/host-close":
          return await scheduleHostClose(request, env, user, ctx);

        case "/host-reconnect":
          return await hostReconnect(request, env, user);

        default:
          return response({ error: "Unknown endpoint." }, 404);
      }
    } catch (error) {
      console.error("Worker error:", error);

      return response({
        error: error.message || "Server error.",
      }, 401);
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(cleanupInactiveRooms(env));
  },
};