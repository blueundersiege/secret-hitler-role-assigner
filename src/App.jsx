import { useState, useEffect } from "react";
import PlayerList from "./components/PlayerList";
import GameRoom from "./components/GameRoom";
import GameReveal from "./components/GameReveal";
import GameBoard from "./components/GameBoard";
import { assignRoles } from "./utils/assignRoles";
import "./App.css";

const generateRoomCode = () => {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return Array.from({ length: 5 }, () =>
    letters[Math.floor(Math.random() * letters.length)]
  ).join("");
};

const getRevealRoute = (roomCode) => `/room=${roomCode}`;
const getPlayRoute = (roomCode) => `/room=${roomCode}?play`;

function App() {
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
  const [page, setPage] = useState("room");
  const [roomCode, setRoomCode] = useState("");

  useEffect(() => {
    localStorage.setItem("savedPlayers", JSON.stringify(players));
  }, [players]);
  useEffect(() => {
    localStorage.setItem("selectedPlayerIds", JSON.stringify(selectedPlayerIds));
  }, [selectedPlayerIds]);

  // Keep the URL in sync with the current game page.
  // Browser Back is intentionally blocked while the Game Board is open.
  useEffect(() => {
    const handlePopState = () => {
      // The Game Board cannot be left with the browser Back button.
      if (page === "board") {
        // Restore the board URL without adding another history entry.
        window.history.replaceState({}, "", getPlayRoute(roomCode));
        return;
      }

      // Browser Back on the Role Reveal page behaves like "Exit Game Setup".
      if (page === "reveal") {
        const confirmed = window.confirm(
          "Are you sure you want to exit the game and return to the Game Room?"
        );

        if (confirmed) {
          setPage("room");
          setGamePlayers([]);
          setCurrentPlayerIndex(0);
          setRoomCode("");
          // Normalize the current history entry to the Game Room URL.
          window.history.replaceState({}, "", "/");
        } else {
          // Cancel restores the reveal URL and keeps the current game active.
          window.history.pushState({}, "", getRevealRoute(roomCode));
        }
        return;
      }

      const match = window.location.pathname.match(/^\/room=([A-Z]{5})$/);
      const params = new URLSearchParams(window.location.search);

      if (!match || !gamePlayers.length || match[1] !== roomCode) {
        setPage("room");
        // Avoid leaving a stale game URL visible after the game has ended.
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
    return () => window.removeEventListener("popstate", handlePopState);
  }, [gamePlayers, roomCode, page]);

  const navigate = (url) => window.history.pushState({}, "", url);

  const handleAddPlayer = (name) => {
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const duplicate = players.some(
      (player) => player.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      alert("This player already exists!");
      return;
    }
    const newPlayer = {
      id: globalThis.crypto?.randomUUID?.() ??
        `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name: trimmedName,
    };
    setPlayers((previousPlayers) => [...previousPlayers, newPlayer]);
  };

  const handleTogglePlayer = (playerId) => {
    setSelectedPlayerIds((previousIds) =>
      previousIds.includes(playerId)
        ? previousIds.filter((id) => id !== playerId)
        : [...previousIds, playerId]
    );
  };
  const handleRemovePlayer = (playerId) => {
    setSelectedPlayerIds((previousIds) => previousIds.filter((id) => id !== playerId));
  };
  const handleDeletePlayer = (playerId) => {
    setPlayers((previousPlayers) => previousPlayers.filter((player) => player.id !== playerId));
    setSelectedPlayerIds((previousIds) => previousIds.filter((id) => id !== playerId));
  };

  const selectedPlayers = players.filter((player) => selectedPlayerIds.includes(player.id));

  const handleCreateGame = () => {
    if (selectedPlayers.length < 5 || selectedPlayers.length > 10) return;
    const assignedPlayers = assignRoles(selectedPlayers);
    const newRoomCode = generateRoomCode();
    setGamePlayers(assignedPlayers);
    setCurrentPlayerIndex(0);
    setRoomCode(newRoomCode);
    setPage("reveal");
    navigate(getRevealRoute(newRoomCode));
  };

  const handleNextPlayer = () => {
    if (currentPlayerIndex < gamePlayers.length - 1) {
      const nextIndex = currentPlayerIndex + 1;
      setCurrentPlayerIndex(nextIndex);
      // The URL stays /room=ABCDE as the next player is shown.
    }
  };

  const handleStartGame = () => {
    setPage("board");
    navigate(getPlayRoute(roomCode));
  };

  const clearGameAndReturnHome = () => {
    setPage("room");
    setGamePlayers([]);
    setCurrentPlayerIndex(0);
    setRoomCode("");
    window.history.replaceState({}, "", "/");
  };
  // Both "Exit Game Setup" and "Back to Game room" use the same
  // confirmation and cleanup behaviour.
  const handleExitGame = () => {
    const confirmed = window.confirm(
      "Are you sure you want to exit the game and return to the Game Room?"
    );

    if (confirmed) {
      clearGameAndReturnHome();
    }
  };

  const handleBackToRoom = handleExitGame;

  if (page === "reveal" && gamePlayers.length > 0) {
    return (
      <GameReveal
        players={gamePlayers}
        currentPlayerIndex={currentPlayerIndex}
        onNextPlayer={handleNextPlayer}
        onStartGame={handleStartGame}
        onExitGame={handleExitGame}
      />
    );
  }
  if (page === "board" && gamePlayers.length > 0) {
    return <GameBoard players={gamePlayers} onBack={handleBackToRoom} />;
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>SECRET HITLER</h1>
        <p className="app-subtitle">Role Assigner</p>
      </header>
      <main className="main-layout">
        <PlayerList
          players={players}
          selectedPlayerIds={selectedPlayerIds}
          onTogglePlayer={handleTogglePlayer}
          onAddPlayer={handleAddPlayer}
          onDeletePlayer={handleDeletePlayer}
        />
        <GameRoom
          selectedPlayers={selectedPlayers}
          onRemovePlayer={handleRemovePlayer}
          onCreateGame={handleCreateGame}
        />
      </main>
      <footer className="app-footer">
        <p>Prepare your players. Let the game begin.</p>
      </footer>
    </div>
  );
}

export default App;
