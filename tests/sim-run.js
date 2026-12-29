// Plays the game many times and reports how far it gets. Lost levels are
// replayed from the same start, to see whether they could have been won.

const LAST_LEVEL = 40; // where to stop a game that keeps going
const RETRIES = 40;
const MAX_REPLAYED = 120;
const PLAY_SECONDS = 32;
const TOTAL_SECONDS = 45;
const BANDS = [1, 2, 3, 4, 5, 6, 11, 12, 17, 18, 24, 30, 40]; // the last level of each

const bands = BANDS.map(() => ({ played: 0, won: 0, enemies: 0, turns: 0, health: 0 }));
const trapped = {}; // the first dragon, by turn: { turns, noSafeTile }
const reached = [];
const unwon = [];
const generate = generateLevel;
let games = 0;
let stuck = 0;
let replayed = 0;
let unwonAtFullHealth = 0;

function countSafeTiles() {
  if (levelIndex !== RUN.chapterLength - 1 || !isAlive("dragon1")) return;
  const entry = (trapped[round] ??= { turns: 0, noSafeTile: 0 });
  const unsafe = fire;
  entry.turns++;
  if (reachableTiles("player").every((tile) => includesTile(unsafe, tile))) entry.noSafeTile++;
}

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
  startRun();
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
    band.turns += playLevel(countSafeTiles);
    if (turn !== "over") stuck++;
    if (outcome !== "cleared") {
      reached.push(start.index + 1);
      // Skipped near the end, when there is no time left for a fair number of tries.
      if (replayed < MAX_REPLAYED && secondsSpent() < PLAY_SECONDS - 2) {
        replayed++;
        if (!canBeWon(start)) {
          unwon.push(`${start.index + 1} (${Object.values(start.savedLevel.enemies).map(({ type }) => type).join(" ")}, at ${percent(start.startHealth, fullHealth)} health)`);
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
const beat = (dragons) => percent(reached.filter((level) => level > dragons * RUN.chapterLength).length, reached.length);
report([
  `dragons beaten: 1st ${beat(1)}, 2nd ${beat(2)}, 3rd ${beat(3)}; half of ${reached.length} games reach level ${quantile(0.5)}, the top 10% level ${quantile(0.9)}, stuck ${stuck}`,
  ...bands
    .map(({ played, won, enemies, turns, health: left }, i) => {
      if (played === 0) return null;
      const first = i === 0 ? 1 : BANDS[i - 1] + 1;
      const name = first === BANDS[i] ? `level ${first}` : `levels ${first}-${BANDS[i]}`;
      return `  ${name}: ${percent(won, played)} won, ${(enemies / played).toFixed(1)} enemies, ${(turns / played).toFixed(1)} turns, ${percent(left, played)} health at the start`;
    })
    .filter(Boolean),
  `  first dragon, no safe tile in reach by turn: ${[3, 5, 7, 9, 11]
    .map((n) => `${n}: ${percent(trapped[n]?.noSafeTile, trapped[n]?.turns)}`)
    .join(", ")}`,
  `  lost levels replayed ${replayed}, never won in ${RETRIES} tries ${unwon.length}, of which not even from full health ${unwonAtFullHealth}`,
  ...unwon.slice(0, 5).map((text) => `    level ${text}`),
]);
