import { useEffect, useRef } from "react";
import GameRoomPlayer from "./GameRoomPlayer";

function GameRoom({ selectedPlayers, exitingPlayerIds, onRemovePlayer, onCreateGame, onCreateOnlineRoom }) {
  const playersContainerRef = useRef(null);
  const previousPlayerCount = useRef(selectedPlayers.length);

  useEffect(() => {
    if (selectedPlayers.length > previousPlayerCount.current) {
      const container = playersContainerRef.current;

      container?.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    }

    previousPlayerCount.current = selectedPlayers.length;
  }, [selectedPlayers.length]);const playerCount = selectedPlayers.length;
  const canCreateGame = playerCount >= 5 && playerCount <= 10;

  const rulesByPlayerCount = {
    5: {
      className: "game-room-rules--red",
      title: "1 Fascist + Hitler",
      description: "Hitler knows who the Fascist is.",
    },
    6: {
      className: "game-room-rules--red",
      title: "1 Fascist + Hitler",
      description: "Hitler knows who the Fascist is.",
    },
    7: {
      className: "game-room-rules--acid-green",
      title: "2 Fascists + Hitler",
      description: "Hitler doesn't know who the Fascists are.",
    },
    8: {
      className: "game-room-rules--acid-green",
      title: "2 Fascists + Hitler",
      description: "Hitler doesn't know who the Fascists are.",
    },
    9: {
      className: "game-room-rules--violet",
      title: "3 Fascists + Hitler",
      description: "Hitler doesn't know who the Fascists are.",
    },
    10: {
      className: "game-room-rules--violet",
      title: "3 Fascists + Hitler",
      description: "Hitler doesn't know who the Fascists are.",
    },
  };

  const gameRules = rulesByPlayerCount[playerCount];

  return (
    <div className="game-room">
      <div className="game-room-header">
        <h2>Game Room</h2>

        <span className="player-count">
          {playerCount} {playerCount === 1 ? "Player" : "Players"}
        </span>
      </div>

      {selectedPlayers.length === 0 ? (
        <p className="empty-message">
          Select players to add them to the Game Room.
        </p>
      ) : (
        <div className="game-room-players" ref={playersContainerRef}>
          {selectedPlayers.map((player) => (
            <GameRoomPlayer
              key={player.id}
              player={player}
              isExiting={exitingPlayerIds.includes(player.id)}
              onRemovePlayer={onRemovePlayer}
            />
          ))}
        </div>
      )}

      {gameRules && (
        <div className={`game-room-rules ${gameRules.className}`}>
          {gameRules.title}, {gameRules.description}
        </div>
      )}

      <div className="game-room-actions">
        <button
          type="button"
          className="create-game-button"
          disabled={!canCreateGame}
          onClick={onCreateGame}
        >
          Create Local Room
        </button>

        <button
          type="button"
          className="create-room-online-button"
          disabled={!canCreateGame}
          onClick={onCreateOnlineRoom}
        >
          Create Room Online
        </button>
      </div>

      {playerCount < 5 && (
        <p className="create-game-message">
          You need at least 5 players to create a game.
        </p>
      )}

      {playerCount > 10 && (
        <p className="create-game-message">
          Secret Hitler supports a maximum of 10 players in this version.
        </p>
      )}
    </div>
  );
}

export default GameRoom;
