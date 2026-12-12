function GameRoomPlayer({ player, onRemovePlayer, isExiting }) {
  return (
    <div
      className={`game-room-player ${isExiting ? "is-exiting" : ""}`}
      onClick={() => {
        if (!isExiting) onRemovePlayer(player.id);
      }}
      role="button"
      tabIndex={isExiting ? -1 : 0}
      aria-disabled={isExiting}
      onKeyDown={(event) => {
        if (
          !isExiting &&
          (event.key === "Enter" || event.key === " ")
        ) {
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