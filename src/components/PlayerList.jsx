import { useEffect, useRef } from "react";
import PlayerCard from "./PlayerCard";
import AddPlayer from "./AddPlayer";

function PlayerList({
  players,
  selectedPlayerIds,
  exitingPlayerIds,
  onTogglePlayer,
  onAddPlayer,
  onDeletePlayer,
}) {
  const playersContainerRef = useRef(null);
  const previousPlayerCount = useRef(players.length);

  useEffect(() => {
    if (players.length > previousPlayerCount.current) {
      const container = playersContainerRef.current;

      container?.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    }

    previousPlayerCount.current = players.length;
  }, [players.length]);
  return (
    <div className="player-list">
      <h2>Saved Players</h2>

      {players.length === 0 ? (
        <p className="empty-message">No players added yet.</p>
      ) : (
        <div className="players-container" ref={playersContainerRef}>
          {players.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              isSelected={selectedPlayerIds.includes(player.id)}
              isDisabled={
                !selectedPlayerIds.includes(player.id) && selectedPlayerIds.length >= 10
              }
              isExiting={exitingPlayerIds.includes(player.id)}
              onTogglePlayer={onTogglePlayer}
              onDeletePlayer={onDeletePlayer}
            />
          ))}
        </div>
      )}

      <AddPlayer onAddPlayer={onAddPlayer} />
    </div>
  );
}

export default PlayerList;