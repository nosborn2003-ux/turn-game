// The rules, the enemies' behaviour and the page. Fighters, levels and upgrades
// are defined in config.js.

const GRID_SIZE = 10;
const TURN_DELAY_MS = 250; // pause before an enemy acts
const STEP_MS = 110; // time to walk one tile
const LUNGE_MS = 340; // a melee attack, there and back
const LUNGE_HIT = 0.4; // how far into the lunge it lands
const SHOT_MS = 140; // a ranged attack, plus SHOT_TILE_MS for each tile it flies
const SHOT_TILE_MS = 45;
const FIRE_MS = 500;
const POPUP_DELAY_MS = 400; // lets the player see what just happened first

// Where the browser saves things
const PROGRESS_KEY = "turn-game-progress";
const RUN_KEY = "turn-game-run";
const RUN_VERSION = 3; // raise this when a change to the game breaks saved runs

const TERRAIN = { river: RIVER, bushes: BUSHES }; // by the name each has in `level`
const TUTORIAL_KEY = "turn-game-tutorial-done";
const MET_KEY = "turn-game-enemies-met"; // the enemy types already introduced

// The steps of the tutorial. Each opens in a pop-up the first time pickHint
// chooses it, and `task` stays on screen while the player tries it.
const HAS_TOUCH = matchMedia("(hover: none)").matches;
const POINT_AT = HAS_TOUCH ? "Tap" : "Point at";
const CLICK = HAS_TOUCH ? "Tap" : "Click";
const LOOK_MS = 1500; // time to look at an enemy's orange tiles
const HINTS = {
  move: {
    title: "Move",
    text: `Blue tiles are where you can move, once per turn. ${POINT_AT} one to see in red what you could attack from there.`,
    task: `Get closer to the Ogre: ${HAS_TOUCH ? "tap a blue tile, then tap it again" : "click a blue tile"}.`,
  },
  attack: {
    title: "Attack",
    text: "The Ogre is in range! Each attack shows its damage ⚔️, accuracy 🎯 and range 🏹. Fireball always hits. Attacking ends your turn.",
    task: "Use Fireball on the Ogre.",
  },
  threat: {
    title: "Look before you act",
    text: `The Ogre has had its turn, and now it's yours again. ${POINT_AT} an enemy to see in orange every tile it could attack next turn.`,
    task: `${POINT_AT} the Ogre on the board.`,
  },
  whack: {
    title: "Staff Whack",
    text: "Staff Whack hurts much more, but it can miss and only reaches the tile next to you. You can move and then attack in the same turn.",
    task: "Stand next to the Ogre and use Staff Whack.",
  },
  upgrade: {
    title: "Choose an upgrade",
    text: "Level cleared! After each level you heal a little and pick an upgrade, which lasts for the rest of the run.",
    task: "Choose an upgrade.",
  },
  archer: {
    title: "Take cover",
    text: "Two enemies this time. The Archer shoots from far away, but rocks block its arrows.",
    task: `${POINT_AT} the Archer to see which tiles are safe.`,
  },
  endTurn: {
    title: "End your turn",
    text: "Your tile wasn't orange, because the rocks shield you from the Archer. You don't have to move or attack: stay here and let the Goblin come to you.",
    task: "Press End turn.",
  },
  goblin: {
    title: "Pick a target",
    text: `The Goblin is in range, and one Fireball defeats it. Your target has a red outline. ${CLICK} another enemy to switch.`,
    task: "Target the Goblin and use Fireball.",
  },
  wait: {
    title: "Not in range yet",
    text: "You can't reach the Goblin from here. Move to a tile where you can, or end your turn and let it come to you.",
    task: "Get the Goblin in range.",
  },
  chase: {
    title: "Finish the fight",
    text: "Only the Archer is left. It backs away and shoots, so move from rock to rock until you can reach it.",
    task: "Defeat the Archer.",
  },
};

const homeEl = document.getElementById("home");
const gameEl = document.getElementById("game");
const continueEl = document.getElementById("continue");
const boardEl = document.getElementById("board");
const effectsEl = document.getElementById("effects");
const statusEl = document.getElementById("status");
const tutorialEl = document.getElementById("tutorial");
const tutorialTextEl = document.getElementById("tutorial-text");
const targetCardEl = document.getElementById("target-card");
const summaryEl = document.getElementById("summary");
const attacksEl = document.getElementById("attacks");
const endTurnEl = document.getElementById("end-turn");
const upgradesEl = document.getElementById("upgrades");
const restartEl = document.getElementById("restart");
const popupEl = document.getElementById("popup");
const leaveEl = document.getElementById("leave");
const progressEl = document.getElementById("progress");
const playerCardEl = document.getElementById("player-card");


// The run
let records = loadRecords(); // { bestLevel, dragonsDefeated }
let hero; // the player's fighter, including upgrades
let ownedUpgrades; // ids, in the order they were picked, repeated for each level
let levelIndex;
let runStats; // { damageDealt, defeatedBy }
let level; // the current one: { enemies, river, bushes }, and for the tutorial { rocks, upgrades }
let isTutorial = false; // the tutorial is a practice run, which is never saved
let hint; // the current step, a key of HINTS
let shownHints; // the steps whose pop-up has been shown
let isLooking; // whether the player has started looking at the enemy they were told to
let hasLooked; // and has had time to see where it could attack

// The current level. Fighters are referred to by id: "player", "goblin1"...
let fighters; // stats by id, in turn order
let health;
let position;
let rocks; // tiles with a rock on them
let fire; // the tiles on fire, which burn the hero on each of the dragon's turns
let poison; // while the hero is poisoned: { turns, damage, slow, cause }
let heroSeenAt; // where the enemies think the hero is, which bushes can make wrong
let revealedIds; // enemies whose place in a bush is known, as they acted since they last moved
let cooldowns; // turns until each of the player's attacks is ready again
let round; // goes up each time the player's turn comes round
let turn; // id of the fighter whose turn it is, or "over"
let outcome; // once over: "cleared" (the level), "won" (the tutorial) or "lost"
let upgradeChoices; // ids on offer after clearing a level
let targetId; // the enemy the player's attacks are aimed at
let hasMoved; // whether the current fighter has used its move this turn
let isAnimating; // true while a move or attack animation is playing
let movingIds; // the fighters being animated, which are hidden from their tiles
let playId = 0; // goes up when play is interrupted, which cancels what was due next

// Touch screens cannot hover, so there the first tap on a tile previews it.
let isTouch = false; // whether the last input was a touch
let tappedTile; // the tile being previewed, or null

// ---- Start page ----

// Also leaves the run being played, which can be continued from its last save.
function showHome() {
  stopPlay();
  const canContinue = resumeRun();
  continueEl.hidden = !canContinue;
  // Only the best next step stands out.
  const isNewcomer = !canContinue && !isTutorialDone();
  document.getElementById("start").classList.toggle("quiet", canContinue || isNewcomer);
  document.getElementById("start-tutorial").classList.toggle("quiet", !isNewcomer);
  if (canContinue) {
    document.getElementById("continue-details").textContent = `Level ${levelIndex + 1}, ${health.player}/${hero.maxHealth} health`;
  }
  document.getElementById("records").textContent = `Best level ${records.bestLevel} · Dragons defeated ${records.dragonsDefeated} 🐲`;
  showPage(homeEl);
}

function showPage(pageEl) {
  homeEl.hidden = pageEl !== homeEl;
  gameEl.hidden = pageEl !== gameEl;
  scrollTo(0, 0);
}

// ---- Runs and levels ----

function startRun() {
  isTutorial = false;
  startFirstLevel();
}

function startTutorial() {
  writeSaved(TUTORIAL_KEY, true);
  isTutorial = true;
  hint = null;
  shownHints = [];
  startFirstLevel();
}

function restart() {
  if (isTutorial) startTutorial();
  else startRun();
}

function chapterOf(index) {
  return Math.floor(index / RUN.chapterLength) + 1;
}

function startFirstLevel() {
  stopPlay();
  showPage(gameEl);
  ownedUpgrades = [];
  buildHero();
  runStats = { damageDealt: 0, defeatedBy: null };
  startLevel(0);
}

function buildHero() {
  hero = structuredClone(HERO);
  const counts = {};
  for (const id of ownedUpgrades) {
    counts[id] = (counts[id] ?? 0) + 1;
    UPGRADES[id].apply(hero, counts[id]);
  }
}

function upgradeLevel(id) {
  return ownedUpgrades.filter((owned) => owned === id).length;
}

function maxUpgradeLevel(id) {
  return UPGRADES[id].levels?.length ?? Infinity;
}

// What the upgrade does at a level, counted from 1.
function upgradeText(id, atLevel) {
  const { levels: texts, text } = UPGRADES[id];
  return texts ? texts[atLevel - 1] : text;
}

// The icons of the upgrades owned, with how many times each was picked.
function ownedUpgradeIcons() {
  return [...new Set(ownedUpgrades)].map((id) => {
    const count = upgradeLevel(id);
    const el = createElement("span", "stat", UPGRADES[id].icon + (count > 1 ? `×${count}` : ""));
    el.title = `${UPGRADES[id].name}: ${upgradeText(id, count)}`;
    return el;
  });
}

// Puts the level's fighters at their starting positions, with full health.
function setUpFighters() {
  const { enemies } = level;
  fighters = { player: hero };
  health = { player: hero.maxHealth };
  position = { player: hero.start };

  const counts = {};
  for (const enemy of enemies) {
    const { type, growth = { health: 1, attack: 1 } } = enemy;
    counts[type] = (counts[type] ?? 0) + 1;
    const id = `${type}${counts[type]}`;
    const isNumbered = enemies.filter((other) => other.type === type).length > 1;
    const stats = structuredClone({ ...ENEMY_TYPES[type], ...enemy });
    if (isNumbered) stats.name += ` ${counts[type]}`;
    stats.maxHealth = Math.round(stats.maxHealth * growth.health);
    if (stats.heal) stats.heal.amount = Math.round(stats.heal.amount * growth.health);
    stats.attack = Math.round(stats.attack * growth.attack);
    if (stats.fire) {
      stats.fire.damage = Math.round(stats.fire.damage * growth.attack);
    }
    fighters[id] = stats;
    health[id] = stats.maxHealth;
    position[id] = enemy.start;
  }
}

function startLevel(index) {
  const heroHealth = index === 0 ? hero.maxHealth : health.player;
  levelIndex = index;
  level = isTutorial ? TUTORIAL_LEVELS[index] : generateLevel(index);
  setUpFighters();
  health.player = heroHealth;

  rocks = level.rocks ?? generateRocks();
  resetLevel();
  saveRecords({ bestLevel: Math.max(records.bestLevel, index + 1) });

  buildPlayerCard();
  buildAttackButtons();
  startTurn("player");
  introduceEnemies();
}

// Clears what is left of the previous level.
function resetLevel() {
  fire = [];
  poison = null;
  heroSeenAt = position.player;
  revealedIds = [];
  cooldowns = {};
  round = 0;
  outcome = null;
  upgradeChoices = [];
  targetId = null;
  isAnimating = false;
  movingIds = [];
  tappedTile = null;
  isLooking = false;
  hasLooked = false;
}

// Explains the enemies, and the terrain, that the player has not met before, once
// per browser. The tutorial has its own hints instead.
function introduceEnemies() {
  const types = newEnemyTypes();
  if (types.length === 0) return;
  const rows = types.flatMap((type) => {
    const { sprite, name, about } = TERRAIN[type] ?? ENEMY_TYPES[type];
    return [createElement("dt", "", createElement("span", "icon", sprite), name), createElement("dd", "", about)];
  });
  let title = types.length === 1 ? "New enemy" : "New enemies";
  if (types.some((type) => type in TERRAIN)) title = types.length === 1 ? "New terrain" : "New in this level";
  showPopup(title, [createElement("dl", "", ...rows)], "Got it");
}

function showPopup(title, content, buttonText) {
  document.getElementById("popup-title").textContent = title;
  document.getElementById("popup-body").replaceChildren(...content);
  document.getElementById("close-popup").textContent = buttonText;
  if (!popupEl.open) popupEl.showModal();
}

function newEnemyTypes() {
  if (isTutorial) return [];
  const met = metEnemyTypes();
  const terrain = Object.keys(TERRAIN).filter((type) => level[type]);
  const present = [...terrain, ...level.enemies.map(({ type }) => type)];
  return [...new Set(present)].filter((type) => !met.includes(type));
}

function metEnemyTypes() {
  const met = readSaved(MET_KEY);
  return Array.isArray(met) ? met : [];
}

// Ends the level if one side is defeated. Returns whether it did.
function checkLevelOver() {
  if (isAlive("player") && enemyIds().some(isAlive)) return false;

  turn = "over";
  fire = [];
  if (!isAlive("player")) {
    outcome = "lost";
    clearSavedRun();
  } else if (isTutorial && levelIndex === TUTORIAL_LEVELS.length - 1) {
    outcome = "won";
  } else {
    outcome = "cleared";
    const healing = isChapterEnd(levelIndex) ? 100 : HEALING;
    healFighter("player", Math.round((hero.maxHealth * healing) / 100));
    if (isChapterEnd(levelIndex)) {
      // Counts as reaching the next level, which unlocks its chapter right away.
      const bestLevel = Math.max(records.bestLevel, levelIndex + 2);
      saveRecords({ bestLevel, dragonsDefeated: records.dragonsDefeated + 1 });
    }
    upgradeChoices = pickUpgradeChoices();
    saveRun();
  }
  const isChapterDone = outcome === "cleared" && isChapterEnd(levelIndex);
  render();
  if (isChapterDone) later(showChapterDone, POPUP_DELAY_MS);
  if (outcome === "won") later(showTutorialDone, POPUP_DELAY_MS);
  return true;
}

// Whether a level is the last of its chapter, with the dragon.
function isChapterEnd(index) {
  return !isTutorial && (index + 1) % RUN.chapterLength === 0;
}

function showChapterDone() {
  const text = createElement("p", "", "You're back to full health.");
  showPopup(`🐲 Chapter ${chapterOf(levelIndex)} complete!`, [text], "Continue");
}

function pickUpgradeChoices() {
  if (level.upgrades) return level.upgrades;
  const nextLevel = levelIndex + 2;
  let available = Object.keys(UPGRADES).filter(
    (id) => upgradeLevel(id) < maxUpgradeLevel(id) && (UPGRADES[id].from ?? 1) <= nextLevel
  );
  const choices = [];
  while (choices.length < UPGRADE_CHOICES && available.length > 0) {
    // Common ones only fill in after a dragon when nothing better is left.
    const better = available.filter((id) => UPGRADES[id].rarity !== "common");
    const pool = isChapterEnd(levelIndex) && better.length > 0 ? better : available;
    const rarity = pickRarity(pool);
    const [choice] = shuffled(pool.filter((id) => UPGRADES[id].rarity === rarity));
    choices.push(choice);
    available = available.filter((id) => id !== choice);
  }
  return shuffled(choices);
}

// Picks one of the rarities found among these upgrades, by how common it is.
function pickRarity(ids) {
  const rarities = Object.keys(RARITIES).filter((rarity) => ids.some((id) => UPGRADES[id].rarity === rarity));
  let roll = Math.random() * rarities.reduce((sum, rarity) => sum + RARITIES[rarity], 0);
  return rarities.find((rarity) => (roll -= RARITIES[rarity]) < 0) ?? rarities.at(-1);
}

function chooseUpgrade(id) {
  if (!upgradeChoices.includes(id)) return;
  const { maxHealth } = hero;
  ownedUpgrades.push(id);
  buildHero();
  health.player += hero.maxHealth - maxHealth;
  startLevel(levelIndex + 1);
}

function shuffled(items) {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const other = Math.floor(Math.random() * (last + 1));
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}

// ---- Making levels ----

function generateLevel(index) {
  const { boss, enemies: options } = RUN;
  const number = index + 1;
  const extraLevels = Math.max(0, number - RUN.steadyLevels);
  const growthOf = (type) => {
    const share = extraLevels * (type === boss.type ? boss.growthShare : 1);
    return { health: 1 + RUN.healthGrowth * share, attack: 1 + RUN.attackGrowth * share };
  };

  let budget = Math.min(RUN.firstBudget + RUN.budgetPerLevel * index, RUN.maxBudget);
  const starts = shuffled(allTiles().filter(({ row }) => row <= 1));
  const types = [];
  if (isChapterEnd(index)) {
    types.push(boss.type);
    budget -= boss.cost;
  }
  const newType = Object.keys(options).find((type) => options[type].from === number);
  if (newType) {
    types.push(newType);
    budget -= options[newType].cost;
  }
  while (types.length < RUN.maxEnemies) {
    const affordable = Object.keys(options).filter(
      (type) =>
        options[type].from <= number &&
        options[type].cost <= budget &&
        types.filter((other) => other === type).length < options[type].max
    );
    if (affordable.length === 0) break;
    const type = shuffled(affordable)[0];
    types.push(type);
    budget -= options[type].cost;
  }
  // Healers go last, as they need someone to heal if any are left out below.
  types.sort((a, b) => Boolean(ENEMY_TYPES[a].heal) - Boolean(ENEMY_TYPES[b].heal));

  const enemies = types.map((type, i) => ({ type, start: starts[i], growth: growthOf(type) }));
  while (enemies.length > 1 && estimateToll(enemies) > RUN.maxToll * hero.maxHealth) enemies.pop();

  const { from, alwaysUntil, chance } = RUN.river;
  const { forest } = RUN;
  const isForest = number >= forest.from && number <= forest.alwaysUntil;
  const riverChance = isForest ? forest.riverChance : chance;
  const hasRiver = number >= from && (number <= alwaysUntil || Math.random() < riverChance);
  const hasBushes = isForest || (number > forest.alwaysUntil && Math.random() < forest.chance);
  const river = hasRiver ? generateRiver() : null;
  const taken = [hero.start, ...enemies.map(({ start }) => start), ...(river ? [...river.water, ...river.bridges] : [])];
  return { enemies, river, bushes: hasBushes ? generateBushes(taken) : null };
}

// A few groups of bushes, apart from each other and on tiles that aren't `taken`.
function generateBushes(taken) {
  const { groups, groupSize } = RUN.forest;
  const free = allTiles().filter((tile) => !includesTile(taken, tile));
  let bushes;
  // A group can get boxed in, so it tries again until all of them fit.
  for (let tries = 0; tries < 50 && bushes?.length !== groups * groupSize; tries++) {
    bushes = [];
    for (let i = 0; i < groups; i++) bushes.push(...growGroup(free, bushes, groupSize));
  }
  return bushes;
}

// Tiles next to each other, which don't touch the `others`.
function growGroup(free, others, size) {
  const open = shuffled(free.filter((tile) => others.every((other) => distance(other, tile) > 1)));
  const group = open.slice(0, 1);
  const touching = (tile) => group.filter((other) => distance(other, tile) === 1).length;
  while (group.length < size) {
    const edge = shuffled(open.filter((tile) => !includesTile(group, tile) && touching(tile) > 0));
    if (edge.length === 0) break;
    // Prefers tiles that touch more of the group, for a clump and not a line.
    group.push(edge.slice(0, 3).sort((a, b) => touching(b) - touching(a))[0]);
  }
  return group;
}

// A river from the left edge to the right one, as { water, bridges }. Wherever it
// moves up or down a row, both rows have water, so that it has no gaps.
function generateRiver() {
  const { topRow, bottomRow, bridges: bridgeCount, wideBridgeChance } = RUN.river;
  while (true) {
    const water = [];
    const crossings = []; // where a bridge would have land on both sides
    let row = topRow + Math.floor(Math.random() * (bottomRow - topRow + 1));
    for (let col = 0; col < GRID_SIZE; col++) {
      const step = col > 0 && Math.random() < 0.4 ? shuffled([-1, 1])[0] : 0;
      const next = Math.min(bottomRow, Math.max(topRow, row + step));
      water.push({ row, col });
      if (next === row) crossings.push({ row, col });
      else water.push({ row: next, col });
      row = next;
    }
    const bridges = [];
    for (const tile of shuffled(crossings)) {
      const isApart = bridges.every((other) => Math.abs(other.col - tile.col) >= 4);
      if (isApart && bridges.length < bridgeCount) bridges.push(tile);
    }
    if (bridges.length === bridgeCount) {
      // Some are two tiles wide, where the river runs straight.
      for (const { row, col } of [...bridges]) {
        const beside = crossings.filter((tile) => tile.row === row && Math.abs(tile.col - col) === 1);
        if (beside.length > 0 && Math.random() < wideBridgeChance) bridges.push(shuffled(beside)[0]);
      }
      return { water: water.filter((tile) => !includesTile(bridges, tile)), bridges };
    }
  }
}

// Roughly how much damage the enemies would do if the hero stood among them and
// defeated them one by one, the quickest first.
function estimateToll(enemies) {
  const average = (fighter, attacks) =>
    attacks.reduce((sum, attack) => sum + damageOf(fighter, attack) * attack.hitChance, 0) / attacks.length;
  const usable = Object.values(hero.attacks).filter((attack) => !attack.cooldown);
  const heroDamage = Math.max(...usable.map((attack) => average(hero, [attack])));
  let turns = 0;
  return enemies
    .map(({ type, growth }) => {
      const { maxHealth, attacks, fire: blast } = ENEMY_TYPES[type];
      const damage = average(ENEMY_TYPES[type], Object.values(attacks)) + (blast?.damage ?? 0);
      return {
        turnsToDefeat: Math.ceil((maxHealth * growth.health) / heroDamage),
        damage: damage * growth.attack,
      };
    })
    .sort((a, b) => a.turnsToDefeat - b.turnsToDefeat)
    .reduce((toll, { turnsToDefeat, damage }) => toll + damage * (turns += turnsToDefeat), 0);
}

// ---- Saving ----

function readSaved(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null; // Unreadable, or the browser blocks storage.
  }
}

function writeSaved(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // It still counts until the page is closed.
  }
}

function loadRecords() {
  const saved = readSaved(PROGRESS_KEY) ?? {};
  // From when there was a six-level run, which ended with a dragon, and a
  // separate endless mode.
  const { runsWon = 0, bestEndless = 0 } = saved;
  const bestLevel = Math.max(saved.bestLevel ?? 1, bestEndless);
  const dragonsDefeated = saved.dragonsDefeated ?? runsWon;
  if ([bestLevel, dragonsDefeated].every(Number.isInteger)) return { bestLevel, dragonsDefeated };
  return { bestLevel: 1, dragonsDefeated: 0 };
}

function saveRecords(changes) {
  if (isTutorial) return;
  records = { ...records, ...changes };
  writeSaved(PROGRESS_KEY, records);
}

// Runs are saved at the start of each of the player's turns and after clearing
// a level, so reloading the page goes back to there.
function saveRun() {
  if (isTutorial) return;
  writeSaved(RUN_KEY, {
    version: RUN_VERSION,
    ownedUpgrades,
    levelIndex,
    level,
    health,
    position,
    rocks,
    fire,
    poison,
    heroSeenAt,
    revealedIds,
    cooldowns,
    round,
    outcome,
    upgradeChoices,
    targetId,
    runStats,
  });
}

function clearSavedRun() {
  if (isTutorial) return;
  writeSaved(RUN_KEY, null);
}

// Continues the saved run. Returns whether there was one that could be.
function resumeRun() {
  isTutorial = false;
  const saved = readSaved(RUN_KEY);
  if (saved?.version !== RUN_VERSION) return false;
  try {
    ({ ownedUpgrades, levelIndex, level } = saved);
    buildHero();
    setUpFighters();
    // Its enemies may have been changed since.
    if (Object.keys(fighters).join() !== Object.keys(saved.health).join()) return false;
    ({ health, position, rocks, fire, cooldowns, round, outcome } = saved);
    ({ upgradeChoices, targetId, runStats } = saved);
    ({ heroSeenAt = position.player, revealedIds = [], poison = null } = saved);
    for (const id of Object.keys(health)) health[id] = Math.min(health[id], fighters[id].maxHealth);
    turn = outcome === null ? "player" : "over";
    hasMoved = false;
    isAnimating = false;
    movingIds = [];
    tappedTile = null;
    buildPlayerCard();
    buildAttackButtons();
    render();
    return true;
  } catch {
    return false;
  }
}

// ---- Tutorial ----

function isTutorialDone() {
  return records.bestLevel > 1 || readSaved(TUTORIAL_KEY) === true;
}

// The hint for what the player could do now. While they have to wait, it stays
// the same.
function pickHint() {
  if (outcome === "cleared") return "upgrade";
  if (!canPlayerAct()) return hint;
  const inRange = enemyIds().filter((id) => playerAttacksOn(id).length > 0);
  if (levelIndex === 0) {
    if (runStats.damageDealt === 0) return inRange.length > 0 ? "attack" : "move";
    return hasLooked ? "whack" : "threat";
  }
  if (round === 1) return hasLooked ? "endTurn" : "archer";
  if (!isAlive("goblin1")) return "chase";
  return inRange.includes("goblin1") ? "goblin" : "wait";
}

function showHint(id) {
  const isCurrent = isTutorial && hint === id && (canPlayerAct() || outcome === "cleared");
  if (!isCurrent || shownHints.includes(id) || popupEl.open) return;
  shownHints.push(id);
  const { title, text, task } = HINTS[id];
  showPopup(title, [createElement("p", "", text), createElement("p", "task", task)], id === "upgrade" ? "Got it" : "Try it");
}

function showTutorialDone() {
  const text = "You know the basics, and new enemies are explained when you meet them. Start a real run, and see how far you can get!";
  showPopup("🎓 Tutorial complete!", [createElement("p", "", text)], "Back to start page");
}

// ---- Turns ----

function startTurn(fighterId) {
  turn = fighterId;
  hasMoved = false;
  tappedTile = null;
  noticeHero();
  if (turn === "player") {
    round++;
    for (const id of Object.keys(cooldowns)) cooldowns[id] = Math.max(0, cooldowns[id] - 1);
    updateTarget();
    saveRun();
  }
  render();
  if (turn !== "player") later(startEnemyTurn, TURN_DELAY_MS);
}

function endTurn() {
  if (turn === "player" && poison) {
    const { damage, cause } = poison;
    poison = poison.turns > 1 ? { ...poison, turns: poison.turns - 1 } : null;
    damageFighter("player", damage, cause);
    if (checkLevelOver()) {
      render();
      return;
    }
  }
  const order = Object.keys(fighters);
  let next = order.indexOf(turn);
  do {
    next = (next + 1) % order.length;
  } while (!isAlive(order[next]));
  startTurn(order[next]);
}

// Calls `action` after a delay, unless the run is left or restarted before then.
function later(action, ms) {
  const id = playId;
  setTimeout(() => {
    if (id === playId) action();
  }, ms);
}

function stopPlay() {
  playId++;
  effectsEl.replaceChildren();
}

function enemyIds() {
  return Object.keys(fighters).filter((id) => id !== "player");
}

function isAlive(fighterId) {
  return health[fighterId] > 0;
}

function canPlayerAct() {
  return turn === "player" && !isAnimating;
}

// ---- Grid ----

function distance(a, b) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function sameTile(a, b) {
  return a.row === b.row && a.col === b.col;
}

function includesTile(tiles, tile) {
  return tiles.some((other) => sameTile(other, tile));
}

function isOnGrid({ row, col }) {
  return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
}

function neighbours({ row, col }) {
  return [
    { row: row - 1, col },
    { row: row + 1, col },
    { row, col: col - 1 },
    { row, col: col + 1 },
  ].filter(isOnGrid);
}

function tileAt(index) {
  return { row: Math.floor(index / GRID_SIZE), col: index % GRID_SIZE };
}

function allTiles() {
  return Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, index) => tileAt(index));
}

function tileElement({ row, col }) {
  return boardEl.children[row * GRID_SIZE + col];
}

function isRock(tile) {
  return includesTile(rocks, tile);
}

function isWater(tile) {
  return includesTile(level.river?.water ?? [], tile);
}

function isBridge(tile) {
  return includesTile(level.river?.bridges ?? [], tile);
}

function isBush(tile) {
  return includesTile(level.bushes ?? [], tile);
}

// Whether the fighter could see somebody on tile `to` from tile `from`. Bushes hide
// those inside, except from close by.
function canSee(fighterId, from, to) {
  return !isBush(to) || distance(from, to) <= BUSH_SIGHT || Boolean(fighters[fighterId].seesIntoBushes);
}

function isInSight(enemyId) {
  return canSee("player", position.player, position[enemyId]);
}

// The living fighter on a tile, as far as the player knows.
function knownFighterAt(tile) {
  const id = livingFighterAt(tile);
  return id && isKnown(id) ? id : undefined;
}

function isKnown(fighterId) {
  return fighterId === "player" || isInSight(fighterId) || revealedIds.includes(fighterId);
}

// Acting from a bush shows the other side where you are, but you stay protected.
function reveal(fighterId) {
  if (fighterId === "player") heroSeenAt = position.player;
  else if (!revealedIds.includes(fighterId)) revealedIds.push(fighterId);
}

// Updates where the enemies think the hero is, now that it has walked along `path`.
// What one enemy sees, they all know. Once they have lost the hero, they search the
// closest bush that none of them can see into.
function noticeHero(path = [position.player]) {
  const isSeen = (tile) => enemyIds().some((id) => isAlive(id) && canSee(id, position[id], tile));
  heroSeenAt = path.findLast(isSeen) ?? heroSeenAt;
  if (sameTile(heroSeenAt, position.player) || !isSeen(heroSeenAt)) return;
  const unseen = shuffled((level.bushes ?? []).filter((tile) => !isSeen(tile)));
  unseen.sort((a, b) => distance(a, heroSeenAt) - distance(b, heroSeenAt));
  heroSeenAt = unseen[0] ?? position.player;
}

function canCrossWater(fighterId) {
  const { swims, flies } = fighters[fighterId];
  return Boolean(swims || flies);
}

function livingFighterAt(tile) {
  return Object.keys(fighters).find((id) => isAlive(id) && sameTile(position[id], tile));
}

// Whether the straight line between the centres of two tiles passes through
// a third tile. Only touching its corner does not count.
function lineCrossesTile(from, to, tile) {
  let enter = 0;
  let exit = 1;
  for (const axis of ["row", "col"]) {
    const delta = to[axis] - from[axis];
    const near = tile[axis] - 0.5 - from[axis];
    const far = near + 1;
    if (delta === 0) {
      if (near >= 0 || far <= 0) return false;
    } else {
      enter = Math.max(enter, Math.min(near / delta, far / delta));
      exit = Math.min(exit, Math.max(near / delta, far / delta));
    }
  }
  return exit - enter > 1e-9;
}

function hasClearShot(from, to) {
  return !rocks.some((rock) => lineCrossesTile(from, to, rock));
}

// Every tile that can be walked to from `start`, nearest first, with the
// number of steps it takes and the tile walked from (`previous`). Rocks and
// the `blocked` tiles are in the way.
function walkableTiles(start, maxSteps = Infinity, blocked = [], crossesWater = false) {
  const found = [{ ...start, steps: 0, previous: null }];
  for (const current of found) {
    if (current.steps === maxSteps) break;
    for (const tile of neighbours(current)) {
      const isOpen = !isRock(tile) && (crossesWater || !isWater(tile));
      if (isOpen && !includesTile(blocked, tile) && !includesTile(found, tile)) {
        found.push({ ...tile, steps: current.steps + 1, previous: current });
      }
    }
  }
  return found;
}

// Picks random tiles for the rocks, leaving space around each fighter's start and
// the bridges, and making sure no part of the grid is walled off.
function generateRocks() {
  const starts = Object.values(position);
  const { water, bridges } = level.river ?? { water: [], bridges: [] };
  const keepClear = [...starts, ...bridges];
  const free = allTiles().filter((tile) => !isWater(tile) && !isBush(tile) && keepClear.every((other) => distance(other, tile) > 1));
  const count = level.river ? RUN.river.rocks : level.bushes ? RUN.forest.rocks : ROCK_COUNT;
  const openTiles = GRID_SIZE * GRID_SIZE - count - water.length;

  rocks = []; // so that the last level's rocks do not get in the way
  while (true) {
    const picked = shuffled(free).slice(0, count);
    if (walkableTiles(starts[0], Infinity, picked).length === openTiles) return picked;
  }
}

function moveRangeOf(fighterId) {
  const slow = fighterId === "player" && poison ? poison.slow : 0;
  return Math.max(1, fighters[fighterId].moveRange - slow);
}

// Tiles the fighter can be on after moving, starting with its current one. For the
// hero, enemies it doesn't know about are not left out.
function reachableTiles(fighterId) {
  const isInTheWay = (id) => id !== fighterId && isAlive(id) && (fighterId !== "player" || isKnown(id));
  const others = Object.keys(fighters).filter(isInTheWay);
  const blocked = others.map((id) => position[id]);
  return walkableTiles(position[fighterId], moveRangeOf(fighterId), blocked, canCrossWater(fighterId));
}

// ---- Attacks ----

// The damage of an attack from tile `from`, if that is known.
function damageOf(fighter, attack, from) {
  const bonus = from && isBush(from) ? (fighter.bushMultiplier ?? 1) : 1;
  return Math.round(fighter.attack * attack.multiplier * bonus);
}

// What an attack's poison does each turn.
function poisonDamageOf(fighter, attack) {
  return Math.round(fighter.attack * attack.poison.multiplier);
}

function isInReach(attack, from, to) {
  return distance(from, to) <= attack.range && hasClearShot(from, to);
}

// Ids of the fighter's attacks that are not on cooldown.
function readyAttacks(fighterId) {
  const ids = Object.keys(fighters[fighterId].attacks);
  return fighterId === "player" ? ids.filter((id) => !cooldowns[id]) : ids;
}

// Ids of the fighter's ready attacks that can hit tile `to` from tile `from`.
function attacksReaching(fighterId, from, to) {
  if (!canSee(fighterId, from, to)) return [];
  const { attacks } = fighters[fighterId];
  return readyAttacks(fighterId).filter((id) => isInReach(attacks[id], from, to));
}

// Ids of the attacks the player can use on an enemy from its current tile.
function playerAttacksOn(enemyId) {
  if (!isAlive(enemyId)) return [];
  return attacksReaching("player", position.player, position[enemyId]);
}

// Tiles the enemy could attack on its next turn, wherever the others go.
function threatenedTiles(enemyId) {
  const stops = walkableTiles(position[enemyId], fighters[enemyId].moveRange, [], canCrossWater(enemyId));
  return allTiles().filter((tile) => stops.some((stop) => attacksReaching(enemyId, stop, tile).length > 0));
}

// The enemies a bouncing attack hits: the first, then each time the closest one that
// is in reach of the last and hasn't been hit yet.
function chainFrom(firstId, bounce) {
  const chain = [firstId];
  while (true) {
    const last = position[chain.at(-1)];
    const next = enemyIds()
      .filter((id) => isAlive(id) && !chain.includes(id) && isInReach({ range: bounce }, last, position[id]))
      .sort((a, b) => distance(last, position[a]) - distance(last, position[b]))[0];
    if (!next) return chain;
    chain.push(next);
  }
}

// Hits one enemy after another, for as long as it doesn't miss.
function performChain(attackerId, attack, [victimId, ...others], onDone, from = position[attackerId]) {
  reveal(attackerId);
  isAnimating = true;
  render();
  const duration = showShot(attack.effect, from, position[victimId]);
  later(() => {
    isAnimating = false;
    const hasHit = strike(attackerId, attack, victimId);
    if (hasHit && others.length > 0) performChain(attackerId, attack, others, onDone, position[victimId]);
    else if (!checkLevelOver()) onDone();
  }, duration);
}

function performAttack(attackerId, attackId, victimIds, onDone) {
  const attack = fighters[attackerId].attacks[attackId];
  const from = position[attackerId];
  const targets = victimIds.map((id) => position[id]);

  reveal(attackerId);
  isAnimating = true;
  render();
  const duration = attack.effect === "lunge" ? showLunge(from, targets) : showShot(attack.effect, from, targets[0]);
  later(() => {
    isAnimating = false;
    const hitIds = victimIds.filter((id) => strike(attackerId, attack, id));
    if (checkLevelOver()) return;
    if (attack.push) {
      pushBack(attackerId, attack.push, hitIds.filter(isAlive), onDone);
    } else {
      onDone();
    }
  }, duration);
}

// Rolls to hit and deals the damage. Returns whether it hit.
function strike(attackerId, attack, victimId) {
  const attacker = fighters[attackerId];
  if (Math.random() >= attack.hitChance) {
    showFloatingText(position[victimId], "Miss");
    return false;
  }

  const damage = damageOf(attacker, attack, position[attackerId]);
  const isAdjacent = distance(position[attackerId], position[victimId]) === 1;
  showShake(position[victimId]);
  damageFighter(victimId, damage, `${attacker.name}'s ${attack.name}`);
  if (!isAlive(victimId) && isAdjacent) healFighter(attackerId, attacker.healOnKill ?? 0);
  if (attack.poison) {
    const { turns, slow } = attack.poison;
    poison = { turns, slow, damage: poisonDamageOf(attacker, attack), cause: `${attacker.name}'s poison` };
  }
  return true;
}

// `cause` is what the run summary says if this defeats the hero.
function damageFighter(fighterId, damage, cause) {
  const lost = Math.min(damage, health[fighterId]);
  if (fighterId !== "player") runStats.damageDealt += lost;
  health[fighterId] = Math.max(0, health[fighterId] - damage);
  showFloatingText(position[fighterId], `-${damage}`);
  if (isAlive(fighterId)) return;
  if (fighterId === "player") {
    runStats.defeatedBy = cause;
  }
  if (fighters[fighterId].fire) {
    fire = [];
  }
}

function healFighter(fighterId, amount) {
  const { maxHealth } = fighters[fighterId];
  const healed = Math.min(amount, maxHealth - health[fighterId]);
  if (healed === 0) return;
  health[fighterId] += healed;
  showFloatingText(position[fighterId], `+${healed}`);
}

// Pushes fighters straight away from the attacker. Those stopped early by a
// rock, the edge or another fighter are slammed into it, which hurts. Those that
// end up in water they can't cross are swept away.
function pushBack(attackerId, { tiles, slamMultiplier }, victimIds, onDone) {
  const slamDamage = Math.round(fighters[attackerId].attack * slamMultiplier);
  const from = position[attackerId];
  const moves = [];
  const slammedIds = [];
  const sweptIds = [];
  for (const id of victimIds) {
    const rowStep = Math.sign(position[id].row - from.row);
    const colStep = Math.sign(position[id].col - from.col);
    const path = [position[id]];
    while (path.length <= tiles) {
      const last = path[path.length - 1];
      const next = { row: last.row + rowStep, col: last.col + colStep };
      if (!isOnGrid(next) || isRock(next) || livingFighterAt(next)) {
        slammedIds.push(id);
        break;
      }
      path.push(next);
      if (isWater(next) && !canCrossWater(id)) {
        sweptIds.push(id);
        break;
      }
    }
    moves.push({ id, path });
  }

  animateMoves(moves, STEP_MS, () => {
    for (const id of slammedIds) {
      damageFighter(id, slamDamage);
      if (!isAlive(id)) healFighter(attackerId, fighters[attackerId].healOnKill ?? 0);
    }
    for (const id of sweptIds) {
      damageFighter(id, health[id]);
      healFighter(attackerId, fighters[attackerId].healOnKill ?? 0);
    }
    if (!checkLevelOver()) onDone();
  });
}

// Walks the fighter to a tile found by reachableTiles, then calls `onArrival`.
function moveFighter(fighterId, destination, onArrival) {
  hasMoved = true;
  tappedTile = null;
  const path = [];
  for (let tile = destination; tile !== null; tile = tile.previous) path.unshift(tile);
  if (path.length > 1) revealedIds = revealedIds.filter((id) => id !== fighterId);
  animateMoves([{ id: fighterId, path }], STEP_MS, () => {
    noticeHero(fighterId === "player" ? path : undefined);
    onArrival();
  });
}

// Moves fighters along their paths, all at once, then calls `onDone`.
function animateMoves(moves, stepMs, onDone) {
  const actual = moves.filter(({ path }) => path.length > 1);
  for (const { id, path } of actual) {
    const { row, col } = path[path.length - 1];
    position[id] = { row, col };
  }
  if (actual.length === 0 || prefersReducedMotion()) {
    onDone();
    return;
  }

  const pace = stepMs;
  isAnimating = true;
  movingIds = actual.map(({ id }) => id);
  render();
  const walkers = actual.map(({ id, path }) => showWalk(id, path, pace));
  const longest = Math.max(...actual.map(({ path }) => path.length - 1));
  later(() => {
    for (const walker of walkers) walker.remove();
    isAnimating = false;
    movingIds = [];
    onDone();
  }, longest * pace);
}

// ---- Player ----

function playerMove(tile) {
  if (!canPlayerAct() || hasMoved) return;
  const destination = reachableTiles("player").find((other) => sameTile(other, tile));
  if (!destination || destination.steps === 0) return;
  // Walking into an enemy hidden in a bush stops the hero in front of it.
  let end = destination;
  for (let step = destination; step.previous; step = step.previous) {
    if (livingFighterAt(step)) end = step.previous;
  }
  moveFighter("player", end, () => {
    updateTarget();
    if (enemyIds().some((id) => playerAttacksOn(id).length > 0)) {
      render();
    } else {
      endTurn(); // Nothing left to do this turn.
    }
  });
}

function playerAttack(attackId) {
  if (!canPlayerAct() || !playerAttacksOn(targetId).includes(attackId)) return;
  const attack = hero.attacks[attackId];
  if (attack.cooldown) cooldowns[attackId] = attack.cooldown;

  const victimIds = attack.hitsAll
    ? enemyIds().filter((id) => isAlive(id) && isInReach(attack, position.player, position[id]))
    : [targetId];
  if (attack.bounce) performChain("player", attack, chainFrom(targetId, attack.bounce), endTurn);
  else performAttack("player", attackId, victimIds, endTurn);
}

function selectTarget(enemyId) {
  if (!canPlayerAct() || !isAlive(enemyId) || !isInSight(enemyId)) return;
  targetId = enemyId;
  render();
}

// Keeps the chosen target while it can be attacked. Otherwise switches to the
// closest enemy that can be, or failing that, the closest one in sight, if any.
function updateTarget() {
  if (targetId !== null && playerAttacksOn(targetId).length > 0) return;
  const byDistance = enemyIds()
    .filter((id) => isAlive(id) && isInSight(id))
    .sort((a, b) => distance(position.player, position[a]) - distance(position.player, position[b]));
  const attackable = byDistance.find((id) => playerAttacksOn(id).length > 0);
  if (attackable) {
    targetId = attackable;
  } else if (!byDistance.includes(targetId)) {
    targetId = byDistance[0] ?? null;
  }
}

// ---- Enemies ----

function startEnemyTurn() {
  if (!fighters[turn].fire) {
    enemyAct(endTurn);
    return;
  }
  burnHero(() =>
    enemyAct(() => {
      spreadFire();
      endTurn();
    })
  );
}

// Moves, then heals an ally or attacks if possible, then calls `onDone`.
function enemyAct(onDone) {
  moveFighter(turn, chooseEnemyTile(turn), () => {
    const patientId = findPatient(turn, position[turn]);
    const attackIds = attacksReaching(turn, position[turn], position.player);
    render();
    if (patientId) {
      later(() => performHeal(turn, patientId, onDone), TURN_DELAY_MS);
    } else if (attackIds.length > 0) {
      const attackId = attackIds[Math.floor(Math.random() * attackIds.length)];
      later(() => performAttack(turn, attackId, ["player"], onDone), TURN_DELAY_MS);
    } else {
      onDone();
    }
  });
}

function chooseEnemyTile(enemyId) {
  const tiles = reachableTiles(enemyId);
  const healTiles = tiles.filter((tile) => findPatient(enemyId, tile));
  const attackTiles = tiles.filter((tile) => attacksReaching(enemyId, tile, heroSeenAt).length > 0);
  const usefulTiles = healTiles.length > 0 ? healTiles : attackTiles;
  if (usefulTiles.length > 0) {
    if (!fighters[enemyId].keepsDistance) return usefulTiles[0];
    // From inside a bush if it can, where the hero can't hit it from afar.
    const hiddenTiles = usefulTiles.filter((tile) => isBush(tile) && distance(tile, heroSeenAt) > BUSH_SIGHT);
    const safeTiles = hiddenTiles.length > 0 ? hiddenTiles : usefulTiles;
    const farthest = Math.max(...safeTiles.map((tile) => distance(tile, heroSeenAt)));
    return safeTiles.find((tile) => distance(tile, heroSeenAt) === farthest);
  }

  // Out of reach: get as close as possible to the player, by the way it can go.
  const walks = walkableTiles(heroSeenAt, Infinity, [], canCrossWater(enemyId));
  const stepsLeft = (tile) => walks.find((other) => sameTile(other, tile)).steps;
  const shortest = Math.min(...tiles.map(stepsLeft));
  return tiles.find((tile) => stepsLeft(tile) === shortest);
}

// The most hurt ally the enemy could heal from a tile, if it can heal at all.
function findPatient(enemyId, from) {
  const { heal } = fighters[enemyId];
  if (!heal) return undefined;
  const missing = (id) => fighters[id].maxHealth - health[id];
  return enemyIds()
    .filter((id) => id !== enemyId && isAlive(id) && missing(id) > 0 && isInReach(heal, from, position[id]))
    .sort((a, b) => missing(b) - missing(a))[0];
}

function performHeal(healerId, patientId, onDone) {
  const { heal } = fighters[healerId];
  reveal(healerId);
  reveal(patientId);
  isAnimating = true;
  render();
  const duration = showShot(heal.effect, position[healerId], position[patientId]);
  later(() => {
    isAnimating = false;
    healFighter(patientId, heal.amount);
    onDone();
  }, duration);
}

// Sets fire to the ground around where the hero seems to be, and to some tiles next
// to the fire so that it spreads. Bushes burn down. Water does not burn, which makes
// a river a firebreak.
function spreadFire() {
  const { fire: blast } = fighters[turn];
  noticeHero();
  const open = allTiles().filter((tile) => !isRock(tile) && !isWater(tile) && !includesTile(fire, tile));
  const around = open.filter((tile) => distance(tile, heroSeenAt) <= blast.radius);
  const edge = open.filter((tile) => !includesTile(around, tile) && fire.some((other) => distance(other, tile) === 1));
  const spread = blast.spread + blast.spreadGrowth * (round - 1);
  const lit = [...around, ...shuffled(edge).slice(0, spread)];
  if (lit.length === 0) return;
  fire = [...fire, ...lit];
  if (level.bushes) level = { ...level, bushes: level.bushes.filter((tile) => !includesTile(lit, tile)) };
  for (const tile of lit) showFlame(tile);
}

// Hurts the hero if it is on fire. Then calls `onDone`, unless that defeated it.
function burnHero(onDone) {
  if (!includesTile(fire, position.player)) {
    onDone();
    return;
  }
  const { damage } = fighters[turn].fire;
  isAnimating = true;
  showFlame(position.player);
  later(() => {
    isAnimating = false;
    damageFighter("player", damage, "Fire");
    if (!checkLevelOver()) onDone();
  }, FIRE_MS);
}

// ---- Effects ----

function prefersReducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function tileCentre(tile) {
  const el = tileElement(tile);
  return { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 };
}

function showEffect(className, { x, y }, keyframes, options) {
  const el = document.createElement("div");
  el.className = className;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  effectsEl.append(el);
  el.animate(keyframes, options).onfinish = () => el.remove();
  return el;
}

function showWalk(fighterId, path, stepMs) {
  const start = tileCentre(path[0]);
  const keyframes = path.map((tile) => {
    const { x, y } = tileCentre(tile);
    const opacity = fighterId === "player" || canSee("player", position.player, tile) ? 1 : 0;
    return { opacity, transform: `translate(-50%, -50%) translate(${x - start.x}px, ${y - start.y}px)` };
  });
  const duration = (path.length - 1) * stepMs;
  // The caller removes the walker on arrival; endDelay keeps it visible until then.
  const el = showEffect("walker", start, keyframes, { duration, easing: "ease-in-out", endDelay: 1000, fill: "forwards" });
  el.textContent = fighters[fighterId].sprite;
  el.classList.toggle("boss", Boolean(fighters[fighterId].isBoss));
  return el;
}

// The attacker leaps at its victims and slashes each. Returns when it lands.
function showLunge(from, targets) {
  const landsAt = LUNGE_MS * LUNGE_HIT;
  if (prefersReducedMotion()) return landsAt;
  const start = tileCentre(from);
  const ways = targets.map((tile) => {
    const { x, y } = tileCentre(tile);
    return { x: x - start.x, y: y - start.y };
  });
  // With several victims, it leaps towards the middle of them.
  const x = ways.reduce((sum, way) => sum + way.x, 0) / ways.length;
  const y = ways.reduce((sum, way) => sum + way.y, 0) / ways.length;
  const tileEl = tileElement(from);
  tileEl.classList.add("lunging");
  tileEl.firstChild.animate(
    [
      { transform: "none", easing: "ease-in" },
      { transform: `translate(${x * -0.15}px, ${y * -0.15}px)`, offset: 0.15, easing: "ease-in" },
      { transform: `translate(${x * 0.55}px, ${y * 0.55}px)`, offset: LUNGE_HIT, easing: "ease-out" },
      { transform: "none" },
    ],
    LUNGE_MS
  ).onfinish = () => tileEl.classList.remove("lunging");

  targets.forEach((tile, i) => {
    const angle = (Math.atan2(ways[i].y, ways[i].x) * 180) / Math.PI;
    const slashEl = showEffect(
      "slash",
      tileCentre(tile),
      [
        { transform: `translate(-50%, -50%) rotate(${angle - 80}deg) scale(0.8)`, opacity: 1 },
        { transform: `translate(-50%, -50%) rotate(${angle + 80}deg) scale(1.1)`, opacity: 0 },
      ],
      { duration: 260, delay: landsAt * 0.8, easing: "ease-out", fill: "backwards" }
    );
    slashEl.style.width = slashEl.style.height = `${tileEl.offsetWidth}px`;
  });
  return landsAt;
}

// A fireball, arrow or spark flies to a tile. Returns when it lands.
function showShot(effect, from, to) {
  const duration = SHOT_MS + SHOT_TILE_MS * distance(from, to);
  if (prefersReducedMotion()) return duration;
  const start = tileCentre(from);
  const end = tileCentre(to);
  const [x, y] = [end.x - start.x, end.y - start.y];
  const turned = `rotate(${Math.atan2(y, x)}rad)`;
  const el = showEffect(
    effect,
    start,
    [
      { transform: `translate(-50%, -50%) ${turned}` },
      { transform: `translate(-50%, -50%) translate(${x}px, ${y}px) ${turned}` },
    ],
    { duration, easing: "ease-in", fill: "forwards" }
  );
  el.style.width = el.style.height = `${tileElement(from).offsetWidth}px`;
  return duration;
}

function showShake(tile) {
  if (prefersReducedMotion()) return;
  const keyframes = [0, -4, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` }));
  tileElement(tile).firstChild.animate(keyframes, 220);
}

function showFlame(tile) {
  const el = showEffect(
    "flame",
    tileCentre(tile),
    [
      { transform: "translate(-50%, -50%) scale(0.6)", opacity: 1 },
      { transform: "translate(-50%, -60%) scale(1.5)", opacity: 0 },
    ],
    { duration: FIRE_MS, easing: "ease-out" }
  );
  el.textContent = "🔥";
}

function showFloatingText(tile, text) {
  const el = showEffect(
    "floating-text",
    tileCentre(tile),
    [
      { transform: "translate(-50%, -50%)", opacity: 1 },
      { transform: "translate(-50%, -170%)", opacity: 0 },
    ],
    { duration: 900, easing: "ease-in" }
  );
  el.textContent = text;
}

// ---- Building the level's cards and buttons ----

function createElement(tag, className, ...children) {
  const el = document.createElement(tag);
  el.className = className;
  el.append(...children);
  return el;
}

// A stat as its emoji and value. The name is there for tooltips and screen readers.
function createStat(statId, value) {
  const { icon, name } = STATS[statId];
  const iconEl = createElement("span", "", icon);
  iconEl.setAttribute("role", "img");
  iconEl.setAttribute("aria-label", name);
  const el = createElement("span", "stat", iconEl, ` ${value}`);
  el.title = name;
  return el;
}

// The damage, range, and accuracy unless it always hits, of one of the fighter's attacks.
function createAttackStats(fighter, attack, from) {
  const stats = [createStat("attack", damageOf(fighter, attack, from))];
  if (attack.hitChance < 1) stats.push(createStat("accuracy", `${Math.round(attack.hitChance * 100)}%`));
  if (attack.poison) stats.push(createStat("poison", poisonDamageOf(fighter, attack)));
  return createElement("span", "stats", ...stats, createStat("attackRange", attack.range));
}

// The enemies have no cards of their own: only the current target is described,
// by renderTargetCard.
function buildPlayerCard() {
  const stats = createElement("span", "stats", createStat("moveRange", hero.moveRange));
  const header = createElement("header", "", createElement("h2", "", `${hero.sprite} ${hero.name}`), stats);
  const bar = createElement("div", "bar", createElement("div", "fill"));
  const card = createElement("section", "fighter", header, createElement("div", "unit", bar, createElement("span", "health")));
  if (ownedUpgrades.length > 0) {
    card.append(createElement("p", "detail", "Upgrades", createElement("span", "stats", ...ownedUpgradeIcons())));
  }
  playerCardEl.replaceChildren(card);
}

// What an enemy can do: a row for each attack or other ability.
function createAbilityRows(fighter) {
  const rows = [];
  for (const attack of Object.values(fighter.attacks)) {
    rows.push(createElement("p", "detail", attack.name, createAttackStats(fighter, attack)));
  }
  if (fighter.heal) {
    const { amount, range } = fighter.heal;
    const stats = createElement("span", "stats", createStat("healing", amount), createStat("attackRange", range));
    rows.push(createElement("p", "detail", fighter.heal.name, stats));
  }
  if (fighter.fire) {
    const stats = createElement("span", "stats", createStat("fire", fighter.fire.damage));
    rows.push(createElement("p", "detail", fighter.fire.name, stats));
  }
  return rows;
}

function buildAttackButtons() {
  const buttons = Object.entries(hero.attacks).map(([id, attack]) => {
    const problem = createElement("small", "problem");
    const button = createElement("button", "", attack.name, createAttackStats(hero, attack), problem);
    button.dataset.attack = id;
    button.addEventListener("click", () => playerAttack(id));
    return button;
  });
  attacksEl.replaceChildren(...buttons);
}

// ---- Rendering ----

function render() {
  renderPlayerCard();
  renderTargetCard();
  renderBoard();
  renderPreviews();
  renderControls();
  renderUpgrades();
  renderSummary();
  renderTutorial();
}

function renderPlayerCard() {
  const share = health.player / hero.maxHealth;
  const fill = playerCardEl.querySelector(".fill");
  const states = [createStat("health", `${health.player}/${hero.maxHealth}`)];
  if (poison) states.unshift(createStat("poison", poison.damage), " ");
  playerCardEl.querySelector(".health").replaceChildren(...states);
  playerCardEl.querySelector("header .stats").replaceChildren(createStat("moveRange", moveRangeOf("player")));
  fill.style.width = `${share * 100}%`;
  fill.classList.toggle("low", share <= 0.3);
  playerCardEl.firstElementChild.classList.toggle("active", turn === "player");
}

// Describes the enemy the player has selected.
function renderTargetCard() {
  targetCardEl.hidden = turn === "over";
  // Keeps its place while there is no enemy in sight, so that nothing jumps around.
  const isShowing = targetId !== null && isInSight(targetId);
  targetCardEl.style.visibility = isShowing ? "" : "hidden";
  if (!isShowing) return;
  const fighter = fighters[targetId];
  const stats = createElement(
    "span",
    "stats",
    createStat("health", `${health[targetId]}/${fighter.maxHealth}`),
    createStat("moveRange", fighter.moveRange)
  );
  const header = createElement("header", "", createElement("h2", "", `${fighter.sprite} ${fighter.name}`), stats);
  targetCardEl.replaceChildren(header, ...createAbilityRows(fighter));
}

function renderBoard() {
  const canMove = canPlayerAct() && !hasMoved;
  const reachable = canMove ? reachableTiles("player").slice(1) : [];

  [...boardEl.children].forEach((tileEl, index) => {
    const tile = tileAt(index);
    // Defeated enemies leave the board; the hero stays, greyed out.
    const occupant = knownFighterAt(tile) ?? (sameTile(position.player, tile) ? "player" : undefined);
    const isEnemy = occupant !== undefined && occupant !== "player";
    const isTargetable = isEnemy && isInSight(occupant);
    const isReachable = includesTile(reachable, tile);
    const isBurning = includesTile(fire, tile);

    let label = `Row ${tile.row + 1}, column ${tile.col + 1}`;
    if (occupant) label += `, ${fighters[occupant].name}`;
    if (isTargetable) label += occupant === targetId ? ", current target" : ", select as target";
    if (isRock(tile)) label += ", rock";
    if (isWater(tile)) label += ", water";
    if (isBridge(tile)) label += ", bridge";
    if (isBush(tile)) label += ", bush";
    if (isBurning) label += ", on fire";
    if (isReachable) label += ", move here";

    let text = isBurning ? STATS.fire.icon : isBush(tile) ? BUSHES.sprite : "";
    if (occupant && !movingIds.includes(occupant)) text = fighters[occupant].sprite;

    tileEl.firstChild.textContent = text;
    tileEl.setAttribute("aria-label", label);
    tileEl.disabled = !(isReachable || (isTargetable && canPlayerAct()));
    // The health bar at the bottom of the tile.
    const hasBar = occupant !== undefined && (!isEnemy || isTargetable) && isAlive(occupant) && !movingIds.includes(occupant);
    const share = hasBar ? health[occupant] / fighters[occupant].maxHealth : 0;
    tileEl.style.setProperty("--health", share);
    tileEl.classList.toggle("has-health", hasBar);
    tileEl.classList.toggle("low-health", hasBar && share <= 0.3);
    tileEl.classList.toggle("rock", isRock(tile));
    tileEl.classList.toggle("water", isWater(tile));
    tileEl.classList.toggle("bridge", isBridge(tile));
    tileEl.classList.toggle("bush", isBush(tile));
    tileEl.classList.toggle("glimpsed", isEnemy && !isTargetable && !movingIds.includes(occupant));
    tileEl.classList.toggle("burning", isBurning);
    tileEl.classList.toggle("reachable", isReachable);
    tileEl.classList.toggle("boss", isEnemy && Boolean(fighters[occupant].isBoss));
    tileEl.classList.toggle("active", occupant !== undefined && occupant === turn);
    tileEl.classList.toggle("target", isEnemy && turn === "player" && occupant === targetId);
    tileEl.classList.toggle("defeated", occupant !== undefined && !isAlive(occupant));
  });
}

// Previews the tile the player is pointing at or has tapped:
// - a tile to move to: in red, what could be attacked from there (a stronger
//   red where every attack reaches)
// - an enemy: in orange, where it could attack next turn
function renderPreviews() {
  const tileEls = [...boardEl.children];
  const { enemyId, moveTile } = canPlayerAct() ? pointedAt() : {};
  const threatened = enemyId ? threatenedTiles(enemyId) : [];
  const askedFor = { threat: "ogre1", archer: "archer1" }[hint];
  if (isTutorial && enemyId && enemyId === askedFor && !isLooking) {
    isLooking = true;
    later(() => {
      hasLooked = true;
      renderTutorial();
    }, LOOK_MS);
  }
  const from = moveTile ?? null;

  const attackCount = readyAttacks("player").length;
  tileEls.forEach((tileEl, index) => {
    const tile = tileAt(index);
    const isAttackable = from !== null && !sameTile(from, tile) && !isRock(tile);
    const count = isAttackable ? attacksReaching("player", from, tile).length : 0;
    tileEl.classList.toggle("in-range", count > 0);
    tileEl.classList.toggle("in-every-range", count > 0 && count === attackCount);
    tileEl.classList.toggle("threatened", includesTile(threatened, tile));
    tileEl.classList.toggle("tapped", isTouch && from !== null && sameTile(from, tile));
  });
}

// The enemy or the tile to move to that the player is pointing at, if any.
function pointedAt() {
  if (isTouch) {
    if (!tappedTile) return {};
    const occupant = knownFighterAt(tappedTile);
    return occupant ? { enemyId: occupant } : { moveTile: tappedTile };
  }
  for (const state of [":hover", ":focus-visible"]) {
    const enemyId = enemyIds().find((id) => isAlive(id) && isKnown(id) && tileElement(position[id]).matches(state));
    if (enemyId) return { enemyId };
    const moveEl = boardEl.querySelector(`.reachable${state}`);
    if (moveEl) return { moveTile: tileAt([...boardEl.children].indexOf(moveEl)) };
  }
  return {};
}

function renderControls() {
  const attacks = canPlayerAct() ? playerAttacksOn(targetId) : [];
  const isOver = turn === "over";

  if (isTutorial) {
    progressEl.textContent = `Tutorial ${levelIndex + 1}/${TUTORIAL_LEVELS.length}`;
  } else {
    progressEl.textContent = `Level ${levelIndex + 1}`;
  }
  statusEl.textContent = statusText();
  for (const button of attacksEl.children) {
    const id = button.dataset.attack;
    button.disabled = !attacks.includes(id);
    button.querySelector(".stats").replaceWith(createAttackStats(hero, hero.attacks[id], position.player));
    button.querySelector(".problem").textContent = canPlayerAct() && button.disabled ? attackProblem(id) : "";
  }
  attacksEl.hidden = isOver;
  endTurnEl.disabled = !canPlayerAct();
  endTurnEl.hidden = isOver;
  // After winning the tutorial, a pop-up leads back to the start page instead.
  restartEl.hidden = outcome !== "lost";
  leaveEl.hidden = restartEl.hidden;
}

function statusText() {
  if (isTutorial && outcome === "lost") return "Defeated, but it was only practice!";
  if (isTutorial && outcome === "won") return "🎓 Tutorial complete!";
  if (outcome === "lost") return `Defeated on level ${levelIndex + 1}`;
  if (outcome === "cleared" && isChapterEnd(levelIndex)) return "🐲 Dragon defeated! Choose an upgrade";
  if (outcome === "cleared") return `Level ${levelIndex + 1} cleared! Choose an upgrade`;
  if (turn !== "player") return `${fighters[turn].name}'s turn...`;
  if (tappedTile && !knownFighterAt(tappedTile)) return "Tap again to move here";
  return hasMoved ? "Attack or end your turn" : "Move or attack";
}

function attackProblem(attackId) {
  if (targetId === null) return "No enemy in sight";
  const attack = hero.attacks[attackId];
  const wait = cooldowns[attackId];
  if (wait) return `Ready in ${wait} ${wait === 1 ? "turn" : "turns"}`;
  if (distance(position.player, position[targetId]) > attack.range) return "Too far";
  return "Rock in the way";
}

function renderTutorial() {
  const isShowing = isTutorial && outcome !== "won" && outcome !== "lost";
  tutorialEl.hidden = !isShowing;
  statusEl.hidden = isShowing;
  if (!isShowing) return;
  hint = pickHint();
  tutorialTextEl.textContent = HINTS[hint].task;
  if (!shownHints.includes(hint)) later(() => showHint(hint), POPUP_DELAY_MS);
}

function renderSummary() {
  summaryEl.hidden = isTutorial || outcome !== "lost";
  if (!summaryEl.hidden) summaryEl.replaceChildren(...createSummaryRows());
}

// How a run ended, for a definition list.
function createSummaryRows() {
  const upgrades = ownedUpgradeIcons().map((el) => el.textContent);
  const rows = {
    "Level reached": levelIndex + 1,
    "Defeated by": runStats.defeatedBy,
    Upgrades: upgrades.join(" ") || "None",
  };
  return Object.entries(rows).flatMap(([label, value]) => [createElement("dt", "", label), createElement("dd", "", `${value}`)]);
}

function renderUpgrades() {
  const buttons = upgradeChoices.map((id) => {
    const { icon, rarity, levels: texts } = UPGRADES[id];
    const next = upgradeLevel(id) + 1;
    const name = UPGRADES[id].name + (texts && next > 1 ? ` ${next}` : "");
    const text = upgradeText(id, next);
    const iconEl = createElement("span", "icon", icon);
    const button = createElement("button", rarity, iconEl, createElement("span", "", name), createElement("small", "", text));
    button.addEventListener("click", () => chooseUpgrade(id));
    return button;
  });
  upgradesEl.replaceChildren(...buttons);
  upgradesEl.hidden = outcome !== "cleared";
}

// ---- Setup ----

function onTileClick(tile) {
  const occupant = knownFighterAt(tile);
  const isSecondTap = tappedTile !== null && sameTile(tappedTile, tile);
  if (isTouch) tappedTile = tile;

  if (occupant && occupant !== "player") {
    selectTarget(occupant);
  } else if (isTouch && !isSecondTap) {
    render();
  } else {
    playerMove(tile);
  }
}

for (const tile of allTiles()) {
  const tileEl = createElement("button", "tile");
  tileEl.addEventListener("click", () => onTileClick(tile));
  for (const type of ["mouseenter", "mouseleave", "focus", "blur"]) {
    tileEl.addEventListener(type, renderPreviews);
  }
  tileEl.append(createElement("span", "sprite"));
  boardEl.append(tileEl);
}

document.addEventListener("pointerdown", (event) => (isTouch = event.pointerType === "touch"), true);
document.addEventListener("keydown", () => (isTouch = false), true);

endTurnEl.addEventListener("click", () => {
  if (canPlayerAct()) endTurn();
});
restartEl.addEventListener("click", restart);

leaveEl.addEventListener("click", showHome);
document.getElementById("restart-run").addEventListener("click", restart);
document.getElementById("quit-run").addEventListener("click", showHome);
continueEl.addEventListener("click", () => {
  showPage(gameEl);
  if (turn !== "over") introduceEnemies(); // in case the page was closed before reading it
});
document.getElementById("close-popup").addEventListener("click", () => popupEl.close());
popupEl.addEventListener("close", () => {
  if (isTutorial && outcome === "won") showHome();
  else writeSaved(MET_KEY, [...metEnemyTypes(), ...newEnemyTypes()]);
});

document.getElementById("start").addEventListener("click", () => startRun());

document.getElementById("start-tutorial").addEventListener("click", startTutorial);
document.getElementById("leave-tutorial").addEventListener("click", showHome);

showHome();
