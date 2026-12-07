function GameRoomPlayer({ player, onRemovePlayer }) {
  return (
    <div
      className="game-room-player"
      onClick={() => onRemovePlayer(player.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onRemovePlayer(player.id);
        }
      }}
    >
      <span className="game-room-player-name">{player.name}</span>

      <span className="remove-player-button">×</span>
    </div>
  );
}

export default GameRoomPlayer;