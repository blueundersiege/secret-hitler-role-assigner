import PlayerCard from "./PlayerCard";
import AddPlayer from "./AddPlayer";

function PlayerList({
  players,
  selectedPlayerIds,
  onTogglePlayer,
  onAddPlayer,
  onDeletePlayer,
}) {
  return (
    <div className="player-list">
      <h2>Saved Players</h2>

      {players.length === 0 ? (
        <p className="empty-message">No players added yet.</p>
      ) : (
        <div className="players-container">
          {players.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              isSelected={selectedPlayerIds.includes(player.id)}
              isDisabled={
                !selectedPlayerIds.includes(player.id) && selectedPlayerIds.length >= 10
              }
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