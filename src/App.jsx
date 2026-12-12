
import { useState, useEffect } from "react";
import PlayerList from "./components/PlayerList";
import GameRoom from "./components/GameRoom";
import GameReveal from "./components/GameReveal";
import GameBoard from "./components/GameBoard";
import OnlineRoom from "./components/OnlineRoom";
import { get, ref, runTransaction } from "firebase/database";
import { onAuthStateChanged, signInAnonymously } from "firebase/auth";
import { auth, database } from "./firebase";
import { assignRoles } from "./utils/assignRoles";
import "./App.css";

const WORKER_URL =
  "https://secret-hitler-api.duttaneelarnab.workers.dev";

const generateRoomCode = () => {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return Array.from({ length: 5 }, () =>
    letters[Math.floor(Math.random() * letters.length)]
  ).join("");
};

const getRevealRoute = (roomCode) => `/room=${roomCode}`;
const getPlayRoute = (roomCode) => `/room=${roomCode}?play`;
const getOnlineRoomRoute = (roomCode) =>
  `/online-room=${roomCode}`;

const getOnlineRevealRoute = (roomCode) =>
  `/online-room=${roomCode}?reveal`;

const getOnlinePlayRoute = (roomCode) =>
  `/online-room=${roomCode}?play`;

const OFFLINE_GAME_STORAGE_KEY = "secretHitlerOfflineGame";
const ACTIVE_ONLINE_ROOM_KEY = "secretHitlerActiveOnlineRoom";
const OFFLINE_GAME_TIMEOUT = 30 * 60 * 1000;

function loadOfflineGameFromStorage() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(OFFLINE_GAME_STORAGE_KEY) || "null"
    );

    if (
      !saved ||
      !saved.roomCode ||
      !Array.isArray(saved.players) ||
      saved.players.length === 0 ||
      !Number.isFinite(saved.lastActive) ||
      Date.now() - saved.lastActive >= OFFLINE_GAME_TIMEOUT
    ) {
      localStorage.removeItem(OFFLINE_GAME_STORAGE_KEY);
      return null;
    }

    return saved;
  } catch {
    localStorage.removeItem(OFFLINE_GAME_STORAGE_KEY);
    return null;
  }
}

// End an online room through Cloudflare Worker.
async function endOnlineRoomOnServer(roomCode, user) {
  if (!user) {
    throw new Error("Authentication is not ready.");
  }

  const token = await user.getIdToken();

  const result = await fetch(`${WORKER_URL}/end-game`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ roomCode }),
  });

  const data = await result.json().catch(() => ({}));

  if (!result.ok) {
    throw new Error(data.error || "Could not end the room.");
  }

  return data;
}


const SITE_LICENSE = `MIT License

Copyright (c) 2026 BlueUnderSiege

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>© 2026 </span>
      <span className="license-hover">
        <a
          href="https://opensource.org/license/mit/"
          className="site-footer-link"
          aria-label="Open the MIT License"
          target="_blank"
          rel="noopener noreferrer"
        >
          Copyright
        </a>
        <span className="license-popover" role="tooltip">
          <strong>MIT License</strong>
          <pre>{SITE_LICENSE}</pre>
        </span>
      </span>
      <span className="site-footer-separator">·</span>
      <a
        className="site-footer-link"
        href="https://github.com/blueundersiege/secret-hitler-role-assigner"
        target="_blank"
        rel="noopener noreferrer"
      >
        BlueUnderSiege
      </a>
    </footer>
  );
}

function App() {
  // A direct Online Room URL can render immediately; OnlineRoom's Firebase
  // listener validates it. Avoid waiting for a second session lookup first.
  const [isRestoringSession, setIsRestoringSession] = useState(true);

  const [toast, setToast] = useState("");
  const [exitingPlayerIds, setExitingPlayerIds] = useState([]);

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = (message) => {
    setToast(message);
  };

  const ToastNotification = () => (
    toast ? (
      <div className="success-toast" role="status">
        <span className="success-toast-icon">✓</span>
        {toast}
      </div>
    ) : null
  );

  const [players, setPlayers] = useState(() => {
    const savedPlayers = localStorage.getItem("savedPlayers");
    return savedPlayers ? JSON.parse(savedPlayers) : [];
  });

  const [selectedPlayerIds, setSelectedPlayerIds] = useState(() => {
    const savedSelection = localStorage.getItem("selectedPlayerIds");
    return savedSelection ? JSON.parse(savedSelection) : [];
  });

  const [gamePlayers, setGamePlayers] = useState([]);
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState(0);
  const [offlineLastActive, setOfflineLastActive] = useState(Date.now());

  const initialRoomMatch =
    window.location.pathname.match(/^\/online-room=([A-Z]{5})$/);

  const offlineRouteMatch =
    window.location.pathname.match(/^\/room=([A-Z]{5})$/);

  const [page, setPage] = useState(() =>
    initialRoomMatch ? "online-room" : "room"
  );

  const [roomCode, setRoomCode] = useState(
    initialRoomMatch?.[1] ?? ""
  );
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [onlineRoomUrl, setOnlineRoomUrl] = useState("");
  const [onlineRoomError, setOnlineRoomError] = useState("");
  const [sessionCheckVersion, setSessionCheckVersion] = useState(0);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setAuthUser(user);
        setAuthReady(true);
        return;
      }

      try {
        await signInAnonymously(auth);
      } catch (error) {
        console.error("Anonymous sign-in failed:", error);
        setOnlineRoomError(
          "Online play needs Anonymous sign-in enabled in Firebase Authentication."
        );
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // If the homepage is opened during an active game, restore the correct game page.
  // Online guests who leave Name Selection release their claimed name before going home.
  useEffect(() => {
    if (!authReady) return;

    let cancelled = false;

    const restoreActiveGame = async () => {
      try {

        let onlineSession = null;

        try {
          onlineSession = JSON.parse(
            localStorage.getItem(ACTIVE_ONLINE_ROOM_KEY) || "null"
          );
        } catch {
          localStorage.removeItem(ACTIVE_ONLINE_ROOM_KEY);
        }

        // 1. Joined Online Name Select or active Online game takes priority.
        if (onlineSession?.roomCode) {
          // Keep the online session intact if authentication is unavailable.
          if (!authUser) return;

          try {
            const snapshot = await get(
              ref(database, `rooms/${onlineSession.roomCode}`)
            );

            if (cancelled) return;

            if (snapshot.exists()) {
              const onlineRoom = snapshot.val();
              const isHost = onlineRoom.hostUid === authUser.uid;

              const claimedEntry = Object.entries(
                onlineRoom.players || {}
              ).find(
                ([, player]) =>
                  player?.uid === authUser.uid &&
                  player?.claimed === true
              );

              // 2. Active Online game.
              if (
                onlineRoom.status === "started" &&
                (isHost || claimedEntry)
              ) {
                setRoomCode(onlineSession.roomCode);
                setPage("online-room");
                window.history.replaceState(
                  {},
                  "",
                  getOnlineRevealRoute(onlineSession.roomCode)
                );
                return;
              }

              // 1. Host's waiting room.
              if (onlineRoom.status === "waiting" && isHost) {
                setRoomCode(onlineSession.roomCode);
                setPage("online-room");
                window.history.replaceState(
                  {},
                  "",
                  getOnlineRoomRoute(onlineSession.roomCode)
                );
                return;
              }

              // 1. Guest must have actually claimed their saved slot.
              if (onlineRoom.status === "waiting" && !isHost) {
                const slot = onlineSession.slot;
                const claimedPlayer = slot
                  ? onlineRoom.players?.[slot]
                  : null;

                if (
                  claimedPlayer?.uid === authUser.uid &&
                  claimedPlayer?.claimed === true
                ) {
                  setRoomCode(onlineSession.roomCode);
                  setPage("online-room");
                  window.history.replaceState(
                    {},
                    "",
                    getOnlineRoomRoute(onlineSession.roomCode)
                  );
                  return;
                }
              }
            }

            // Room ended, disappeared, or this user no longer owns a joined slot.
            localStorage.removeItem(ACTIVE_ONLINE_ROOM_KEY);
          } catch (error) {
            console.error("Could not restore online room:", error);
            // Do not discard a session because of a temporary network error.
            return;
          }
        }

        // 3. Local Reveal or 4. Local Game Board.
        const savedOfflineGame = loadOfflineGameFromStorage();

        if (cancelled) return;

        if (savedOfflineGame) {
          const savedPage =
            savedOfflineGame.page === "board" ? "board" : "reveal";

          setGamePlayers(savedOfflineGame.players);
          setCurrentPlayerIndex(
            savedOfflineGame.currentPlayerIndex ?? 0
          );
          setOfflineLastActive(savedOfflineGame.lastActive);
          setRoomCode(savedOfflineGame.roomCode);
          setPage(savedPage);

          window.history.replaceState(
            {},
            "",
            savedPage === "board"
              ? getPlayRoute(savedOfflineGame.roomCode)
              : getRevealRoute(savedOfflineGame.roomCode)
          );

          return;
        }

        // A Local Room URL without a valid saved game is stale.
        if (offlineRouteMatch) {
          setPage("room");
          setRoomCode("");
          window.history.replaceState({}, "", "/");
        }
        // Redirect any unrecognized app URL to Home.
        const isKnownAppPath =
          window.location.pathname === "/" ||
          Boolean(initialRoomMatch) ||
          Boolean(offlineRouteMatch);

        if (!isKnownAppPath) {
          setPage("room");
          setRoomCode("");
          window.history.replaceState({}, "", "/");
        }
      } finally {
        if (!cancelled) {
          setIsRestoringSession(false);
        }
      }
    };

    restoreActiveGame();

    return () => {
      cancelled = true;
    };
  }, [authReady, authUser, sessionCheckVersion]);

  useEffect(() => {
    const handleStorageChange = (event) => {
      // Synchronise Local Game changes across tabs.
      if (event.key === OFFLINE_GAME_STORAGE_KEY) {
        if (!event.newValue) {
          // Another tab ended the Local Game.
          setGamePlayers([]);
          setCurrentPlayerIndex(0);
          setRoomCode("");
          setOfflineLastActive(Date.now());
          setPage("room");
          setIsRestoringSession(false);
          window.history.replaceState({}, "", "/");
          return;
        }

        const savedGame = loadOfflineGameFromStorage();

        if (savedGame) {
          const savedPage =
            savedGame.page === "board" ? "board" : "reveal";

          setGamePlayers(savedGame.players);
          setCurrentPlayerIndex(savedGame.currentPlayerIndex ?? 0);
          setOfflineLastActive(savedGame.lastActive);
          setRoomCode(savedGame.roomCode);
          setPage(savedPage);

          window.history.replaceState(
            {},
            "",
            savedPage === "board"
              ? getPlayRoute(savedGame.roomCode)
              : getRevealRoute(savedGame.roomCode)
          );
        }

        return;
      }

      // Re-check online sessions when another tab changes the session.
      if (event.key === ACTIVE_ONLINE_ROOM_KEY) {
        setIsRestoringSession(true);
        setSessionCheckVersion((version) => version + 1);
      }
    };

    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("savedPlayers", JSON.stringify(players));
  }, [players]);

  useEffect(() => {
    localStorage.setItem(
      "selectedPlayerIds",
      JSON.stringify(selectedPlayerIds)
    );
  }, [selectedPlayerIds]);

  // Persist offline games across refreshes and closed tabs.
  useEffect(() => {
    if (
      (page === "reveal" || page === "board") &&
      gamePlayers.length > 0 &&
      roomCode
    ) {
        const savedGame = JSON.stringify({
        roomCode,
        players: gamePlayers,
        currentPlayerIndex,
        page,
        lastActive: offlineLastActive,
      });

      // Avoid writing identical data and triggering needless cross-tab updates.
      if (localStorage.getItem(OFFLINE_GAME_STORAGE_KEY) !== savedGame) {
        localStorage.setItem(OFFLINE_GAME_STORAGE_KEY, savedGame);
      }
    }
  }, [page, gamePlayers, currentPlayerIndex, roomCode, offlineLastActive]);

  // Count activity only while an offline game is open.
  useEffect(() => {
    if (page !== "reveal" && page !== "board") return;

    const recordActivity = () => setOfflineLastActive(Date.now());
    const events = ["pointerdown", "keydown", "touchstart", "scroll", "wheel"];

    events.forEach((name) =>
      window.addEventListener(name, recordActivity, { passive: true })
    );

    return () => {
      events.forEach((name) =>
        window.removeEventListener(name, recordActivity)
      );
    };
  }, [page]);

  // Expire the offline game after 30 minutes without activity.
  useEffect(() => {
    if (page !== "reveal" && page !== "board") return;

    const timer = window.setInterval(() => {
      if (Date.now() - offlineLastActive >= OFFLINE_GAME_TIMEOUT) {
        localStorage.removeItem(OFFLINE_GAME_STORAGE_KEY);
        setGamePlayers([]);
        setCurrentPlayerIndex(0);
        setRoomCode("");
        setPage("room");
        window.history.replaceState({}, "", "/");
        showToast("Game ended after 30 minutes of inactivity");
      }
    }, 10000);

    return () => window.clearInterval(timer);
  }, [page, offlineLastActive]);


  // Keep the URL in sync with the current game page.
  // Browser Back is intentionally blocked while the Game Board is open.
  useEffect(() => {
    const handlePopState = async () => {

      if (isRestoringSession) {
        return null;
      }
      // Leaving an online room with browser Back ends it if this browser is the host.
      // Handle browser Back differently for each online game stage.

      if (page === "online-room" && roomCode) {
        try {
          const snapshot = await get(ref(database, `rooms/${roomCode}`));
          const onlineRoom = snapshot.exists() ? snapshot.val() : null;

          if (onlineRoom?.status === "started") {
            window.history.pushState({}, "", getOnlineRevealRoute(roomCode));
            return;
          }

          if (onlineRoom?.status === "waiting" && authUser?.uid) {
            if (onlineRoom.hostUid === authUser.uid) {
              // The host stays in Name Selection when attempting to return Home.
              window.history.pushState({}, "", getOnlineRoomRoute(roomCode));
              return;
            } else {
              // A joined guest remains in Name Selection when using browser Back.
              const claimedEntry = Object.entries(
                onlineRoom.players || {}
              ).find(
                ([, player]) =>
                  player?.uid === authUser.uid &&
                  player?.claimed === true
              );

              if (claimedEntry) {
                window.history.pushState(
                  {},
                  "",
                  getOnlineRoomRoute(roomCode)
                );
                return;
              }
            }
          }
        } catch (error) {
          console.error("Could not leave online room:", error);
        }

        localStorage.removeItem(ACTIVE_ONLINE_ROOM_KEY);
        setPage("room");
        setRoomCode("");
        setOnlineRoomUrl("");
        window.history.replaceState({}, "", "/");
        return;
      }

      // Local game pages stay active when the homepage is requested via browser Back.
      if (page === "board") {
        window.history.pushState({}, "", getPlayRoute(roomCode));
        return;
      }

      if (page === "reveal") {
        window.history.pushState({}, "", getRevealRoute(roomCode));
        return;
      }

      const match =
        window.location.pathname.match(/^\/room=([A-Z]{5})$/);

      const params = new URLSearchParams(window.location.search);

      if (!match || !gamePlayers.length || match[1] !== roomCode) {
        setPage("room");
        window.history.replaceState({}, "", "/");
        return;
      }

      if (params.has("play")) {
        setPage("board");
      } else {
        setPage("reveal");
      }
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [gamePlayers, roomCode, page, authUser]);


  // Global click ripple — uses an independent overlay

  // Global click ripple — attached directly to each button
  useEffect(() => {
    const handleButtonRipple = (event) => {
      if (event.button !== 0) return;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }

      const button = event.target.closest(
        "button:not(:disabled), [role='button']:not([aria-disabled='true'])"
      );

      if (!button) return;

      // Preserve press-and-hold game interactions.
      if (
        button.closest(
          ".game-board-player, .online-game-board-player, .reveal-card-container, .online-role-card"
        )
      ) {
        return;
      }

      if (button.hasAttribute("data-no-ripple")) return;

      const rect = button.getBoundingClientRect();
      const style = window.getComputedStyle(button);

      // Make the button the ripple's positioning container.
      const originalPosition = button.style.position;
      if (style.position === "static") {
        button.style.position = "relative";
      }

      const overlay = document.createElement("span");
      overlay.className = "global-button-ripple-overlay";

      Object.assign(overlay.style, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
        borderRadius: style.borderRadius,
      });

      const ripple = document.createElement("span");
      ripple.className = "global-button-ripple";

      const diameter = Math.max(rect.width, rect.height) * 2;

      Object.assign(ripple.style, {
        width: `${diameter}px`,
        height: `${diameter}px`,
        left: `${event.clientX - rect.left}px`,
        top: `${event.clientY - rect.top}px`,
      });

      overlay.appendChild(ripple);
      button.appendChild(overlay);

      ripple.addEventListener(
        "animationend",
        () => {
          overlay.remove();
          button.style.position = originalPosition;
        },
        { once: true }
      );
    };

    document.addEventListener("pointerdown", handleButtonRipple, true);

    return () => {
      document.removeEventListener("pointerdown", handleButtonRipple, true);
    };
  }, []);


  const navigate = (url) => {
    window.history.pushState({}, "", url);
  };

  const handleAddPlayer = (name) => {
    const trimmedName = name.trim();

    if (!trimmedName) return;

    const duplicate = players.some(
      (player) =>
        player.name.toLowerCase() === trimmedName.toLowerCase()
    );

    if (duplicate) {
      alert("This player already exists!");
      return;
    }

    const newPlayer = {
      id:
        globalThis.crypto?.randomUUID?.() ??
        `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: trimmedName,
    };

    setPlayers((previousPlayers) => [
      ...previousPlayers,
      newPlayer,
    ]);
    showToast("Player added successfully");
  };

  const handleTogglePlayer = (playerId) => {
    if (selectedPlayerIds.includes(playerId)) {
      handleRemovePlayer(playerId);
    } else {
      setSelectedPlayerIds((previousIds) => [
        ...previousIds,
        playerId,
      ]);
    }
  };

  const handleRemovePlayer = (playerId) => {
    if (exitingPlayerIds.includes(playerId)) return;

    setExitingPlayerIds((previous) => [...previous, playerId]);

    setTimeout(() => {
      setSelectedPlayerIds((previousIds) =>
        previousIds.filter((id) => id !== playerId)
      );

      setExitingPlayerIds((previous) =>
        previous.filter((id) => id !== playerId)
      );
    }, 200);
  };

  const handleDeletePlayer = (playerId) => {
    if (exitingPlayerIds.includes(playerId)) return;

    setExitingPlayerIds((previous) => [...previous, playerId]);

    setTimeout(() => {
      setPlayers((previousPlayers) =>
        previousPlayers.filter((player) => player.id !== playerId)
      );

      setSelectedPlayerIds((previousIds) =>
        previousIds.filter((id) => id !== playerId)
      );

      setExitingPlayerIds((previous) =>
        previous.filter((id) => id !== playerId)
      );
    }, 200);
  };

  const selectedPlayers = players.filter((player) =>
    selectedPlayerIds.includes(player.id)
  );

  // CREATE ONLINE ROOM
  const handleCreateOnlineRoom = async () => {
    if (selectedPlayers.length < 5 || selectedPlayers.length > 10) {
      return;
    }

    if (!authUser) {
      setOnlineRoomError(
        "Unable to authenticate. Enable Anonymous sign-in in Firebase Authentication and refresh."
      );
      return;
    }

    setOnlineRoomError("");

    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    let createdCode = "";

    for (
      let attempt = 0;
      attempt < 8 && !createdCode;
      attempt += 1
    ) {
      const candidate = Array.from(
        { length: 5 },
        () => letters[Math.floor(Math.random() * letters.length)]
      ).join("");

      const roomRef = ref(database, `rooms/${candidate}`);

      const payload = {
        status: "waiting",
        hostUid: authUser.uid,
        createdAt: Date.now(),
        playerCount: selectedPlayers.length,

        // Every name starts equally available.
        // No slot is reserved for the host.
        players: Object.fromEntries(
          selectedPlayers.map((player, index) => [
            `slot${index + 1}`,
            {
              name: player.name,
              claimed: false,
            },
          ])
        ),
      };

      try {
        const result = await runTransaction(
          roomRef,
          (current) => current === null ? payload : undefined
        );

        if (result.committed) {
          createdCode = candidate;
        }
      } catch (error) {
        console.error("Online room creation failed:", error);

        setOnlineRoomError(
          "Could not create the online room. Check your Firebase Realtime Database rules and connection."
        );

        return;
      }
    }

    if (!createdCode) {
      setOnlineRoomError(
        "Could not generate an available room code. Please try again."
      );
      return;
    }

    const url = `${window.location.protocol}//${window.location.host}/online-room=${createdCode}`;

    localStorage.setItem(
      ACTIVE_ONLINE_ROOM_KEY,
      JSON.stringify({ roomCode: createdCode, hostUid: authUser.uid, isHost: true })
    );
    setRoomCode(createdCode);
    setOnlineRoomUrl(url);
    setPage("online-room");
    showToast("Online room created successfully");

    window.history.pushState(
      {},
      "",
      `/online-room=${createdCode}`
    );
  };

  // EXIT ONLINE ROOM
  // EXIT ONLINE ROOM — NAME SELECTION PAGE
  const handleExitOnlineRoom = async (isHost, claimedSlot = "") => {
    if (isHost && roomCode) {
      try {
        await endOnlineRoomOnServer(roomCode, authUser);
      } catch (error) {
        console.error("Could not completely delete online room:", error);

        alert(error.message || "Could not delete the online room. Please try again.");
        return;
      }
    } else if (roomCode && claimedSlot && authUser?.uid) {
      try {
        await runTransaction(
          ref(database, `rooms/${roomCode}/players/${claimedSlot}`),
          (current) => {
            if (!current || current.uid !== authUser.uid) return;
            return { name: current.name, claimed: false };
          }
        );
      } catch (error) {
        console.error("Could not release the selected player name:", error);
      }
    }

    localStorage.removeItem(ACTIVE_ONLINE_ROOM_KEY);
    setPage("room");
    setRoomCode("");
    setOnlineRoomUrl("");

    window.history.replaceState({}, "", "/");
  };

  // LOCAL GAME
  const handleCreateGame = () => {
    if (selectedPlayers.length < 5 || selectedPlayers.length > 10) {
      return;
    }

    const assignedPlayers = assignRoles(selectedPlayers);
    const newRoomCode = generateRoomCode();

    setGamePlayers(assignedPlayers);
    setCurrentPlayerIndex(0);
    setOfflineLastActive(Date.now());
    setRoomCode(newRoomCode);
    setPage("reveal");
    showToast("Game created successfully");

    navigate(getRevealRoute(newRoomCode));
  };

  const handleNextPlayer = () => {
    if (currentPlayerIndex < gamePlayers.length - 1) {
      const nextIndex = currentPlayerIndex + 1;
      setCurrentPlayerIndex(nextIndex);
    }
  };

  const handleStartGame = () => {
    setPage("board");
    showToast("Game started!");
    navigate(getPlayRoute(roomCode));
  };

  const clearGameAndReturnHome = () => {
    localStorage.removeItem(OFFLINE_GAME_STORAGE_KEY);
    setPage("room");
    setGamePlayers([]);
    setCurrentPlayerIndex(0);
    setRoomCode("");

    window.history.replaceState({}, "", "/");
  };

  // Exit local game setup.
  const handleExitGame = () => {
    const confirmed = window.confirm(
      "Are you sure you want to exit the game and return to the Game Room?"
    );

    if (confirmed) {
      clearGameAndReturnHome();
    }
  };

  const handleBackToRoom = handleExitGame;
  if (isRestoringSession) {
    return null;
  }
  if (page === "online-room" && roomCode) {
    return (
      <>
        <ToastNotification />
        <OnlineRoom
          roomCode={roomCode}
          roomUrl={
            onlineRoomUrl ||
            `${window.location.origin}/online-room=${roomCode}`
          }
          user={authUser}
          authReady={authReady}
          onBack={handleExitOnlineRoom}
        />
        <SiteFooter />
      </>
    );
  }

  if (page === "reveal" && gamePlayers.length > 0) {
    return (
      <>
        <ToastNotification />
        <GameReveal
          players={gamePlayers}
          currentPlayerIndex={currentPlayerIndex}
          onNextPlayer={handleNextPlayer}
          onStartGame={handleStartGame}
          onExitGame={handleExitGame}
        />
        <SiteFooter />
      </>
    );
  }

  if (page === "board" && gamePlayers.length > 0) {
    return (
      <>
        <ToastNotification />
        <GameBoard
          players={gamePlayers}
          onBack={handleBackToRoom}
        />
        <SiteFooter />
      </>
    );
  }

  return (
    <div className="app">
      <ToastNotification />
      <header className="app-header">
        <h1>SECRET HITLER</h1>
        <p className="app-subtitle">Role Assigner</p>
      </header>

      <main className="main-layout">
        <PlayerList
          players={players}
          selectedPlayerIds={selectedPlayerIds}
          exitingPlayerIds={exitingPlayerIds}
          onTogglePlayer={handleTogglePlayer}
          onAddPlayer={handleAddPlayer}
          onDeletePlayer={handleDeletePlayer}
        />

        <GameRoom
          selectedPlayers={selectedPlayers}
          exitingPlayerIds={exitingPlayerIds}
          onRemovePlayer={handleRemovePlayer}
          onCreateGame={handleCreateGame}
          onCreateOnlineRoom={handleCreateOnlineRoom}
        />
      </main>

      {onlineRoomError && (
        <p className="create-game-message">
          {onlineRoomError}
        </p>
      )}

      <footer className="app-footer">
        <p>Prepare your players. Let the game begin.</p>
      </footer>
      <SiteFooter />
    </div>
  );
}

export default App;
