import { useRef, useState, useEffect } from "react";

function GameBoard({ players, onBack }) {
  const [revealedPlayerId, setRevealedPlayerId] = useState(null);
  const [checkedPlayers, setCheckedPlayers] = useState([]);
  const [firstCheckLock, setFirstCheckLock] = useState(false);
  const [permanentLock, setPermanentLock] = useState(false);

  const checkedPlayersRef = useRef([]);
  const holdTimer = useRef(null);
  const lockTimer = useRef(null);
  const activePlayerId = useRef(null);

  const isLargeGame = players.length >= 9;
  const isSmallGame = players.length <= 6;

  const isPlayerLocked = (playerId) => {
    if (isSmallGame) return true;
    // Players already investigated are always accessible
    if (checkedPlayers.includes(playerId)) return false;

    // 5–8 player games: after one check, lock everyone else
    if (!isLargeGame && checkedPlayers.length >= 1) {
      return true;
    }

    // 9–10 player games: after second distinct check,
    // permanently lock everyone who hasn't been checked
    if (isLargeGame && permanentLock) {
      return true;
    }

    // 9–10 player games: after first check, lock others for 2 minutes
    if (isLargeGame && firstCheckLock) {
      return true;
    }

    return false;
  };

  const startHold = (player) => {
    if (isSmallGame || isPlayerLocked(player.id)) return;

    clearTimeout(holdTimer.current);

    activePlayerId.current = player.id;
    setRevealedPlayerId(null);

    holdTimer.current = setTimeout(() => {
      if (activePlayerId.current !== player.id) return;

      setRevealedPlayerId(player.id);

      // Only count a player the first time their affiliation is checked
      if (!checkedPlayersRef.current.includes(player.id)) {
        const updatedChecked = [
          ...checkedPlayersRef.current,
          player.id,
        ];

        checkedPlayersRef.current = updatedChecked;
        setCheckedPlayers(updatedChecked);

        if (!isLargeGame) {
          // 5–8 players: one investigation locks all other players
          // permanently for this game.
        } else if (updatedChecked.length === 1) {
          // 9–10 players: first investigation starts 2-minute lock
          setFirstCheckLock(true);

          clearTimeout(lockTimer.current);

          lockTimer.current = setTimeout(() => {
            setFirstCheckLock(false);
          }, 90000);
        } else if (updatedChecked.length >= 2) {
          // Second distinct investigation:
          // permanently lock all players not yet checked
          clearTimeout(lockTimer.current);
          setFirstCheckLock(false);
          setPermanentLock(true);
        }
      }
    }, 700);
  };

  const stopHold = () => {
    clearTimeout(holdTimer.current);
    holdTimer.current = null;
    activePlayerId.current = null;
    setRevealedPlayerId(null);
  };

  useEffect(() => {
    return () => {
      clearTimeout(holdTimer.current);
      clearTimeout(lockTimer.current);
    };
  }, []);

  const getParty = (role) => {
    return role === "Liberal" ? "Liberal" : "Fascist";
  };

  return (
    <div className="game-board-page">
      <header className="game-board-header">
        <h1>SECRET HITLER</h1>
        <p>Game Board</p>
      </header>

      {(isSmallGame || isLargeGame) && (
        <div className="game-board-status">
          {isSmallGame ? (
            <span>
              Investigation is unavailable in 5–6 player games.
            </span>
          ) : permanentLock ? (
            "🔒 Investigation limit reached"
          ) : firstCheckLock ? (
            "🔒 Other players locked for 2 minutes"
          ) : (
            `${checkedPlayers.length} affiliation(s) checked`
          )}
        </div>
      )}

      <div className="game-board-grid">
        {players.map((player) => {
          const isRevealed = revealedPlayerId === player.id;
          const party = getParty(player.role);
          const locked = isPlayerLocked(player.id);
          const alreadyChecked = checkedPlayers.includes(player.id);

          return (
            <button
              key={player.id}
              className={`game-board-player ${
                isRevealed ? "party-revealed" : ""
              } ${locked ? "player-locked" : ""}`}
              disabled={locked}
              onPointerDown={(event) => {
                event.preventDefault();
                startHold(player);
              }}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onContextMenu={(event) => event.preventDefault()}
            >
              <span className="game-board-player-name">
                {player.name}
              </span>

              {isRevealed ? (
                <span className={`game-board-party ${party}`}>
                  {party.toUpperCase()}
                </span>
              ) : locked ? (
                <span className="game-board-hint">
                  🔒 Locked
                </span>
              ) : (
                <span className="game-board-hint">
                  {alreadyChecked
                    ? "Hold to check again"
                    : "Hold to Reveal 🔍"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button className="game-board-back-button" onClick={onBack}>
        End Game
      </button>
    </div>
  );
}

export default GameBoard;