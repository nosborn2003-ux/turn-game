// Plays endless mode many times and reports how far it gets. Lost levels are
// replayed from the same start, to see whether they could have been won.

const LAST_LEVEL = 40; // where to stop a game that keeps going
const RETRIES = 40;
const MAX_REPLAYED = 120;
const PLAY_SECONDS = 32;
const TOTAL_SECONDS = 45;
const BANDS = [3, 6, 9, 12, 15, 18, 22, 26, 32, 40]; // the last level of each

const bands = BANDS.map(() => ({ played: 0, won: 0, enemies: 0, health: 0 }));
const reached = [];
const unwon = [];
const generate = generateLevel;
let games = 0;
let stuck = 0;
let replayed = 0;
let unwonAtFullHealth = 0;

function canBeWon({ index, savedLevel, savedRocks, upgrades, startHealth }) {
  generateLevel = () => ({ ...savedLevel, rocks: savedRocks });
  let isWon = false;
  for (let i = 0; i < RETRIES && !isWon && secondsSpent() < TOTAL_SECONDS; i++) {
    pending = [];
    ownedUpgrades = [...upgrades];
    buildHero();
    health = { player: startHealth };
    startLevel(index);
    health.player = startHealth;
    playLevel();
    isWon = outcome === "cleared";
  }
  generateLevel = generate;
  return isWon;
}

while (games < Number(gameCount) && secondsSpent() < PLAY_SECONDS) {
  games++;
  pending = [];
  startEndless();
  while (levelIndex < LAST_LEVEL && secondsSpent() < PLAY_SECONDS) {
    const band = bands[BANDS.findIndex((last) => levelIndex < last)];
    const start = {
      index: levelIndex,
      savedLevel: level,
      savedRocks: rocks,
      upgrades: ownedUpgrades,
      startHealth: health.player,
    };
    const fullHealth = hero.maxHealth;
    band.played++;
    band.enemies += enemyIds().length;
    band.health += health.player / fullHealth;
    playLevel();
    if (turn !== "over") stuck++;
    if (outcome !== "cleared") {
      reached.push(start.index + 1);
      // Skipped near the end, when there is no time left for a fair number of tries.
      if (replayed < MAX_REPLAYED && secondsSpent() < PLAY_SECONDS - 2) {
        replayed++;
        if (!canBeWon(start)) {
          unwon.push(`${start.index + 1} (${start.savedLevel.name}, at ${percent(start.startHealth, fullHealth)} health)`);
          if (!canBeWon({ ...start, startHealth: fullHealth })) unwonAtFullHealth++;
        }
      }
      break;
    }
    band.won++;
    pickUpgrade();
  }
  if (levelIndex >= LAST_LEVEL) reached.push(LAST_LEVEL + 1);
}

reached.sort((a, b) => a - b);
const quantile = (share) => reached[Math.floor(share * (reached.length - 1))];
report([
  `level reached by the lowest 10%, half and top 10%: ${[0.1, 0.5, 0.9].map(quantile).join(" / ")} (${reached.length} games, stuck ${stuck})`,
  ...bands
    .map(({ played, won, enemies, health: left }, i) =>
      played === 0
        ? null
        : `  levels up to ${BANDS[i]}: ${percent(won, played)} won, ${(enemies / played).toFixed(1)} enemies, ${percent(left, played)} health at the start`
    )
    .filter(Boolean),
  `  lost levels replayed ${replayed}, never won in ${RETRIES} tries ${unwon.length}, of which not even from full health ${unwonAtFullHealth}`,
  ...unwon.slice(0, 5).map((text) => `    level ${text}`),
]);
