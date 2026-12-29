// The rules, the enemies' behaviour and the page. Fighters, levels and upgrades
// are defined in config.js.

const GRID_SIZE = 10;
const TURN_DELAY_MS = 250; // pause before an enemy acts
const STEP_MS = 90; // time to walk one tile
const LEAP_MS = 250;
const FIRE_MS = 500;
const POPUP_DELAY_MS = 400; // lets the player see what just happened first
const FAST_PACE = 0.35; // how much of the usual time enemy turns take when sped up

// Where the browser saves things
const PROGRESS_KEY = "turn-game-progress";
const SETTINGS_KEY = "turn-game-settings";
const RUN_KEY = "turn-game-run";
const RUN_VERSION = 2; // raise this when a change to the game breaks saved runs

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
    text: "The Ogre is in range! Each attack shows its damage ⚔️, accuracy 🎯 and range 🏹. Quick Strike always hits. Attacking ends your turn.",
    task: "Use Quick Strike on the Ogre.",
  },
  threat: {
    title: "Look before you act",
    text: `The Ogre has had its turn, and now it's yours again. ${POINT_AT} an enemy to see in orange every tile it could attack next turn.`,
    task: `${POINT_AT} the Ogre on the board.`,
  },
  heavy: {
    title: "Heavy Blow",
    text: "Heavy Blow hurts much more, but it can miss and only reaches the tile next to you. You can move and then attack in the same turn.",
    task: "Stand next to the Ogre and use Heavy Blow.",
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
    text: `The Goblin is in range, and one Quick Strike defeats it. Your target has a red outline. ${CLICK} another enemy to switch.`,
    task: "Target the Goblin and use Quick Strike.",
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
const chapterEl = document.getElementById("chapter");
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
const enemyCardsEl = document.getElementById("enemy-cards");
const playerCardEl = document.getElementById("player-card");
const logEl = document.getElementById("log");
const statKeyEl = document.getElementById("stat-key-list");

let settings = loadSettings(); // { sound, fastEnemies }

// The run
let records = loadRecords(); // { bestLevel, dragonsDefeated }
let hero; // the player's fighter, including upgrades
let ownedUpgrades; // ids, in the order they were picked, repeated for each level
let levelIndex; // while drafting, the last level skipped
let startIndex = 0; // the level the run started from, the first of a chapter
let runStats; // for the summary: { turns, kills, damageDealt, damageTaken, defeatedBy }
let level; // the current one: { name, hint, enemies, river }, and for the tutorial { rocks, upgrades }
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
let fire; // tiles about to burn: { ownerId, tiles }, or null
let scorched; // tiles that have burned, and hurt the hero from then on
let cooldowns; // turns until each of the player's attacks is ready again
let round; // goes up each time the player's turn comes round
let turn; // id of the fighter whose turn it is, or "over"
let outcome; // once over: "cleared" (the level), "won" (the tutorial) or "lost"; or "drafting"
let upgradeChoices; // ids on offer after clearing a level
let buildChoices = []; // while drafting, the builds on offer: { id, upgrades }
let wasHurt; // whether the hero lost health since its last turn, for Ambush
let targetId; // the enemy the player's attacks are aimed at
let hasMoved; // whether the current fighter has used its move this turn
let isSlipping; // whether the player has attacked and can still move, with Slip Away
let isAnimating; // true while a move or attack animation is playing
let movingIds; // the fighters being animated, which are hidden from their tiles
let playId = 0; // goes up when play is interrupted, which cancels what was due next
let turnLogEl; // the current turn's list of messages in the battle log

// Touch screens cannot hover, so there the first tap on a tile previews it.
let isTouch = false; // whether the last input was a touch
let tappedTile; // the tile being previewed, or null

// ---- Start page ----

// Also leaves the run being played, which can be continued from its last save.
function showHome() {
  stopPlay();
  const canContinue = resumeRun();
  continueEl.hidden = !canContinue;
  document.getElementById("replace-note").hidden = !canContinue;
  // Only the best next step stands out.
  const isNewcomer = !canContinue && !isTutorialDone();
  document.getElementById("start").classList.toggle("quiet", canContinue || isNewcomer);
  document.getElementById("start-tutorial").classList.toggle("quiet", !isNewcomer);
  if (canContinue) {
    document.getElementById("continue-details").textContent =
      outcome === "drafting"
        ? `Choosing a build for chapter ${chapterOf(startIndex)}`
        : `Level ${levelIndex + 1}, ${health.player}/${hero.maxHealth} health`;
  }
  showChapters();
  document.getElementById("records").textContent = `Best level ${records.bestLevel} · Dragons defeated ${records.dragonsDefeated} 🐲`;
  showPage(homeEl);
}

// Lists the chapters a run can start from, with the furthest one selected.
function showChapters() {
  const count = chapterOf(records.bestLevel - 1);
  const options = Array.from({ length: count }, (_, i) => new Option(`Chapter ${i + 1}`, i + 1));
  chapterEl.replaceChildren(...options);
  chapterEl.value = count;
  document.getElementById("chapter-row").hidden = count === 1;
  describeStart();
}

function describeStart() {
  const index = firstIndexOf(Number(chapterEl.value));
  document.getElementById("start-details").textContent =
    index === 0 ? "How many dragons can you defeat?" : `Level ${index + 1}, with a build of ${index} upgrades`;
}

function showPage(pageEl) {
  homeEl.hidden = pageEl !== homeEl;
  gameEl.hidden = pageEl !== gameEl;
  scrollTo(0, 0);
}

// ---- Runs and levels ----

// Chapters after the first start by choosing a build, for the levels skipped.
function startRun(chapter = 1) {
  isTutorial = false;
  startIndex = firstIndexOf(chapter);
  startFirstLevel();
}

function startTutorial() {
  writeSaved(TUTORIAL_KEY, true);
  isTutorial = true;
  startIndex = 0;
  hint = null;
  shownHints = [];
  startFirstLevel();
}

// After a defeat, the run starts again from the chapter it got to.
function restart() {
  if (isTutorial) startTutorial();
  else startRun(chapterOf(restartIndex()));
}

function restartIndex() {
  return outcome === "lost" && !isTutorial ? firstIndexOf(chapterOf(levelIndex)) : startIndex;
}

function chapterOf(index) {
  return Math.floor(index / RUN.chapterLength) + 1;
}

function firstIndexOf(chapter) {
  return (chapter - 1) * RUN.chapterLength;
}

function startFirstLevel() {
  stopPlay();
  showPage(gameEl);
  ownedUpgrades = [];
  buildHero();
  runStats = { turns: 0, kills: 0, damageDealt: 0, damageTaken: 0, defeatedBy: null };
  if (startIndex > 0) startDraft();
  else startLevel(0);
}

// Offers builds with the upgrades that the levels skipped would have given.
function startDraft() {
  levelIndex = startIndex - 1;
  level = {
    name: `Prepare for chapter ${chapterOf(startIndex)}`,
    hint: "Choose the upgrades you would have earned on the way.",
    enemies: [],
  };
  setUpFighters();
  rocks = [];
  resetLevel();
  turn = "over";
  outcome = "drafting";
  buildChoices = makeBuilds(startIndex);
  buildCards();
  buildAttackButtons();
  logLevelStart();
  saveRun();
  render();
}

function makeBuilds(size) {
  return shuffled(Object.keys(BUILDS))
    .slice(0, BUILD_CHOICES)
    .map((id) => ({ id, upgrades: makeBuild(id, size) }));
}

// The build's core upgrades, taking a level of each in turn, and then random ones.
function makeBuild(id, size) {
  const { core } = BUILDS[id];
  const upgrades = [];
  const available = () => availableUpgrades(upgrades, size + 1);
  for (let i = 0; i < size * BUILD_CORE_SHARE; i++) {
    const next = core[i % core.length];
    if (available().includes(next)) upgrades.push(next);
  }
  while (upgrades.length < size) upgrades.push(shuffled(available())[0]);
  return upgrades;
}

function chooseBuild(index) {
  if (outcome !== "drafting" || !buildChoices[index]) return;
  ownedUpgrades = buildChoices[index].upgrades;
  buildHero();
  health.player = hero.maxHealth;
  startLevel(startIndex);
}

function buildHero() {
  hero = structuredClone(HERO);
  const counts = {};
  for (const id of ownedUpgrades) {
    counts[id] = (counts[id] ?? 0) + 1;
    UPGRADES[id].apply(hero, counts[id]);
  }
}

function upgradeLevel(id, owned = ownedUpgrades) {
  return owned.filter((other) => other === id).length;
}

function maxUpgradeLevel(id) {
  return UPGRADES[id].levels?.length ?? Infinity;
}

// What the upgrade does at a level, counted from 1.
function upgradeText(id, atLevel) {
  const { levels: texts, text } = UPGRADES[id];
  return texts ? texts[atLevel - 1] : text;
}

// The icons of some upgrades, with how many times each was picked.
function upgradeIcons(upgrades) {
  return [...new Set(upgrades)].map((id) => {
    const count = upgradeLevel(id, upgrades);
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
      stats.fire.scorchDamage = Math.round(stats.fire.scorchDamage * growth.attack);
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

  buildCards();
  buildAttackButtons();
  logLevelStart();
  startTurn("player");
  introduceEnemies();
}

// Clears what is left of the previous level.
function resetLevel() {
  fire = null;
  scorched = [];
  cooldowns = {};
  round = 0;
  outcome = null;
  upgradeChoices = [];
  buildChoices = [];
  wasHurt = false;
  isSlipping = false;
  targetId = null;
  isAnimating = false;
  movingIds = [];
  tappedTile = null;
  isLooking = false;
  hasLooked = false;
}

// Explains the enemies, and the river, that the player has not met before, once
// per browser. The tutorial has its own hints instead.
function introduceEnemies() {
  const types = newEnemyTypes();
  if (types.length === 0) return;
  const rows = types.flatMap((type) => {
    const { sprite, name, about } = type === "river" ? RIVER : ENEMY_TYPES[type];
    return [createElement("dt", "", createElement("span", "icon", sprite), name), createElement("dd", "", about)];
  });
  let title = types.length === 1 ? "New enemy" : "New enemies";
  if (types.includes("river")) title = types.length === 1 ? "New terrain" : "New in this level";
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
  const present = [...(level.river ? ["river"] : []), ...level.enemies.map(({ type }) => type)];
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
  fire = null;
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
  playEffect(isChapterDone ? "won" : outcome);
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
  const chapter = chapterOf(levelIndex);
  const text = `You defeated the dragon! You are back to full health, and can choose an upgrade. The next chapter will be harder, but from now on you can start a run from chapter ${chapter + 1}.`;
  const summary = createElement("dl", "summary", ...createSummaryRows());
  showPopup(`🐲 Chapter ${chapter} complete!`, [createElement("p", "", text), summary], "Continue");
}

// Ids of the upgrades that can still be added to those owned.
function availableUpgrades(owned, nextLevel) {
  return Object.keys(UPGRADES).filter(
    (id) => upgradeLevel(id, owned) < maxUpgradeLevel(id) && (UPGRADES[id].from ?? 1) <= nextLevel
  );
}

function pickUpgradeChoices() {
  if (level.upgrades) return level.upgrades;
  const available = shuffled(availableUpgrades(ownedUpgrades, levelIndex + 2));
  const special = available.filter((id) => UPGRADES[id].special);
  const guaranteed = isChapterEnd(levelIndex) ? special : special.slice(0, 1);
  const choices = [...guaranteed, ...available.filter((id) => !guaranteed.includes(id))];
  return shuffled(choices.slice(0, UPGRADE_CHOICES));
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

  const percent = (rate) => `${Math.round(rate * extraLevels * 100)}%`;
  let advice = "It only hits what's next to it. A dragon waits at the end of the chapter!";
  if (index > 0) advice = "Use the rocks as cover, and don't get surrounded.";
  if (extraLevels > 0) {
    advice = `Enemies have up to ${percent(RUN.healthGrowth)} more health and ${percent(RUN.attackGrowth)} more attack.`;
  }
  if (isChapterEnd(index)) advice = "Dodge the fire, and win before you run out of ground.";
  const { from, alwaysUntil, chance } = RUN.river;
  const hasRiver = number >= from && (number <= alwaysUntil || Math.random() < chance);
  return {
    name: describeEnemies(enemies.map(({ type }) => type)),
    hint: advice,
    enemies,
    river: hasRiver ? generateRiver() : null,
  };
}

// A river from the left edge to the right one, as { water, bridges }. Wherever it
// moves up or down a row, both rows have water, so that it has no gaps.
function generateRiver() {
  const { topRow, bottomRow, bridges: bridgeCount } = RUN.river;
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
      const damage = average(ENEMY_TYPES[type], Object.values(attacks)) + (blast?.scorchDamage ?? 0);
      return {
        turnsToDefeat: Math.ceil((maxHealth * growth.health) / heroDamage),
        damage: damage * growth.attack,
      };
    })
    .sort((a, b) => a.turnsToDefeat - b.turnsToDefeat)
    .reduce((toll, { turnsToDefeat, damage }) => toll + damage * (turns += turnsToDefeat), 0);
}

// Such as "2 Archers, Healer".
function describeEnemies(types) {
  return [...new Set(types)]
    .map((type) => {
      const count = types.filter((other) => other === type).length;
      const { name } = ENEMY_TYPES[type];
      return count > 1 ? `${count} ${name}s` : name;
    })
    .join(", ");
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

function loadSettings() {
  const { sound = false, fastEnemies = false } = readSaved(SETTINGS_KEY) ?? {};
  return { sound, fastEnemies };
}

function changeSettings(changes) {
  settings = { ...settings, ...changes };
  writeSaved(SETTINGS_KEY, settings);
}

// Runs are saved at the start of each of the player's turns and after clearing
// a level, so reloading the page goes back to there.
function saveRun() {
  if (isTutorial) return;
  writeSaved(RUN_KEY, {
    version: RUN_VERSION,
    ownedUpgrades,
    startIndex,
    levelIndex,
    level,
    health,
    position,
    rocks,
    fire,
    scorched,
    cooldowns,
    round,
    outcome,
    upgradeChoices,
    buildChoices,
    wasHurt,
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
    // Runs saved before there were checkpoints all started from level 1.
    ({ ownedUpgrades, startIndex = 0, levelIndex, level } = saved);
    buildHero();
    if (saved.outcome === "drafting" && !saved.buildChoices?.every(({ id }) => BUILDS[id])) {
      // From before these builds, such as when upgrades were chosen one at a time.
      ownedUpgrades = [];
      buildHero();
      startDraft();
      return true;
    }
    setUpFighters();
    // Its enemies may have been changed since.
    if (Object.keys(fighters).join() !== Object.keys(saved.health).join()) return false;
    ({ health, position, rocks, fire, scorched, cooldowns, round, outcome } = saved);
    ({ upgradeChoices, buildChoices = [], wasHurt = false, targetId, runStats } = saved);
    for (const id of Object.keys(health)) health[id] = Math.min(health[id], fighters[id].maxHealth);
    turn = outcome === null ? "player" : "over";
    hasMoved = false;
    isSlipping = false;
    isAnimating = false;
    movingIds = [];
    tappedTile = null;
    buildCards();
    buildAttackButtons();
    logLevelStart();
    log("Your run was restored.");
    if (turn === "player") logTurnStart("player");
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
    return hasLooked ? "heavy" : "threat";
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
  isSlipping = false;
  tappedTile = null;
  if (turn === "player") {
    round++;
    runStats.turns++;
    for (const id of Object.keys(cooldowns)) cooldowns[id] = Math.max(0, cooldowns[id] - 1);
    updateTarget();
    saveRun();
  }
  logTurnStart(turn);
  render();
  if (turn !== "player") later(startEnemyTurn, paced(TURN_DELAY_MS));
}

function endTurn() {
  if (turnLogEl.children.length === 0) log(`${fighters[turn].name} waits.`);
  if (turn === "player") wasHurt = false;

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

// How long something should take, given that enemy turns can be sped up.
function paced(ms) {
  return settings.fastEnemies && turn !== "player" ? ms * FAST_PACE : ms;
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
  const free = allTiles().filter((tile) => !isWater(tile) && keepClear.every((other) => distance(other, tile) > 1));
  const count = level.river ? RUN.river.rocks : ROCK_COUNT;
  const openTiles = GRID_SIZE * GRID_SIZE - count - water.length;

  rocks = []; // so that the last level's rocks do not get in the way
  while (true) {
    const picked = shuffled(free).slice(0, count);
    if (walkableTiles(starts[0], Infinity, picked).length === openTiles) return picked;
  }
}

// Tiles the fighter can be on after moving, starting with its current one.
function reachableTiles(fighterId) {
  const others = Object.keys(fighters).filter((id) => id !== fighterId && isAlive(id));
  const blocked = others.map((id) => position[id]);
  const range = fighterId === "player" && isSlipping ? hero.slipAway : fighters[fighterId].moveRange;
  return walkableTiles(position[fighterId], range, blocked, canCrossWater(fighterId));
}

// ---- Attacks ----

function damageOf(fighter, attack) {
  return Math.round(fighter.attack * attack.multiplier);
}

// The damage it would do now, which is more while the hero has an ambush ready.
function currentDamage(fighter, attack) {
  const bonus = isAmbushReady(attack) ? attack.ambush : 0;
  return damageOf(fighter, { ...attack, multiplier: attack.multiplier * (1 + bonus) });
}

function isAmbushReady(attack) {
  return Boolean(attack.ambush) && !wasHurt;
}

function isInReach(attack, from, to) {
  return distance(from, to) <= attack.range && (attack.isLeap || hasClearShot(from, to));
}

// Ids of the fighter's attacks that are not on cooldown.
function readyAttacks(fighterId) {
  const ids = Object.keys(fighters[fighterId].attacks);
  return fighterId === "player" ? ids.filter((id) => !cooldowns[id]) : ids;
}

// Ids of the fighter's ready attacks that can hit tile `to` from tile `from`.
function attacksReaching(fighterId, from, to) {
  const { attacks } = fighters[fighterId];
  return readyAttacks(fighterId).filter((id) => isInReach(attacks[id], from, to));
}

// Ids of the attacks the player can use on an enemy from its current tile.
function playerAttacksOn(enemyId) {
  if (!isAlive(enemyId) || isSlipping) return [];
  return attacksReaching("player", position.player, position[enemyId]).filter(
    (id) => !hero.attacks[id].isLeap || landingTile(enemyId) !== undefined
  );
}

// Everyone an attack of the player's would hit when aimed at an enemy.
function victimsOf(attack, enemyId) {
  if (attack.hitsAll) {
    return enemyIds().filter((id) => isAlive(id) && isInReach(attack, position.player, position[id]));
  }
  return attack.chain ? chainFrom(enemyId, attack.chain) : [enemyId];
}

// The enemy, and those a lightning strike jumps on to: each time the closest one
// not hit yet. Rocks are in its way too.
function chainFrom(enemyId, { jumps, range }) {
  const hitIds = [enemyId];
  while (hitIds.length <= jumps) {
    const from = position[hitIds[hitIds.length - 1]];
    const next = enemyIds()
      .filter((id) => isAlive(id) && !hitIds.includes(id) && isInReach({ range }, from, position[id]))
      .sort((a, b) => distance(from, position[a]) - distance(from, position[b]))[0];
    if (!next) break;
    hitIds.push(next);
  }
  return hitIds;
}

// The tile next to the enemy that the player lands on when leaping at it.
function landingTile(enemyId) {
  const isFree = (tile) => !isRock(tile) && !isWater(tile) && [undefined, "player"].includes(livingFighterAt(tile));
  return neighbours(position[enemyId])
    .filter(isFree)
    .sort((a, b) => distance(a, position.player) - distance(b, position.player))[0];
}

// Tiles the enemy could attack on its next turn, wherever the others go.
function threatenedTiles(enemyId) {
  const stops = walkableTiles(position[enemyId], fighters[enemyId].moveRange, [], canCrossWater(enemyId));
  return allTiles().filter((tile) => stops.some((stop) => attacksReaching(enemyId, stop, tile).length > 0));
}

function performAttack(attackerId, attackId, victimIds, onDone) {
  const attack = fighters[attackerId].attacks[attackId];
  const from = position[attackerId];
  const duration = paced(120 + 40 * Math.max(...victimIds.map((id) => distance(from, position[id]))));

  isAnimating = true;
  render();
  victimIds.forEach((id, i) => {
    const start = attack.chain && i > 0 ? position[victimIds[i - 1]] : from;
    showProjectile(start, position[id], attack, duration);
  });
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
  const victim = fighters[victimId];
  if (Math.random() >= attack.hitChance) {
    log(`${attacker.name} uses ${attack.name} on ${victim.name} and misses!`);
    showFloatingText(position[victimId], "Miss");
    playEffect("miss");
    return false;
  }

  const damage = currentDamage(attacker, attack);
  if (isAmbushReady(attack)) log(`${attacker.name} strikes from ambush!`);
  log(`${attacker.name} uses ${attack.name} on ${victim.name} for ${damage} damage.`);
  const isAdjacent = distance(position[attackerId], position[victimId]) === 1;
  damageFighter(victimId, damage, `${attacker.name}'s ${attack.name}`);
  if (!isAlive(victimId) && isAdjacent) healFighter(attackerId, attacker.healOnKill ?? 0);
  return true;
}

// `cause` is what the run summary says if this defeats the hero.
function damageFighter(fighterId, damage, cause) {
  playEffect(fighterId === "player" ? "hurt" : "hit");
  const lost = Math.min(damage, health[fighterId]);
  runStats[fighterId === "player" ? "damageTaken" : "damageDealt"] += lost;
  if (fighterId === "player") wasHurt = true;
  health[fighterId] = Math.max(0, health[fighterId] - damage);
  showFloatingText(position[fighterId], `-${damage}`);
  if (isAlive(fighterId)) return;
  log(`${fighters[fighterId].name} is defeated!`);
  if (fighterId === "player") {
    runStats.defeatedBy = cause;
  } else {
    runStats.kills++;
  }
  if (fighters[fighterId].fire) {
    fire = null;
    scorched = [];
  }
}

function healFighter(fighterId, amount) {
  const { name, maxHealth } = fighters[fighterId];
  const healed = Math.min(amount, maxHealth - health[fighterId]);
  if (healed === 0) return;
  playEffect("heal");
  health[fighterId] += healed;
  log(`${name} heals ${healed}.`);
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
    log(`${fighters[id].name} is knocked back.`);
  }

  animateMoves(moves, STEP_MS, () => {
    for (const id of slammedIds) {
      log(`${fighters[id].name} slams into something for ${slamDamage} damage.`);
      damageFighter(id, slamDamage);
      if (!isAlive(id)) healFighter(attackerId, fighters[attackerId].healOnKill ?? 0);
    }
    for (const id of sweptIds) {
      log(`${fighters[id].name} is swept away by the river.`);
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
  if (path.length > 1) {
    const steps = path.length - 1;
    log(`${fighters[fighterId].name} moves ${steps} ${steps === 1 ? "tile" : "tiles"}.`);
  }
  animateMoves([{ id: fighterId, path }], STEP_MS, onArrival);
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

  const pace = paced(stepMs);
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
  moveFighter("player", destination, () => {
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
  const { kills } = runStats;
  const onDone = () => (runStats.kills > kills ? slipAway() : endTurn());

  if (attack.isLeap) {
    const victimId = targetId;
    const path = [position.player, landingTile(victimId)];
    if (sameTile(path[0], path[1])) path.pop(); // already next to it
    animateMoves([{ id: "player", path }], LEAP_MS, () => performAttack("player", attackId, [victimId], onDone));
    return;
  }

  performAttack("player", attackId, victimsOf(attack, targetId), onDone);
}

// After defeating an enemy, the hero can move once more if it has Slip Away.
function slipAway() {
  isSlipping = hero.slipAway > 0;
  if (!isSlipping || reachableTiles("player").length === 1) {
    endTurn();
    return;
  }
  hasMoved = false;
  updateTarget();
  render();
}

function selectTarget(enemyId) {
  if (!canPlayerAct() || !isAlive(enemyId)) return;
  targetId = enemyId;
  render();
}

// Keeps the chosen target while it can be attacked. Otherwise switches to the
// closest enemy that can be, or failing that, the closest one alive.
function updateTarget() {
  if (targetId !== null && playerAttacksOn(targetId).length > 0) return;
  const byDistance = enemyIds()
    .filter(isAlive)
    .sort((a, b) => distance(position.player, position[a]) - distance(position.player, position[b]));
  const attackable = byDistance.find((id) => playerAttacksOn(id).length > 0);
  if (attackable) {
    targetId = attackable;
  } else if (targetId === null || !isAlive(targetId)) {
    targetId = byDistance[0];
  }
}

// ---- Enemies ----

function startEnemyTurn() {
  if (!fighters[turn].fire) {
    enemyAct(endTurn);
    return;
  }
  burnTiles(() =>
    enemyAct(() => {
      markTilesToBurn();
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
      later(() => performHeal(turn, patientId, onDone), paced(TURN_DELAY_MS));
    } else if (attackIds.length > 0) {
      const attackId = attackIds[Math.floor(Math.random() * attackIds.length)];
      later(() => performAttack(turn, attackId, ["player"], onDone), paced(TURN_DELAY_MS));
    } else {
      onDone();
    }
  });
}

function chooseEnemyTile(enemyId) {
  const tiles = reachableTiles(enemyId);
  const healTiles = tiles.filter((tile) => findPatient(enemyId, tile));
  const attackTiles = tiles.filter((tile) => attacksReaching(enemyId, tile, position.player).length > 0);
  const usefulTiles = healTiles.length > 0 ? healTiles : attackTiles;
  if (usefulTiles.length > 0) {
    if (!fighters[enemyId].keepsDistance) return usefulTiles[0];
    const farthest = Math.max(...usefulTiles.map((tile) => distance(tile, position.player)));
    return usefulTiles.find((tile) => distance(tile, position.player) === farthest);
  }

  // Out of reach: get as close as possible to the player, by the way it can go.
  const walks = walkableTiles(position.player, Infinity, [], canCrossWater(enemyId));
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
  const { name, heal } = fighters[healerId];
  const duration = paced(120 + 40 * distance(position[healerId], position[patientId]));
  isAnimating = true;
  render();
  showProjectile(position[healerId], position[patientId], heal, duration);
  later(() => {
    isAnimating = false;
    log(`${name} uses ${heal.name} on ${fighters[patientId].name}.`);
    healFighter(patientId, heal.amount);
    onDone();
  }, duration);
}

// Marks the ground around the hero, and some tiles at the edge of the scorched
// ground so that it spreads. Water does not burn, which makes a river a firebreak.
function markTilesToBurn() {
  const { name, fire: blast } = fighters[turn];
  const open = allTiles().filter((tile) => !isRock(tile) && !isWater(tile));
  const around = open.filter((tile) => distance(tile, position.player) <= blast.radius);
  const edge = open.filter(
    (tile) =>
      !includesTile(around, tile) &&
      !includesTile(scorched, tile) &&
      scorched.some((other) => distance(other, tile) === 1)
  );
  const spread = blast.spread + blast.spreadGrowth * (round - 1);
  fire = { ownerId: turn, tiles: [...around, ...shuffled(edge).slice(0, spread)] };
  log(`${name} breathes in. The 🔥 tiles will burn on its next turn!`);
}

// Burns the marked tiles, which stay scorched, and hurts the hero if it is on
// either. Then calls `onDone`, unless that defeated the hero.
function burnTiles(onDone) {
  const { name, fire: blast } = fighters[turn];
  const marked = fire?.tiles ?? [];
  const isBlasted = includesTile(marked, position.player);
  const isOnScorched = !isBlasted && includesTile(scorched, position.player);
  if (marked.length === 0 && !isOnScorched) {
    onDone();
    return;
  }

  isAnimating = true;
  playEffect("fire");
  for (const tile of marked.length > 0 ? marked : [position.player]) showFlame(tile);
  later(() => {
    isAnimating = false;
    fire = null;
    scorched.push(...marked.filter((tile) => !includesTile(scorched, tile)));
    if (isBlasted) {
      log(`${name}'s ${blast.name} burns ${hero.name} for ${blast.damage} damage.`);
      damageFighter("player", blast.damage, `${name}'s ${blast.name}`);
    } else if (isOnScorched) {
      log(`The scorched ground burns ${hero.name} for ${blast.scorchDamage} damage.`);
      damageFighter("player", blast.scorchDamage, "Scorched ground");
    } else {
      log(`${name}'s ${blast.name} misses ${hero.name}, but the ground stays scorched.`);
    }
    if (!checkLevelOver()) onDone();
  }, paced(FIRE_MS));
}

// ---- Effects ----

function playEffect(name) {
  if (settings.sound) playSound(name);
}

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
    return { transform: `translate(-50%, -50%) translate(${x - start.x}px, ${y - start.y}px)` };
  });
  const duration = (path.length - 1) * stepMs;
  // The caller removes the walker on arrival; endDelay keeps it visible until then.
  const el = showEffect("walker", start, keyframes, { duration, endDelay: 1000, fill: "forwards" });
  el.textContent = fighters[fighterId].sprite;
  el.classList.toggle("boss", Boolean(fighters[fighterId].isBoss));
  return el;
}

function showProjectile(from, to, attack, duration) {
  if (prefersReducedMotion()) return;
  const start = tileCentre(from);
  const end = tileCentre(to);
  const el = showEffect(
    "projectile",
    start,
    [
      { transform: "translate(-50%, -50%)" },
      { transform: `translate(-50%, -50%) translate(${end.x - start.x}px, ${end.y - start.y}px)` },
    ],
    { duration, easing: "ease-in", fill: "forwards" }
  );
  el.style.width = el.style.height = `${attack.size}px`;
  el.style.color = attack.color;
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

// ---- Battle log ----

// Starts a new block in the battle log; messages go into it until the next one.
function addLogBlock(title, note, color) {
  const block = createElement("li", "turn");
  block.style.setProperty("--turn-color", color);
  turnLogEl = createElement("ul", "");
  block.append(createElement("h3", "", `${title} `, createElement("small", "", note)), turnLogEl);
  logEl.append(block);
  logEl.scrollTop = logEl.scrollHeight;
}

function logLevelStart() {
  const { name, hint: advice } = level;
  logEl.replaceChildren();
  let note = `${isTutorial ? "Tutorial" : "Level"} ${levelIndex + 1}`;
  if (outcome === "drafting") note = `${startIndex} upgrades`;
  addLogBlock(name, note, "#f2c14e");
  log(advice);
}

function logTurnStart(fighterId) {
  const { sprite, name, color } = fighters[fighterId];
  addLogBlock(`${sprite} ${name}'s turn`, `Round ${round}`, color);
}

function log(message) {
  turnLogEl.append(createElement("li", "", message));
  logEl.scrollTop = logEl.scrollHeight;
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

// The damage, accuracy and range of one of the fighter's attacks.
function createAttackStats(fighter, attack) {
  return createElement(
    "span",
    "stats",
    createStat("attack", currentDamage(fighter, attack)),
    createStat("accuracy", `${Math.round(attack.hitChance * 100)}%`),
    createStat("attackRange", attack.range)
  );
}

function buildCards() {
  playerCardEl.replaceChildren(createPlayerCard());

  // Enemies of the same type share a card, with a health bar each.
  const byType = {};
  for (const id of enemyIds()) (byType[fighters[id].type] ??= []).push(id);
  enemyCardsEl.replaceChildren(...Object.values(byType).map((ids) => createEnemyCard(ids)));
}

function createCard(title, fighter, ids) {
  const stats = createElement(
    "span",
    "stats",
    createStat("attack", fighter.attack),
    createStat("moveRange", fighter.moveRange)
  );
  const header = createElement("header", "", createElement("h2", "", `${fighter.sprite} ${title}`), stats);
  const rows = ids.map((id, index) => createHealthRow(id, ids.length > 1 ? `${index + 1}` : ""));
  return createElement("section", "fighter", header, ...rows);
}

function createPlayerCard() {
  const card = createCard(hero.name, hero, ["player"]);
  if (ownedUpgrades.length > 0) {
    card.append(createElement("p", "detail", "Upgrades", createElement("span", "stats", ...upgradeIcons(ownedUpgrades))));
  }
  return card;
}

function createEnemyCard(ids) {
  const fighter = fighters[ids[0]];
  const { name } = ENEMY_TYPES[fighter.type];
  const card = createCard(ids.length > 1 ? `${name} ×${ids.length}` : name, fighter, ids);
  card.append(...createAbilityRows(fighter));
  card.addEventListener("mouseenter", renderPreviews);
  card.addEventListener("mouseleave", renderPreviews);
  return card;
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
    const stats = createElement("span", "stats", createStat("fire", fighter.fire.damage), createStat("scorched", fighter.fire.scorchDamage));
    rows.push(createElement("p", "detail", fighter.fire.name, stats));
  }
  return rows;
}

function createHealthRow(id, label) {
  const bar = createElement("div", "bar", createElement("div", "fill"));
  const row = createElement("div", "unit", createElement("span", "label", label), bar, createElement("span", "health"));
  row.id = `unit-${id}`;
  row.addEventListener("mouseenter", renderPreviews);
  row.addEventListener("mouseleave", renderPreviews);
  return row;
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
  renderCards();
  renderTargetCard();
  renderBoard();
  renderPreviews();
  renderControls();
  renderUpgrades();
  renderSummary();
  renderTutorial();
}

function renderCards() {
  for (const [id, fighter] of Object.entries(fighters)) {
    const row = document.getElementById(`unit-${id}`);
    const percent = (health[id] / fighter.maxHealth) * 100;
    const fill = row.querySelector(".fill");
    row.querySelector(".health").replaceChildren(createStat("health", `${health[id]}/${fighter.maxHealth}`));
    fill.style.width = `${percent}%`;
    fill.classList.toggle("low", percent <= 30);
    row.classList.toggle("active", turn === id);
    row.classList.toggle("target", turn === "player" && targetId === id);
    row.classList.toggle("defeated", !isAlive(id));
  }
}

// On small screens the enemy cards are far down the page, so there the current
// target is also described right below the board.
function renderTargetCard() {
  targetCardEl.hidden = turn === "over";
  if (targetId === null) return; // there are no enemies while drafting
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
  const { chain } = hero.attacks.quick;
  const canChain = chain && canPlayerAct() && playerAttacksOn(targetId).includes("quick");
  const chainedIds = canChain ? chainFrom(targetId, chain).slice(1) : [];

  [...boardEl.children].forEach((tileEl, index) => {
    const tile = tileAt(index);
    // Defeated enemies leave the board; the hero stays, greyed out.
    const occupant = livingFighterAt(tile) ?? (sameTile(position.player, tile) ? "player" : undefined);
    const isEnemy = occupant !== undefined && occupant !== "player";
    const isReachable = includesTile(reachable, tile);
    const isBurning = fire !== null && includesTile(fire.tiles, tile);

    const isScorched = includesTile(scorched, tile);

    let label = `Row ${tile.row + 1}, column ${tile.col + 1}`;
    if (occupant) label += `, ${fighters[occupant].name}`;
    if (isEnemy) label += occupant === targetId ? ", current target" : ", select as target";
    if (chainedIds.includes(occupant)) label += ", Quick Strike would jump to it";
    if (isRock(tile)) label += ", rock";
    if (isWater(tile)) label += ", water";
    if (isBridge(tile)) label += ", bridge";
    if (isBurning) label += ", about to burn";
    if (isScorched) label += ", scorched";
    if (isReachable) label += ", move here";

    let text = isScorched ? STATS.scorched.icon : "";
    if (isBurning) text = STATS.fire.icon;
    if (occupant && !movingIds.includes(occupant)) text = fighters[occupant].sprite;

    tileEl.textContent = text;
    tileEl.setAttribute("aria-label", label);
    tileEl.disabled = !(isReachable || (isEnemy && canPlayerAct()));
    // The health bar at the bottom of the tile.
    const hasBar = occupant !== undefined && isAlive(occupant) && !movingIds.includes(occupant);
    const share = hasBar ? health[occupant] / fighters[occupant].maxHealth : 0;
    tileEl.style.setProperty("--health", share);
    tileEl.classList.toggle("has-health", hasBar);
    tileEl.classList.toggle("low-health", hasBar && share <= 0.3);
    tileEl.classList.toggle("rock", isRock(tile));
    tileEl.classList.toggle("water", isWater(tile));
    tileEl.classList.toggle("bridge", isBridge(tile));
    tileEl.classList.toggle("burning", isBurning);
    tileEl.classList.toggle("scorched", isScorched);
    tileEl.classList.toggle("reachable", isReachable);
    tileEl.classList.toggle("boss", isEnemy && Boolean(fighters[occupant].isBoss));
    tileEl.classList.toggle("active", occupant !== undefined && occupant === turn);
    tileEl.classList.toggle("target", isEnemy && turn === "player" && occupant === targetId);
    tileEl.classList.toggle("chained", chainedIds.includes(occupant));
    tileEl.classList.toggle("defeated", occupant !== undefined && !isAlive(occupant));
  });
}

// Previews the tile the player is pointing at or has tapped:
// - a tile to move to: in red, what could be attacked from there (a stronger
//   red where every attack reaches)
// - an enemy, on the board or its card: in orange, where it could attack next turn
function renderPreviews() {
  const tileEls = [...boardEl.children];
  const { enemyId, moveTile } = canPlayerAct() ? pointedAt() : {};
  const threatened = enemyId ? threatenedTiles(enemyId) : [];
  const askedFor = { threat: "ogre1", archer: "archer1" }[hint];
  // Its card does not count, as that can end up under a resting pointer.
  const isOnTile = enemyId && (isTouch || tileElement(position[enemyId]).matches(":hover, :focus-visible"));
  if (isTutorial && isOnTile && enemyId === askedFor && !isLooking) {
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
    const count = isAttackable && !isSlipping ? attacksReaching("player", from, tile).length : 0;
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
    const occupant = livingFighterAt(tappedTile);
    return occupant ? { enemyId: occupant } : { moveTile: tappedTile };
  }
  for (const state of [":hover", ":focus-visible"]) {
    const enemyId = enemyIds().find((id) => isAlive(id) && isPointedAt(id, state));
    if (enemyId) return { enemyId };
    const moveEl = boardEl.querySelector(`.reachable${state}`);
    if (moveEl) return { moveTile: tileAt([...boardEl.children].indexOf(moveEl)) };
  }
  return {};
}

function isPointedAt(enemyId, state) {
  const row = document.getElementById(`unit-${enemyId}`);
  const card = row.parentElement;
  const isOnlyRow = card.querySelectorAll(".unit").length === 1;
  return tileElement(position[enemyId]).matches(state) || (isOnlyRow ? card : row).matches(state);
}

function renderControls() {
  const attacks = canPlayerAct() ? playerAttacksOn(targetId) : [];
  const isOver = turn === "over";

  if (isTutorial) {
    progressEl.textContent = `Tutorial ${levelIndex + 1}/${TUTORIAL_LEVELS.length}`;
  } else {
    const place = outcome === "drafting" ? `Chapter ${chapterOf(startIndex)}` : `Level ${levelIndex + 1}`;
    progressEl.textContent = `${place} · Best ${records.bestLevel} · 🐲 ${records.dragonsDefeated}`;
  }
  statusEl.textContent = statusText();
  for (const button of attacksEl.children) {
    const id = button.dataset.attack;
    button.disabled = !attacks.includes(id);
    let note = isAmbushReady(hero.attacks[id]) ? `${UPGRADES.ambush.icon} Ambush ready` : "";
    if (canPlayerAct() && button.disabled) note = attackProblem(id);
    button.querySelector(".problem").textContent = note;
    button.querySelector(".stats").replaceWith(createAttackStats(hero, hero.attacks[id]));
  }
  attacksEl.hidden = isOver;
  endTurnEl.disabled = !canPlayerAct();
  endTurnEl.hidden = isOver;
  restartEl.hidden = outcome !== "lost" && outcome !== "won";
  leaveEl.hidden = restartEl.hidden;
  document.getElementById("quit-note").hidden = isTutorial || !restartEl.hidden;
  // Finishing the tutorial leads back to the start page.
  const isTutorialWon = isTutorial && outcome === "won";
  if (isTutorialWon) restartEl.hidden = true;
  leaveEl.classList.toggle("quiet", !isTutorialWon);
  const from = restartIndex();
  restartEl.textContent = from === 0 ? "Try again" : `Retry chapter ${chapterOf(from)}`;
  document.getElementById("restart-note").textContent =
    from === 0 ? "Back to level 1, without your upgrades" : `Back to level ${from + 1}, with new upgrades to choose`;
}

function statusText() {
  if (isTutorial && outcome === "lost") return "Defeated, but it was only practice!";
  if (isTutorial && outcome === "won") return "🎓 Tutorial complete!";
  if (outcome === "drafting") return `Choose a build to start level ${startIndex + 1}`;
  if (outcome === "lost") return `Defeated on level ${levelIndex + 1}`;
  if (outcome === "cleared" && isChapterEnd(levelIndex)) return "🐲 Dragon defeated! Choose an upgrade";
  if (outcome === "cleared") return `Level ${levelIndex + 1} cleared! Choose an upgrade`;
  if (turn !== "player") return `${fighters[turn].name}'s turn...`;
  if (tappedTile && !livingFighterAt(tappedTile)) return "Tap again to move here";
  if (isSlipping) return "👣 Slip away, or end your turn";
  const target = `Target: ${fighters[targetId].name}`;
  return hasMoved ? `${target}. Attack or end your turn` : `${target}. Move or attack`;
}

function attackProblem(attackId) {
  const attack = hero.attacks[attackId];
  const wait = cooldowns[attackId];
  if (isSlipping) return "";
  if (wait) return `Ready in ${wait} ${wait === 1 ? "turn" : "turns"}`;
  if (distance(position.player, position[targetId]) > attack.range) return "Too far";
  return attack.isLeap ? "No room to land" : "Rock in the way";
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

// The run so far, for a definition list.
function createSummaryRows() {
  const { turns, kills, damageDealt, damageTaken, defeatedBy } = runStats;
  const upgrades = upgradeIcons(ownedUpgrades).map((el) => el.textContent);
  const levelsDone = (outcome === "cleared" ? levelIndex + 1 : levelIndex) - startIndex;
  const rows = {
    "Started from": startIndex > 0 ? `Chapter ${chapterOf(startIndex)}` : null,
    "Level reached": `${levelIndex + 1} (${level.name})`,
    "Defeated by": defeatedBy,
    "Dragons defeated": Math.floor(levelsDone / RUN.chapterLength),
    Turns: turns,
    "Enemies defeated": kills,
    Damage: `${damageDealt} dealt, ${damageTaken} taken`,
    Upgrades: upgrades.join(" ") || "None",
  };
  return Object.entries(rows)
    .filter(([, value]) => value !== null)
    .flatMap(([label, value]) => [createElement("dt", "", label), createElement("dd", "", `${value}`)]);
}

function renderUpgrades() {
  const isDrafting = outcome === "drafting";
  const buttons = isDrafting ? buildChoices.map(createBuildButton) : upgradeChoices.map(createUpgradeButton);
  upgradesEl.replaceChildren(...buttons);
  upgradesEl.classList.toggle("builds", isDrafting);
  upgradesEl.hidden = outcome !== "cleared" && !isDrafting;
  boardEl.parentElement.hidden = isDrafting; // it is empty, and leaves too little room on phones
}

function createUpgradeButton(id) {
  const { icon, levels: texts } = UPGRADES[id];
  const next = upgradeLevel(id) + 1;
  const name = UPGRADES[id].name + (texts && next > 1 ? ` ${next}` : "");
  const text = upgradeText(id, next);
  const iconEl = createElement("span", "icon", icon);
  const button = createElement("button", "", iconEl, createElement("span", "", name), createElement("small", "", text));
  button.addEventListener("click", () => chooseUpgrade(id));
  return button;
}

function createBuildButton({ id, upgrades }, index) {
  const { icon, name, text } = BUILDS[id];
  const names = [...new Set(upgrades)].map((upgradeId) => {
    const count = upgradeLevel(upgradeId, upgrades);
    const { icon: upgradeIcon, name: upgradeName } = UPGRADES[upgradeId];
    return createElement("span", "stat", `${upgradeIcon} ${upgradeName}${count > 1 ? ` ×${count}` : ""}`);
  });
  const button = createElement(
    "button",
    "",
    createElement("span", "", `${icon} ${name}`),
    createElement("small", "", text),
    createElement("small", "others", ...names)
  );
  button.addEventListener("click", () => chooseBuild(index));
  return button;
}

// ---- Setup ----

function onTileClick(tile) {
  const occupant = livingFighterAt(tile);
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
  boardEl.append(tileEl);
}

for (const { icon, name, meaning } of Object.values(STATS)) {
  statKeyEl.append(createElement("dt", "", `${icon} ${name}`), createElement("dd", "", meaning));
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

document.getElementById("start").addEventListener("click", () => startRun(Number(chapterEl.value)));
chapterEl.addEventListener("change", describeStart);

// The settings are on both the start page and the menu.
const settingEls = document.querySelectorAll("[data-setting]");
for (const checkbox of settingEls) {
  const { setting } = checkbox.dataset;
  checkbox.checked = settings[setting];
  checkbox.addEventListener("change", () => {
    changeSettings({ [setting]: checkbox.checked });
    for (const other of settingEls) other.checked = settings[other.dataset.setting];
    if (setting === "sound") playEffect("heal");
  });
}

document.getElementById("start-tutorial").addEventListener("click", startTutorial);
document.getElementById("leave-tutorial").addEventListener("click", showHome);

showHome();
