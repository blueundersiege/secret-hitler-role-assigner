import { useEffect, useState } from "react";

function GameReveal({
  players,
  currentPlayerIndex,
  onNextPlayer,
  onStartGame,
  onExitGame,
}) {
  const currentPlayer = players[currentPlayerIndex];
  const isLastPlayer = currentPlayerIndex === players.length - 1;

  const [revealed, setRevealed] = useState(false);
  const [flipCompleted, setFlipCompleted] = useState(false);
  const [hasCompletedReveal, setHasCompletedReveal] = useState(false);

  // Reset everything when moving to another player
  useEffect(() => {
    setRevealed(false);
    setFlipCompleted(false);
    setHasCompletedReveal(false);
  }, [currentPlayerIndex]);

  // Determine teammates visible to the current player
  const teammates = players.filter((player) => {
    if (player.id === currentPlayer.id) {
      return false;
    }

    // Fascists know other Fascists and Hitler
    if (currentPlayer.role === "Fascist") {
      return player.role === "Fascist" || player.role === "Hitler";
    }

    // Hitler knows Fascists only in 5–6 player games
    if (currentPlayer.role === "Hitler") {
      return players.length <= 6 && player.role === "Fascist";
    }

    // Liberals know nobody
    return false;
  });

  // Role card images
  const roleImages = {
    Liberal: "/cards/liberal.png",
    Fascist: "/cards/fascist.png",
    Hitler: "/cards/hitler.png",
  };

  // Reveal the role
  const handleReveal = () => {
    setFlipCompleted(false);
    setRevealed(true);
  };

  // Called when the card flip animation finishes
  const handleFlipComplete = (event) => {
    if (event.propertyName !== "transform") return;

    if (revealed) {
      setFlipCompleted(true);
    }
  };

  // Hide the role when released
  const handleRelease = () => {
    // Only count the reveal if the flip animation fully completed
    if (revealed && flipCompleted) {
      setHasCompletedReveal(true);
    }

    setRevealed(false);
  };

  return (
    <div className={`reveal-page ${hasCompletedReveal ? "has-next-player" : "before-next-player"}`}>
      {/* Header */}
      <header className="reveal-header">
        <h1>SECRET HITLER</h1>
        <p></p>
      </header>

      {/* Progress */}
      <div className="reveal-progress">
        Player {currentPlayerIndex + 1} of {players.length}
      </div>

      {/* Player name */}
      <div className="reveal-player-name-slot">
        <h1>{currentPlayer.name}</h1>
      </div>

      {/* Large animated card */}
      <div
        key={currentPlayer.id}
        className={`reveal-card-container ${
          revealed ? "card-flipped" : ""
        }`}
        onPointerDown={(event) => {
          event.preventDefault();
          handleReveal();
        }}
        onPointerUp={handleRelease}
        onPointerLeave={handleRelease}
        onPointerCancel={handleRelease}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div
          className="reveal-card-inner"
          onTransitionEnd={handleFlipComplete}
        >
          {/* Card back */}
          <div className="reveal-card-face reveal-card-back">
            <img
              src="/cards/card-back.png"
              alt="Hidden role"
              draggable="false"
            />
          </div>

          {/* Role card */}
          <div className="reveal-card-face reveal-card-front">
            <img
              src={roleImages[currentPlayer.role]}
              alt={`${currentPlayer.role} role card`}
              draggable="false"
            />
          </div>
        </div>
      </div>

      {/* Instruction */}
      <p className="reveal-instruction">
        {revealed
          ? flipCompleted
            ? "Release to hide your role"
            : "Revealing your role..."
          : hasCompletedReveal
          ? "Your role has been revealed"
          : "Press and hold the card to reveal your role"}
      </p>

      {/* Fixed teammate section */}
      <div className="reveal-teammates-slot">
        {revealed && flipCompleted && teammates.length > 0 && (
          <div className="reveal-teammates-content">
            <h3 style={{ fontSize: "1rem", marginBottom: "0.25rem" }}>YOUR TEAM</h3>

            <div className="reveal-teammates-list">
              {(() => {
                const hitlerTeammates = teammates.filter(
                  (player) => player.role === "Hitler"
                );
                const fascistTeammates = teammates.filter(
                  (player) => player.role === "Fascist"
                );

                return (
                  <>
                    {hitlerTeammates.length > 0 && (
                      <div className="reveal-teammate">
                        <span style={{ fontSize: "1rem", lineHeight: 1 }}>
                          <strong style={{ color: "#d32f2f" }}>Hitler:</strong>{" "}
                          {hitlerTeammates.map((player) => player.name).join(", ")}
                        </span>
                      </div>
                    )}

                    {fascistTeammates.length > 0 && (
                      <div className="reveal-teammate">
                        <span style={{ fontSize: "1rem", lineHeight: 1 }}>
                          <strong style={{ color: "#d97706" }}>Fascists:</strong>{" "}
                          {fascistTeammates.map((player) => player.name).join(", ")}
                        </span>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="reveal-navigation">
        <button
          className="reveal-nav-button"
          style={{
            visibility: hasCompletedReveal ? "visible" : "hidden",
          }}
          onClick={isLastPlayer ? onStartGame : onNextPlayer}
        >
          {isLastPlayer ? "Start Game →" : "Next Player →"}
        </button>
      </div>

      {/* Exit */}
      <button
        className="reveal-exit-button"
        onClick={onExitGame}
      >
        Exit Game Setup
      </button>
    </div>
  );
}

export default GameReveal;
