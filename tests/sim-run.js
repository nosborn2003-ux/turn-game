// Plays the six-level run many times and reports how often each level is won.

const SECONDS = 50;
const stats = LEVELS.map(() => ({ played: 0, won: 0, turns: 0, health: 0 }));
const trapped = {}; // dragon fight, by turn: { turns, noSafeTile }
let games = 0;
let wins = 0;
let stuck = 0;

function countSafeTiles() {
  if (levelIndex !== LEVELS.length - 1 || !isAlive("dragon1")) return;
  const entry = (trapped[round] ??= { turns: 0, noSafeTile: 0 });
  const unsafe = [...(fire?.tiles ?? []), ...scorched];
  entry.turns++;
  if (reachableTiles("player").every((tile) => includesTile(unsafe, tile))) entry.noSafeTile++;
}

while (games < Number(gameCount) && secondsSpent() < SECONDS) {
  games++;
  pending = [];
  startRun();
  while (true) {
    const level = stats[levelIndex];
    level.played++;
    level.turns += playLevel(countSafeTiles);
    if (turn !== "over") stuck++;
    if (turn !== "over" || outcome === "lost") break;
    level.won++;
    level.health += health.player;
    if (outcome === "won") {
      wins++;
      break;
    }
    pickUpgrade();
  }
}

report([
  `runs won ${percent(wins, games)} of ${games}, stuck ${stuck}`,
  `  level won    ${stats.map(({ won, played }) => percent(won, played)).join("  ")}`,
  `  turns        ${stats.map(({ turns, played }) => (turns / played).toFixed(1)).join("  ")}`,
  `  health after ${stats.map(({ health: left, won }) => (left / won).toFixed(0)).join("  ")}`,
  `  dragon, no safe tile in reach by turn: ${[3, 5, 7, 9, 11]
    .map((n) => `${n}: ${percent(trapped[n]?.noSafeTile, trapped[n]?.turns)}`)
    .join(", ")}`,
]);
