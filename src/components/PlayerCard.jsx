function PlayerCard({ player, isSelected, isDisabled, onTogglePlayer, onDeletePlayer }) {
  return (
    <div
      className={`player-card ${isSelected ? "selected" : ""} ${isDisabled ? "disabled" : ""}`}
      onClick={() => {
        if (!isDisabled) onTogglePlayer(player.id);
      }}
      role="button"
      aria-disabled={isDisabled}
      tabIndex={isDisabled ? -1 : 0}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (!isDisabled) onTogglePlayer(player.id);
        }
      }}
    >
      <span className="player-name">{player.name}</span>

      <div className="player-card-actions">
        <span className={`player-add-button ${isSelected ? "selected" : ""} ${isDisabled ? "disabled" : ""}`}>
          {isSelected ? "−" : "+"}
        </span>

        <button
          className="delete-player-button"
          onClick={(event) => {
            event.stopPropagation();
            onDeletePlayer(player.id);
          }}
          aria-label={`Delete ${player.name}`}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

export default PlayerCard;