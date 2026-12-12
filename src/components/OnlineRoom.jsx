import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  onDisconnect,
  onValue,
  ref,
  runTransaction,
} from "firebase/database";
import { database } from "../firebase";

const WORKER_URL =
  "https://secret-hitler-api.duttaneelarnab.workers.dev";

async function workerRequest(endpoint, user, body = {}) {
  if (!user) {
    throw new Error("You are not authenticated.");
  }

  const token = await user.getIdToken();

  const result = await fetch(`${WORKER_URL}/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const data = await result.json().catch(() => ({}));

  if (!result.ok) {
    throw new Error(data.error || "The server request failed.");
  }

  return data;
}

export default function OnlineRoom({
  roomCode,
  roomUrl,
  user,
  authReady,
  onBack,
}) {
  const [room, setRoom] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [selectedSlot, setSelectedSlot] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [claimMessage, setClaimMessage] = useState("");

  const [myRole, setMyRole] = useState(null);
  const [roleRevealed, setRoleRevealed] = useState(false);

  const [startingGame, setStartingGame] = useState(false);
  const [gameError, setGameError] = useState("");

  const [gameState, setGameState] = useState(null);
  const [searchReveal, setSearchReveal] = useState(null);
  const [searchError, setSearchError] = useState("");
  const [clockNow, setClockNow] = useState(Date.now());

  const [endingGame, setEndingGame] = useState(false);
  const [enablingInvestigation, setEnablingInvestigation] =
    useState(false);
  const [hostActionError, setHostActionError] = useState("");

  const holdTimer = useRef(null);
  const activeSearchHold = useRef(null);
  const hostCloseTokenRef = useRef("");
  const hostSessionIdRef = useRef("");

  if (!hostSessionIdRef.current) {
    let sessionId = sessionStorage.getItem("hostTabSessionId");

    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem("hostTabSessionId", sessionId);
    }

    hostSessionIdRef.current = sessionId;
  }

  const hostSessionReadyRef = useRef(false);

  // Listen to the public Firebase room.
  useEffect(() => {
    if (!user?.uid || !authReady) return undefined;

    const roomRef = ref(database, `rooms/${roomCode}`);

    const unsubscribe = onValue(
      roomRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setRoom(null);
          setLoadError(
            "This room could not be found. Check the code and try again."
          );
          return;
        }

        const roomData = snapshot.val();

        if (
          roomData.status === "ended" &&
          roomData.hostUid !== user.uid
        ) {
          setRoom(null);
          setLoadError(
            "The host has ended this room. It is no longer accessible."
          );
          return;
        }

        setRoom(roomData);
        setLoadError("");
      },
      (error) => {
        console.error("Room listener failed:", error);
        setLoadError(
          "This room is unavailable. Check your Firebase database rules."
        );
      }
    );

    return () => unsubscribe();
  }, [roomCode, user?.uid, authReady]);

  const players = useMemo(
    () =>
      Object.entries(room?.players ?? {}).sort(([a], [b]) => {
        const aNumber = Number(a.replace("slot", ""));
        const bNumber = Number(b.replace("slot", ""));
        return aNumber - bNumber;
      }),
    [room]
  );

  const isHost = Boolean(user?.uid && room?.hostUid === user.uid);

  // Cancel a pending close when the host reconnects on Name Selection.
  // Reveal-stage rooms use only the 30-minute inactivity timeout.
  useEffect(() => {
    if (
      !isHost ||
      !authReady ||
      room?.status !== "waiting"
    ) {
      return undefined;
    }

    let cancelled = false;

    const cancelPendingClose = async () => {
      try {
        hostCloseTokenRef.current = await user.getIdToken();
        if (cancelled) return;

        await workerRequest("host-reconnect", user, {
          roomCode,
          sessionId: hostSessionIdRef.current,
        });

        hostSessionReadyRef.current = true;
      } catch (error) {
        console.error(
          "Could not cancel pending room deletion:",
          error
        );
      }
    };

    cancelPendingClose();

    return () => {
      cancelled = true;
    };
  }, [isHost, authReady, room?.status, roomCode, user]);

  // Only closing the Name Selection page schedules deletion after five seconds.
  // Refreshing within that period cancels the pending deletion.
  // Reveal pages use the 30-minute inactivity timeout instead.
  useEffect(() => {
    if (
      !isHost ||
      !authReady ||
      !user?.uid ||
      room?.status !== "waiting"
    ) {
      return undefined;
    }

    let cancelled = false;
    let closeRequestSent = false;

    user.getIdToken()
      .then((token) => {
        if (!cancelled) {
          hostCloseTokenRef.current = token;
        }
      })
      .catch((error) => {
        console.error(
          "Could not prepare host close request:",
          error
        );
      });

    const scheduleClose = () => {
      if (
        closeRequestSent ||
        !hostCloseTokenRef.current ||
        !hostSessionReadyRef.current
      ) {
        return;
      }

      closeRequestSent = true;

      const payload = JSON.stringify({
        roomCode,
        sessionId: hostSessionIdRef.current,
        idToken: hostCloseTokenRef.current,
      });

      // Prefer sendBeacon for mobile browser tab closure.
      const queued = navigator.sendBeacon(
        `${WORKER_URL}/host-close`,
        new Blob([payload], {
          type: "text/plain;charset=UTF-8",
        })
      );

      // Fallback if the browser cannot queue the beacon.
      if (!queued) {
        fetch(`${WORKER_URL}/host-close`, {
          method: "POST",
          headers: {
            "Content-Type": "text/plain;charset=UTF-8",
          },
          body: payload,
          keepalive: true,
        }).catch((error) => {
          console.error(
            "Could not schedule room deletion:",
            error
          );
        });
      }
    };

    window.addEventListener("pagehide", scheduleClose);
    window.addEventListener("beforeunload", scheduleClose);

    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", scheduleClose);
      window.removeEventListener("beforeunload", scheduleClose);
    };
  }, [isHost, authReady, user, roomCode, room?.status]);


  // Send heartbeat while the host is actively viewing the room.
  useEffect(() => {
    if (
      !isHost ||
      !user?.uid ||
      !authReady ||
      !["waiting", "started"].includes(room?.status)
    ) {
      return undefined;
    }

    let intervalId;

    const sendHeartbeat = async () => {
      if (
        document.visibilityState !== "visible" ||
        !document.hasFocus()
      ) {
        return;
      }

      try {
        hostCloseTokenRef.current = await user.getIdToken();
        await workerRequest(
          "host-heartbeat",
          user,
          { roomCode }
        );
      } catch (error) {
        console.error("Host heartbeat failed:", error);
      }
    };

    const updateActivity = () => {
      const active =
        document.visibilityState === "visible" &&
        document.hasFocus();

      if (active && !intervalId) {
        sendHeartbeat();
        intervalId = window.setInterval(sendHeartbeat, 60_000);
      } else if (!active && intervalId) {
        window.clearInterval(intervalId);
        intervalId = undefined;
      }
    };

    document.addEventListener("visibilitychange", updateActivity);
    window.addEventListener("focus", updateActivity);
    window.addEventListener("blur", updateActivity);

    updateActivity();

    return () => {
      document.removeEventListener("visibilitychange", updateActivity);
      window.removeEventListener("focus", updateActivity);
      window.removeEventListener("blur", updateActivity);
      window.clearInterval(intervalId);
    };
  }, [isHost, user, authReady, roomCode, room?.status]);

  const myClaim = players.find(
    ([, player]) => player.uid === user?.uid
  );

  const claimedCount = players.filter(
    ([, player]) => player.claimed === true && Boolean(player.uid)
  ).length;

  const availableSlots = players.filter(
    ([, player]) => player.claimed !== true
  );

  const playerCount = Number(room?.playerCount ?? players.length);

  const gameStarted = room?.status === "started";

  const investigationEnabled =
    gameState?.investigationEnabled === true;

  // Guests may claim names while at least two slots remain.
  const guestsMayClaim =
    !isHost &&
    !myClaim &&
    room?.status === "waiting" &&
    claimedCount < playerCount - 1;

  // Host selects the final remaining name.
  const hostMayClaim =
    isHost &&
    !myClaim &&
    room?.status === "waiting" &&
    playerCount >= 5 &&
    playerCount <= 10 &&
    claimedCount === playerCount - 1 &&
    availableSlots.length === 1;

  const canChooseName = guestsMayClaim || hostMayClaim;

  // Keep the selected player name synchronized.
  useEffect(() => {
    if (myClaim) {
      setSelectedSlot(myClaim[0]);
      return;
    }

    if (
      selectedSlot &&
      !availableSlots.some(([slot]) => slot === selectedSlot)
    ) {
      setSelectedSlot("");
    }

    if (!selectedSlot && availableSlots.length > 0) {
      setSelectedSlot(availableSlots[0][0]);
    }
  }, [myClaim, selectedSlot, availableSlots]);

  // Load only this authenticated player's private role.
  useEffect(() => {
    if (!user?.uid || !gameStarted) {
      setMyRole(null);
      setRoleRevealed(false);
      return undefined;
    }

    let cancelled = false;

    const loadRole = async () => {
      try {
        const result = await workerRequest(
          "my-role",
          user,
          { roomCode }
        );

        if (!cancelled) {
          setMyRole(result);
          setGameError("");
        }
      } catch (error) {
        console.error("Role loading failed:", error);

        if (!cancelled) {
          setGameError(
            error.message || "Your role could not be loaded."
          );
        }
      }
    };

    loadRole();

    return () => {
      cancelled = true;
    };
  }, [roomCode, user, gameStarted]);

  // Synchronize shared game state from Cloudflare D1.
  useEffect(() => {
    if (!user?.uid || !gameStarted) {
      setGameState(null);
      return undefined;
    }

    let cancelled = false;
    let intervalId;

    const loadGameState = async () => {
      try {
        const result = await workerRequest(
          "game-state",
          user,
          { roomCode }
        );

        if (!cancelled) {
          setGameState(result);
        }
      } catch (error) {
        console.error("Game state loading failed:", error);

        if (!cancelled) {
          setSearchError(
            error.message || "Could not synchronize the game."
          );
        }
      }
    };

    loadGameState();
    intervalId = setInterval(loadGameState, 2000);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [roomCode, user, gameStarted]);

  // Keep the reveal URL synchronized.
  useEffect(() => {
    if (gameStarted) {
      const revealUrl = `${window.location.pathname}?reveal`;

      if (window.location.search !== "?reveal") {
        window.history.replaceState({}, "", revealUrl);
      }
    }
  }, [gameStarted]);

  const searchState = gameState?.searchState || {};
  const checkedSlots = searchState.checkedSlots || {};
  const myCheckedSlots = searchState.myCheckedSlots || {};
  const myInvestigations = gameState?.myInvestigations || {};
  const investigatedBy = gameState?.investigatedBy || {};

  const checkedCount = Object.values(checkedSlots).filter(
    Boolean
  ).length;

  const isLargeGame = playerCount >= 9;
  const isSmallGame = playerCount <= 6;
  const firstSearchLocked =
    isLargeGame &&
    checkedCount === 1 &&
    Number(searchState.lockUntil || 0) > clockNow;
  
  const permanentSearchLock =
    isLargeGame && Boolean(searchState.permanentLock);

  const investigationLimitReached =
    permanentSearchLock ||
    (!isLargeGame && checkedCount >= 1) ||
    (isLargeGame && checkedCount >= 2);

  const canEnableInvestigation =
    !isSmallGame &&
    !investigationEnabled &&
    !investigationLimitReached &&
    !firstSearchLocked;

  // Update the lock countdown when the temporary lock expires.
  useEffect(() => {
    const lockUntil = Number(searchState.lockUntil || 0);

    if (!lockUntil || lockUntil <= Date.now()) {
      return undefined;
    }

    const timer = setTimeout(
      () => setClockNow(Date.now()),
      lockUntil - Date.now() + 50
    );

    return () => clearTimeout(timer);
  }, [searchState.lockUntil, checkedCount]);

  useEffect(
    () => () => {
      clearTimeout(holdTimer.current);
    },
    []
  );

  const isSearchLocked = (slot) => {
    if (isSmallGame) return true;
  // Original investigator can revisit their own target.
    if (checkedSlots[slot]) {
      // Lock the first investigator's previous target
      // while the second investigation phase is active.
      if (
        isLargeGame &&
        investigationEnabled &&
        checkedCount === 1 &&
        myCheckedSlots[slot]
      ) {
        return true;
      }

      // After the second investigation, allow the original
      // investigator to revisit their first target.
      return !myCheckedSlots[slot];
    }

    if (!investigationEnabled) return true;

    if (!isLargeGame && checkedCount >= 1) return true;
    if (isLargeGame && permanentSearchLock) return true;
    if (firstSearchLocked) return true;

    return false;
  };

  // Begin a 700 ms Search hold.
  const beginSearchHold = (slot) => {
    if (
      !myClaim ||
      isSearchLocked(slot)
    ) {
      return;
    }

    clearTimeout(holdTimer.current);

    activeSearchHold.current = slot;
    setSearchError("");
    setSearchReveal(null);

    holdTimer.current = setTimeout(async () => {
      if (activeSearchHold.current !== slot) return;

      try {
        const result = await workerRequest(
          "search",
          user,
          {
            roomCode,
            targetSlot: slot,
          }
        );

        if (activeSearchHold.current === slot) {
          setSearchReveal({
            slot,
            party: result.party,
          });

          const state = await workerRequest(
            "game-state",
            user,
            { roomCode }
          );

          setGameState(state);
        }
      } catch (error) {
        if (activeSearchHold.current === slot) {
          setSearchError(
            error.message || "Search could not be completed."
          );
        }
      }
    }, 700);
  };

  const endSearchHold = () => {
    clearTimeout(holdTimer.current);
    holdTimer.current = null;
    activeSearchHold.current = null;
    setSearchReveal(null);
  };

  // Host enables investigation for everyone.
  const handleEnableInvestigation = async () => {
    if (
      !isHost ||
      enablingInvestigation ||
      investigationEnabled
    ) {
      return;
    }

    setEnablingInvestigation(true);
    setHostActionError("");

    try {
      await workerRequest(
        "enable-investigation",
        user,
        { roomCode }
      );

      const state = await workerRequest(
        "game-state",
        user,
        { roomCode }
      );

      setGameState(state);
    } catch (error) {
      console.error("Enable investigation failed:", error);
      setHostActionError(
        error.message || "Could not enable investigation."
      );
    } finally {
      setEnablingInvestigation(false);
    }
  };

  // Host ends the game for everyone.
  const handleEndGame = async () => {
    if (!isHost || endingGame) return;

    const confirmed = window.confirm(
      "Are you sure you want to end this game for everyone?"
    );

    if (!confirmed) return;

    setEndingGame(true);
    setHostActionError("");

    try {
      await workerRequest(
        "end-game",
        user,
        { roomCode }
      );

      // Return to the previous Game Room without calling end-game again.
      onBack(false);
    } catch (error) {
      console.error("End game failed:", error);
      setHostActionError(
        error.message || "Could not end the game."
      );
      setEndingGame(false);
    }
  };

  // Start the game through Cloudflare.
  const startOnlineGame = async (claimedSlot, claimedPlayer) => {
    if (!isHost || startingGame || !room || room.status !== "waiting") {
      return;
    }

    const completedPlayers = players.map(([slot, player]) =>
      slot === claimedSlot ? [slot, claimedPlayer] : [slot, player]
    );

    if (
      completedPlayers.length < 5 ||
      completedPlayers.length > 10 ||
      completedPlayers.length !== playerCount ||
      completedPlayers.some(
        ([, player]) => !player.claimed || !player.uid
      )
    ) {
      setGameError("Every player must have joined before the game starts.");
      return;
    }

    setStartingGame(true);
    setGameError("");

    try {
      await workerRequest(
        "start-game",
        user,
        { roomCode }
      );
    } catch (error) {
      console.error("Secure game start failed:", error);

      setGameError(
        error.message || "Could not start the game."
      );
    } finally {
      setStartingGame(false);
    }
  };

  // Claim a player name.
  const handleClaim = async (event, slotOverride = "") => {
    event?.preventDefault?.();

    const slotToClaim = slotOverride || selectedSlot;

    if (
      !user?.uid ||
      !slotToClaim ||
      claiming ||
      myClaim ||
      !canChooseName
    ) {
      return;
    }

    const selectedPlayer = players.find(
      ([slot]) => slot === slotToClaim
    )?.[1];

    if (!selectedPlayer || selectedPlayer.claimed) return;

    if (isHost && !hostMayClaim) {
      setClaimMessage(
        "You can select a name after all guests have joined."
      );
      return;
    }

    if (!isHost && !guestsMayClaim) {
      setClaimMessage(
        "Only the host can claim the final remaining name."
      );
      return;
    }

    setClaiming(true);
    setClaimMessage("");

    const slotRef = ref(
      database,
      `rooms/${roomCode}/players/${slotToClaim}`
    );

    try {
      const result = await runTransaction(slotRef, (current) => {
        if (!current || current.claimed === true) return;

        return {
          ...current,
          claimed: true,
          uid: user.uid,
          claimedAt: Date.now(),
        };
      });

      if (!result.committed) {
        setClaimMessage(
          "That player name is no longer available. Please choose another."
        );
        return;
      }

      const claimedPlayer = result.snapshot.val();

      try {
        await onDisconnect(slotRef).set({
          name: claimedPlayer.name,
          claimed: false,
        });
      } catch (disconnectError) {
        console.error(
          "Could not register automatic player release:",
          disconnectError
        );

        await runTransaction(slotRef, (current) => {
          if (!current || current.uid !== user.uid) return;

          return {
            name: current.name,
            claimed: false,
          };
        });

        setClaimMessage(
          "Automatic player release could not be registered. Check Firebase rules."
        );
        return;
      }

      if (isHost) {
        await startOnlineGame(slotToClaim, claimedPlayer);
      } else {
        localStorage.setItem(
          "secretHitlerActiveOnlineRoom",
          JSON.stringify({ roomCode, slot: slotToClaim, isHost: false })
        );
        setClaimMessage(
          `You're in! You joined as ${claimedPlayer.name}.`
        );
      }
    } catch (error) {
      console.error("Player claim failed:", error);

      setClaimMessage(
        "Could not claim this player name. Check Firebase database rules."
      );
    } finally {
      setClaiming(false);
    }
  };

  const copyRoomLink = async () => {
    try {
      // Modern clipboard API
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(roomUrl);
      } else {
        // Fallback for mobile browsers and HTTP connections
        const textArea = document.createElement("textarea");
        textArea.value = roomUrl;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        textArea.style.top = "0";
        textArea.setAttribute("readonly", "");

        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        textArea.setSelectionRange(0, textArea.value.length);

        const copied = document.execCommand("copy");
        document.body.removeChild(textArea);

        if (!copied) {
          throw new Error("Copy failed");
        }
      }

      setClaimMessage("Room link copied.");
    } catch (error) {
      console.error("Clipboard error:", error);
      setClaimMessage(
        "Copy failed. Please copy the room link from the address bar."
      );
    }
  };

  const guestCount = Math.max(
    0,
    claimedCount - (myClaim && isHost ? 1 : 0)
  );

  return (
    <main className="online-room-page">
      {gameError.toLowerCase().includes("not part of this game") && (
        <button
          className="online-room-home-back"
          type="button"
          onClick={() => onBack(false, myClaim?.[0] || "")}
        >
          ← Back to Home
        </button>
      )}

      <section className="online-room-panel">
        {isHost && !gameStarted ? (
          <button
            className="online-room-back"
            type="button"
            onClick={() => {
              const confirmed = window.confirm(
                "Are you sure you want to end this room for everyone?"
              );

              if (confirmed) {
                onBack(true);
              }
            }}
          >
            ← Back to Game Room
          </button>
        ) : (loadError || (!isHost && !gameStarted)) ? (
          <button
            className="online-room-back"
            type="button"
            onClick={() => onBack(false, myClaim?.[0] || "")}
          >
            ← Back to Game Room
          </button>
        ) : null}

        <p className="online-room-eyebrow">
          SECRET HITLER · ONLINE
        </p>

        {loadError ? (
          <>
            <h1>Room unavailable</h1>
            <p className="online-room-error">{loadError}</p>
          </>
        ) : !authReady || !room ? (
          <>
            <h1>Connecting…</h1>
            <p className="online-room-description">
              Connecting to the online room.
            </p>
          </>
        ) : !user ? (
          <>
            <h1>Sign-in unavailable</h1>
            <p className="online-room-error">
              Enable Anonymous Authentication in Firebase.
            </p>
          </>
        ) : gameStarted ? (
          <>
            {!myRole || !gameState ? (
              <>
                <h1>Preparing your game…</h1>
                <p className="online-room-description">
                  Loading your private role and Game Board.
                </p>
                {gameError && (
                  <p className="online-room-error">{gameError}</p>
                )}
              </>
            ) : (
              <>
                <h1 className="online-game-title">
                  SECRET HITLER · ONLINE
                </h1>

                <p className="online-room-description online-game-player-label">
                  Playing as <strong>{myRole.playerName}</strong>.
                  Keep your role secret.
                </p>

                <div className="online-game-layout">
                  <section
                    className="online-reveal-panel"
                    aria-label="Private role reveal"
                  >
                    <div
                      className={`online-role-card ${
                        roleRevealed ? "is-revealed" : ""
                      }`}
                      onPointerDown={(event) => {
                        event.preventDefault();
                        setRoleRevealed(true);
                      }}
                      onPointerUp={() => setRoleRevealed(false)}
                      onPointerLeave={() => setRoleRevealed(false)}
                      onPointerCancel={() => setRoleRevealed(false)}
                      onContextMenu={(event) => event.preventDefault()}
                      role="button"
                      tabIndex={0}
                      aria-label="Press and hold to reveal your secret role"
                    >
                      <img
                        src={
                          roleRevealed
                            ? `/cards/${myRole.role.toLowerCase()}.png`
                            : "/cards/card-back.png"
                        }
                        alt={
                          roleRevealed
                            ? `${myRole.role} role card`
                            : "Hidden role card"
                        }
                        draggable="false"
                      />
                    </div>

                    <p className="online-room-description online-reveal-instruction">
                      {roleRevealed
                        ? "Release to hide your role."
                        : "Press and hold the card to reveal your role."}
                      <br />
                      Investigated players&apos; &amp; Fascist teammates&apos; roles are also revealed.
                    </p>

                    {isHost && (
                      <button
                        className="online-host-end-button"
                        type="button"
                        onClick={handleEndGame}
                        disabled={endingGame}
                      >
                        {endingGame ? "Ending Game…" : "End Game"}
                      </button>
                    )}
                  </section>

                  <section
                    className="online-board-panel"
                    aria-label="Game board"
                  >
                    <header className="online-board-header">
                      <h2>GAME BOARD</h2>
                    </header>

                    <div className="game-board-grid online-game-board-grid">
                      {(gameState.playerSlots || []).filter(({ slot }) => slot !== myRole.slot).map(
                        ({ slot, name }, index) => {
                          const teammate = roleRevealed
                            ? (myRole.teammates || []).find(
                                (mate) => mate.name === name
                              )
                            : null;

                          const searchedParty =
                            (roleRevealed ? myInvestigations[slot] : null) ||
                            (searchReveal?.slot === slot ? searchReveal.party : null);

                          const investigatedByOther =
                            Boolean(checkedSlots[slot]) && !myCheckedSlots[slot];

                          const locked =
                            isSearchLocked(slot) &&
                            !teammate &&
                            !searchedParty &&
                            !investigatedByOther;

                          return (
                            <button
                              className={`game-board-player online-game-board-player ${
                                searchedParty ? "party-revealed" : ""
                              } ${locked ? "player-locked" : ""}`}
                              key={`${slot}-${name}-${index}`}
                              type="button"
                              disabled={locked}
                              onPointerDown={(event) => {
                                event.preventDefault();
                                beginSearchHold(slot);
                              }}
                              onPointerUp={endSearchHold}
                              onPointerLeave={endSearchHold}
                              onPointerCancel={endSearchHold}
                              onContextMenu={(event) =>
                                event.preventDefault()
                              }
                              aria-label={`Press and hold to search ${name}`}
                            >
                              <span className="game-board-player-name">
                                {name}
                              </span>

                              {searchedParty ? (
                                <span
                                  className={`game-board-party ${searchedParty}`}
                                  style={{
                                    color: searchedParty === "Liberal" ? undefined : "#ff4545",
                                    fontWeight: 800,
                                  }}
                                >
                                  {searchedParty.toUpperCase()}
                                </span>
                              ) : teammate ? (
                                <span
                                  className={`game-board-party ${
                                    teammate.role === "Liberal" ? "Liberal" : "Fascist"
                                  }`}
                                  style={{
                                    color: teammate.role === "Liberal" ? undefined : "#ff4545",
                                    fontWeight: 800,
                                  }}
                                >
                                  {teammate.role.toUpperCase()}
                                </span>
                              ) : investigatedByOther ? (
                                <span className="game-board-hint">
                                  🔒 Investigated by {investigatedBy[slot] || "another player"}
                                </span>
                              ) : locked ? (
                                <span className="game-board-hint">
                                  {investigationLimitReached || isSmallGame
                                    ? "🔒 Investigation Limit Reached"
                                    : investigationEnabled
                                      ? "🔒 Locked"
                                      : "Investigation Disabled"}
                                </span>
                              ) : (
                                <span className="game-board-hint">
                                  {myCheckedSlots[slot]
                                    ? "Hold to check again"
                                    : "Hold to Search 🔍"}
                                </span>
                              )}
                            </button>
                          );
                        }
                      )}
                    </div>

                    {isHost && (
                      <button
                        className="online-host-investigate-button"
                        type="button"
                        onClick={handleEnableInvestigation}
                        disabled={
                          enablingInvestigation ||
                          investigationEnabled ||
                          !canEnableInvestigation
                        }
                      >
                        {enablingInvestigation
                          ? "Enabling…"
                          : isSmallGame || investigationLimitReached
                            ? "Investigation Limit Reached"
                            : firstSearchLocked
                              ? "Investigation Locked"
                              : investigationEnabled
                                ? "Investigation Enabled"
                                : "Enable Investigation 🔍"}
                      </button>
                    )}
                  </section>
                </div>

                <div className="game-board-status online-search-status">
                  {isSmallGame ? (
                    <span>
                      Investigation is unavailable in 5–6 player games.
                    </span>
                  ) : investigationLimitReached ? (
                    "🔒 Investigation limit reached"
                  ) : firstSearchLocked ? (
                    "🔒 Other players locked for 2 minutes"
                  ) : !investigationEnabled ? (
                    "Investigation has not been enabled by the host."
                  ) : (
                    `${checkedCount} affiliation(s) searched`
                  )}
                </div>

                {searchError && (
                  <p className="online-room-error">{searchError}</p>
                )}

                {gameError && (
                  <p className="online-room-error">{gameError}</p>
                )}

                {hostActionError && (
                  <p className="online-room-error">
                    {hostActionError}
                  </p>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <h1>
              {isHost
                ? "Your room is ready"
                : myClaim
                  ? "You're in the room"
                  : "Join the room"}
            </h1>

            <p className="online-room-description">
              {isHost
                ? hostMayClaim
                  ? "All guests have joined. Select the one remaining name to join as the final player and start the game."
                  : "Share the room code or QR with your guests. You can select any name still available after all other players have joined."
                : myClaim
                  ? "Your player name is reserved while you're connected."
                  : guestsMayClaim
                    ? "Select any available player name to join the game."
                    : "The remaining name is now reserved for the host's final selection."}
            </p>

            {isHost && (
              <div className="online-room-qr">
                <QRCodeSVG
                  value={roomUrl}
                  size={220}
                  level="H"
                  includeMargin
                />
              </div>
            )}

            <p className="online-room-code-label">ROOM CODE</p>
            <div className="online-room-code">{roomCode}</div>

            {isHost && (
              <button
                className="online-room-copy"
                type="button"
                onClick={copyRoomLink}
              >
                Copy room link
              </button>
            )}

            <div className="online-room-player-list">
              <h2>Players ({players.length})</h2>

              {canChooseName && (
                <p className="online-room-select-hint">
                  Tap an available name to select it.
                </p>
              )}

              <div className="online-room-player-options">
                {players.map(([slot, player]) => {
                  const isSelected =
                    canChooseName &&
                    selectedSlot === slot &&
                    !player.claimed;

                  const isJoined = player.claimed === true;
                  const selectable = canChooseName && !isJoined;

                  const className = [
                    "online-room-player",
                    selectable ? "selectable" : "",
                    isSelected ? "selected" : "",
                    isJoined ? "is-joined" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");

                  return (
                    <button
                      className={className}
                      key={slot}
                      type="button"
                      disabled={claiming || !selectable}
                      aria-pressed={isSelected}
                      onClick={() => {
                        if (!selectable) return;

                        if (isHost) {
                          handleClaim(null, slot);
                        } else {
                          setSelectedSlot(slot);
                        }
                      }}
                    >
                      <span className="online-room-player-name">
                        {player.name}
                      </span>

                      <span
                        className={`online-player-status${
                          isJoined ? " claimed" : ""
                        }`}
                      >
                        {isJoined ? "Joined" : "Available"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {guestsMayClaim && availableSlots.length > 0 && (
              <form
                className="online-join-form"
                onSubmit={handleClaim}
              >
                <button
                  className="online-room-copy"
                  type="submit"
                  disabled={!selectedSlot || claiming}
                >
                  {claiming ? "Joining…" : "Join Room"}
                </button>
              </form>
            )}

            {!isHost && myClaim && (
              <p className="online-room-joined">
                You're connected as{" "}
                <strong>{myClaim[1].name}</strong>.
              </p>
            )}

            {!isHost && availableSlots.length === 0 && !myClaim && (
              <p className="online-room-error">
                All player names have been claimed.
              </p>
            )}

            {claimMessage && (
              <p className="online-room-feedback">{claimMessage}</p>
            )}

            {gameError && (
              <p className="online-room-error">{gameError}</p>
            )}

            {isHost && (
              <>
                <p className="online-room-waiting">
                  {guestCount} of {Math.max(0, playerCount - 1)} guests joined.
                </p>

                {hostMayClaim ? (
                  <p className="online-room-select-hint">
                    All guests are here.
                  </p>
                ) : (
                  <p className="online-room-select-hint">
                    Waiting for all guests to claim their names.
                  </p>
                )}

                {startingGame && (
                  <p className="online-room-feedback">
                    Starting game…
                  </p>
                )}
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}