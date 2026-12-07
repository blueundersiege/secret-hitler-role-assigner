const ROLE_DISTRIBUTION = {
    5: { liberal: 3, fascist: 1, hitler: 1 },
    6: { liberal: 4, fascist: 1, hitler: 1 },
    7: { liberal: 4, fascist: 2, hitler: 1 },
    8: { liberal: 5, fascist: 2, hitler: 1 },
    9: { liberal: 5, fascist: 3, hitler: 1 },
    10: { liberal: 6, fascist: 3, hitler: 1 },
};

// Shuffle array randomly (Fisher-Yates algorithm)
function shuffleArray(array) {
  const shuffled = [...array];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}

export function assignRoles(players) {
  const count = players.length;
  const distribution = ROLE_DISTRIBUTION[count];

  if (!distribution) {
    throw new Error("Role assignment supports 5–10 players.");
  }

  const roles = [];

  // Add Liberals
  for (let i = 0; i < distribution.liberal; i++) {
    roles.push("Liberal");
  }

  // Add Fascists
  for (let i = 0; i < distribution.fascist; i++) {
    roles.push("Fascist");
  }

  // Add Hitler
  roles.push("Hitler");

  // Randomize role order
  const shuffledRoles = shuffleArray(roles);

  // Assign one role to each player
  return players.map((player, index) => ({
    ...player,
    role: shuffledRoles[index],
  }));
}