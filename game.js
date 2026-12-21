// The rules, the enemies' behaviour and the page. Fighters, levels and upgrades
// are defined in config.js.

const GRID_SIZE = 10;
const TURN_DELAY_MS = 250; // pause before an enemy acts
const STEP_MS = 90; // time to walk one tile
const LEAP_MS = 250;
const FIRE_MS = 500;
const PROGRESS_KEY = "turn-game-progress"; // where the browser saves the player's records

const boardEl = document.getElementById("board");
const effectsEl = document.getElementById("effects");
const statusEl = document.getElementById("status");
const attacksEl = document.getElementById("attacks");
const endTurnEl = document.getElementById("end-turn");
const upgradesEl = document.getElementById("upgrades");
const restartEl = document.getElementById("restart");
const progressEl = document.getElementById("progress");
const enemyCardsEl = document.getElementById("enemy-cards");
const playerCardEl = document.getElementById("player-card");
const logEl = document.getElementById("log");
const statKeyEl = document.getElementById("stat-key-list");

// The run
let records = loadRecords(); // { bestLevel, runsWon }
let hero; // the player's fighter, including upgrades
let ownedUpgrades; // ids, in the order they were picked
let levelIndex;

// The current level. Fighters are referred to by id: "player", "goblin1"...
let fighters; // stats by id, in turn order
let health;
let position;
let rocks; // tiles with a rock on them
let fire; // tiles about to burn: { ownerId, tiles }, or null
let cooldowns; // turns until each of the player's attacks is ready again
let round; // goes up each time the player's turn comes round
let turn; // id of the fighter whose turn it is, or "over"
let outcome; // once over: "cleared" (the level), "won" (the run) or "lost"
let upgradeChoices; // ids on offer after clearing a level
let targetId; // the enemy the player's attacks are aimed at
let hasMoved; // whether the current fighter has used its move this turn
let isAnimating; // true while a move or attack animation is playing
let movingIds; // the fighters being animated, which are hidden from their tiles
let turnLogEl; // the current turn's list of messages in the battle log

// Touch screens cannot hover, so there the first tap on a tile previews it.
let isTouch = false; // whether the last input was a touch
let tappedTile; // the tile being previewed, or null

// ---- Runs and levels ----

function startRun() {
  hero = structuredClone(HERO);
  ownedUpgrades = [];
  startLevel(0);
}

function startLevel(index) {
  const { enemies } = LEVELS[index];
  const heroHealth = index === 0 ? hero.maxHealth : health.player;
  levelIndex = index;
  fighters = { player: hero };
  health = { player: heroHealth };
  position = { player: hero.start };

  const counts = {};
  for (const enemy of enemies) {
    const { type } = enemy;
    counts[type] = (counts[type] ?? 0) + 1;
    const id = `${type}${counts[type]}`;
    const isNumbered = enemies.filter((other) => other.type === type).length > 1;
    const stats = { ...ENEMY_TYPES[type], ...enemy };
    if (isNumbered) stats.name += ` ${counts[type]}`;
    fighters[id] = stats;
    health[id] = stats.maxHealth;
    position[id] = enemy.start;
  }

  rocks = generateRocks();
  fire = null;
  cooldowns = {};
  round = 0;
  outcome = null;
  upgradeChoices = [];
  targetId = null;
  isAnimating = false;
  movingIds = [];
  saveRecords({ bestLevel: Math.max(records.bestLevel, index + 1) });

  buildCards();
  buildAttackButtons();
  logLevelStart();
  startTurn("player");
}

// Ends the level if one side is defeated. Returns whether it did.
function checkLevelOver() {
  if (isAlive("player") && enemyIds().some(isAlive)) return false;

  turn = "over";
  fire = null;
  if (!isAlive("player")) {
    outcome = "lost";
  } else if (levelIndex === LEVELS.length - 1) {
    outcome = "won";
    saveRecords({ runsWon: records.runsWon + 1 });
  } else {
    outcome = "cleared";
    healFighter("player", HEAL_BETWEEN_LEVELS);
    upgradeChoices = pickUpgradeChoices();
  }
  render();
  return true;
}

function pickUpgradeChoices() {
  const available = shuffled(Object.keys(UPGRADES)).filter((id) => UPGRADES[id].isAvailable?.(hero) ?? true);
  const special = available.find((id) => UPGRADES[id].special);
  const choices = special ? [special, ...available.filter((id) => id !== special)] : available;
  return shuffled(choices.slice(0, UPGRADE_CHOICES));
}

function chooseUpgrade(id) {
  if (outcome !== "cleared" || !upgradeChoices.includes(id)) return;
  UPGRADES[id].apply(hero);
  ownedUpgrades.push(id);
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

function loadRecords() {
  try {
    const { bestLevel, runsWon } = JSON.parse(localStorage.getItem(PROGRESS_KEY));
    if (Number.isInteger(bestLevel) && Number.isInteger(runsWon)) return { bestLevel, runsWon };
  } catch {
    // Nothing saved yet, or the browser blocks storage.
  }
  return { bestLevel: 1, runsWon: 0 };
}

function saveRecords(changes) {
  records = { ...records, ...changes };
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(records));
  } catch {
    // The records still count until the page is closed.
  }
}

// ---- Turns ----

function startTurn(fighterId) {
  turn = fighterId;
  hasMoved = false;
  tappedTile = null;
  if (turn === "player") {
    round++;
    for (const id of Object.keys(cooldowns)) cooldowns[id] = Math.max(0, cooldowns[id] - 1);
    updateTarget();
  }
  logTurnStart(turn);
  render();
  if (turn !== "player") setTimeout(startEnemyTurn, TURN_DELAY_MS);
}

function endTurn() {
  if (turnLogEl.children.length === 0) log(`${fighters[turn].name} waits.`);

  const order = Object.keys(fighters);
  let next = order.indexOf(turn);
  do {
    next = (next + 1) % order.length;
  } while (!isAlive(order[next]));
  startTurn(order[next]);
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
function walkableTiles(start, maxSteps = Infinity, blocked = []) {
  const found = [{ ...start, steps: 0, previous: null }];
  for (const current of found) {
    if (current.steps === maxSteps) break;
    for (const tile of neighbours(current)) {
      if (!isRock(tile) && !includesTile(blocked, tile) && !includesTile(found, tile)) {
        found.push({ ...tile, steps: current.steps + 1, previous: current });
      }
    }
  }
  return found;
}

// Picks random tiles for the rocks, leaving space around each fighter's start
// and making sure no part of the grid is walled off.
function generateRocks() {
  const starts = Object.values(position);
  const free = allTiles().filter((tile) => starts.every((start) => distance(start, tile) > 1));
  const openTiles = GRID_SIZE * GRID_SIZE - ROCK_COUNT;

  rocks = []; // so that the last level's rocks do not get in the way
  while (true) {
    const picked = shuffled(free).slice(0, ROCK_COUNT);
    if (walkableTiles(starts[0], Infinity, picked).length === openTiles) return picked;
  }
}

// Tiles the fighter can be on after moving, starting with its current one.
function reachableTiles(fighterId) {
  const others = Object.keys(fighters).filter((id) => id !== fighterId && isAlive(id));
  const blocked = others.map((id) => position[id]);
  return walkableTiles(position[fighterId], fighters[fighterId].moveRange, blocked);
}

// ---- Attacks ----

function damageOf(fighter, attack) {
  return Math.round(fighter.attack * attack.multiplier);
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
  if (!isAlive(enemyId)) return [];
  return attacksReaching("player", position.player, position[enemyId]).filter(
    (id) => !hero.attacks[id].isLeap || landingTile(enemyId) !== undefined
  );
}

// The tile next to the enemy that the player lands on when leaping at it.
function landingTile(enemyId) {
  const isFree = (tile) => !isRock(tile) && [undefined, "player"].includes(livingFighterAt(tile));
  return neighbours(position[enemyId])
    .filter(isFree)
    .sort((a, b) => distance(a, position.player) - distance(b, position.player))[0];
}

// Tiles the enemy could attack on its next turn, wherever the others go.
function threatenedTiles(enemyId) {
  const stops = walkableTiles(position[enemyId], fighters[enemyId].moveRange);
  return allTiles().filter((tile) => stops.some((stop) => attacksReaching(enemyId, stop, tile).length > 0));
}

function performAttack(attackerId, attackId, victimIds, onDone) {
  const attack = fighters[attackerId].attacks[attackId];
  const from = position[attackerId];
  const duration = 120 + 40 * Math.max(...victimIds.map((id) => distance(from, position[id])));

  isAnimating = true;
  render();
  for (const id of victimIds) showProjectile(from, position[id], attack, duration);
  setTimeout(() => {
    isAnimating = false;
    const hitIds = victimIds.filter((id) => strike(attackerId, attack, id));
    if (checkLevelOver()) return;
    pushBack(attackerId, attack.push ?? 0, hitIds.filter(isAlive), onDone);
  }, duration);
}

// Rolls to hit and deals the damage. Returns whether it hit.
function strike(attackerId, attack, victimId) {
  const attacker = fighters[attackerId];
  const victim = fighters[victimId];
  if (Math.random() >= attack.hitChance) {
    log(`${attacker.name} uses ${attack.name} on ${victim.name} and misses!`);
    showFloatingText(position[victimId], "Miss");
    return false;
  }

  const damage = damageOf(attacker, attack);
  log(`${attacker.name} uses ${attack.name} on ${victim.name} for ${damage} damage.`);
  damageFighter(victimId, damage);
  if (!isAlive(victimId) && attacker.healOnKill > 0) healFighter(attackerId, attacker.healOnKill);
  return true;
}

function damageFighter(fighterId, damage) {
  health[fighterId] = Math.max(0, health[fighterId] - damage);
  showFloatingText(position[fighterId], `-${damage}`);
  if (isAlive(fighterId)) return;
  log(`${fighters[fighterId].name} is defeated!`);
  if (fire?.ownerId === fighterId) fire = null;
}

function healFighter(fighterId, amount) {
  const { name, maxHealth } = fighters[fighterId];
  const healed = Math.min(amount, maxHealth - health[fighterId]);
  if (healed === 0) return;
  health[fighterId] += healed;
  log(`${name} heals ${healed}.`);
  showFloatingText(position[fighterId], `+${healed}`);
}

// Pushes fighters straight away from the attacker, until something is in the way.
function pushBack(attackerId, tiles, victimIds, onDone) {
  const from = position[attackerId];
  const moves = [];
  for (const id of victimIds) {
    const rowStep = Math.sign(position[id].row - from.row);
    const colStep = Math.sign(position[id].col - from.col);
    const path = [position[id]];
    while (path.length <= tiles) {
      const last = path[path.length - 1];
      const next = { row: last.row + rowStep, col: last.col + colStep };
      if (!isOnGrid(next) || isRock(next) || livingFighterAt(next)) break;
      path.push(next);
    }
    if (path.length > 1) {
      moves.push({ id, path });
      log(`${fighters[id].name} is knocked back.`);
    }
  }
  animateMoves(moves, STEP_MS, onDone);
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

  isAnimating = true;
  movingIds = actual.map(({ id }) => id);
  render();
  const walkers = actual.map(({ id, path }) => showWalk(id, path, stepMs));
  const longest = Math.max(...actual.map(({ path }) => path.length - 1));
  setTimeout(() => {
    for (const walker of walkers) walker.remove();
    isAnimating = false;
    movingIds = [];
    onDone();
  }, longest * stepMs);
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

  if (attack.isLeap) {
    const victimId = targetId;
    const path = [position.player, landingTile(victimId)];
    if (sameTile(path[0], path[1])) path.pop(); // already next to it
    animateMoves([{ id: "player", path }], LEAP_MS, () => performAttack("player", attackId, [victimId], endTurn));
    return;
  }

  const victimIds = attack.hitsAll
    ? enemyIds().filter((id) => isAlive(id) && isInReach(attack, position.player, position[id]))
    : [targetId];
  performAttack("player", attackId, victimIds, endTurn);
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
  if (fire?.ownerId === turn) {
    burnTiles(() => enemyAct(endTurn));
  } else if (fighters[turn].fire) {
    enemyAct(() => {
      markTilesToBurn();
      endTurn();
    });
  } else {
    enemyAct(endTurn);
  }
}

// Moves, then heals an ally or attacks if possible, then calls `onDone`.
function enemyAct(onDone) {
  moveFighter(turn, chooseEnemyTile(turn), () => {
    const patientId = findPatient(turn, position[turn]);
    const attackIds = attacksReaching(turn, position[turn], position.player);
    render();
    if (patientId) {
      setTimeout(() => performHeal(turn, patientId, onDone), TURN_DELAY_MS);
    } else if (attackIds.length > 0) {
      const attackId = attackIds[Math.floor(Math.random() * attackIds.length)];
      setTimeout(() => performAttack(turn, attackId, ["player"], onDone), TURN_DELAY_MS);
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

  // Out of reach: get as close as possible to the player, on foot.
  const walks = walkableTiles(position.player);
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
  const duration = 120 + 40 * distance(position[healerId], position[patientId]);
  isAnimating = true;
  render();
  showProjectile(position[healerId], position[patientId], heal, duration);
  setTimeout(() => {
    isAnimating = false;
    log(`${name} uses ${heal.name} on ${fighters[patientId].name}.`);
    healFighter(patientId, heal.amount);
    onDone();
  }, duration);
}

function markTilesToBurn() {
  const { name, fire: blast } = fighters[turn];
  const tiles = allTiles().filter((tile) => distance(tile, position.player) <= blast.radius && !isRock(tile));
  fire = { ownerId: turn, tiles };
  log(`${name} breathes in. The 🔥 tiles will burn on its next turn!`);
}

function burnTiles(onDone) {
  const { name, fire: blast } = fighters[turn];
  const { tiles } = fire;
  isAnimating = true;
  for (const tile of tiles) showFlame(tile);
  setTimeout(() => {
    isAnimating = false;
    fire = null;
    if (includesTile(tiles, position.player)) {
      log(`${name}'s ${blast.name} burns ${hero.name} for ${blast.damage} damage.`);
      damageFighter("player", blast.damage);
    } else {
      log(`${name}'s ${blast.name} misses ${hero.name}.`);
    }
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
  const { name, hint } = LEVELS[levelIndex];
  logEl.replaceChildren();
  addLogBlock(name, `Level ${levelIndex + 1}`, "#f2c14e");
  log(hint);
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
    createStat("attack", damageOf(fighter, attack)),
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
    const icons = ownedUpgrades.map((id) => {
      const el = createElement("span", "", UPGRADES[id].icon);
      el.title = `${UPGRADES[id].name}: ${UPGRADES[id].text}`;
      return el;
    });
    card.append(createElement("p", "detail", "Upgrades", createElement("span", "stats", ...icons)));
  }
  return card;
}

function createEnemyCard(ids) {
  const fighter = fighters[ids[0]];
  const { name } = ENEMY_TYPES[fighter.type];
  const card = createCard(ids.length > 1 ? `${name} ×${ids.length}` : name, fighter, ids);

  for (const attack of Object.values(fighter.attacks)) {
    card.append(createElement("p", "detail", attack.name, createAttackStats(fighter, attack)));
  }
  if (fighter.heal) {
    const { amount, range } = fighter.heal;
    const stats = createElement("span", "stats", createStat("healing", amount), createStat("attackRange", range));
    card.append(createElement("p", "detail", fighter.heal.name, stats));
  }
  if (fighter.fire) {
    const stats = createElement("span", "stats", createStat("attack", fighter.fire.damage), createStat("fire", "tiles"));
    card.append(createElement("p", "detail", fighter.fire.name, stats));
  }
  card.addEventListener("mouseenter", renderPreviews);
  card.addEventListener("mouseleave", renderPreviews);
  return card;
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
  renderBoard();
  renderPreviews();
  renderControls();
  renderUpgrades();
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

function renderBoard() {
  const canMove = canPlayerAct() && !hasMoved;
  const reachable = canMove ? reachableTiles("player").slice(1) : [];

  [...boardEl.children].forEach((tileEl, index) => {
    const tile = tileAt(index);
    // Defeated enemies leave the board; the hero stays, greyed out.
    const occupant = livingFighterAt(tile) ?? (sameTile(position.player, tile) ? "player" : undefined);
    const isEnemy = occupant !== undefined && occupant !== "player";
    const isReachable = includesTile(reachable, tile);
    const isBurning = fire !== null && includesTile(fire.tiles, tile);

    let label = `Row ${tile.row + 1}, column ${tile.col + 1}`;
    if (occupant) label += `, ${fighters[occupant].name}`;
    if (isEnemy) label += occupant === targetId ? ", current target" : ", select as target";
    if (isRock(tile)) label += ", rock";
    if (isBurning) label += ", about to burn";
    if (isReachable) label += ", move here";

    let text = isBurning ? "🔥" : "";
    if (occupant && !movingIds.includes(occupant)) text = fighters[occupant].sprite;

    tileEl.textContent = text;
    tileEl.setAttribute("aria-label", label);
    tileEl.disabled = !(isReachable || (isEnemy && canPlayerAct()));
    tileEl.classList.toggle("rock", isRock(tile));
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
// - an enemy, on the board or its card: in orange, where it could attack next turn
function renderPreviews() {
  const tileEls = [...boardEl.children];
  const { enemyId, moveTile } = canPlayerAct() ? pointedAt() : {};
  const threatened = enemyId ? threatenedTiles(enemyId) : [];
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

  progressEl.textContent = `Level ${levelIndex + 1}/${LEVELS.length} · Best ${records.bestLevel} · 🏆 ${records.runsWon}`;
  statusEl.textContent = statusText();
  for (const button of attacksEl.children) {
    const id = button.dataset.attack;
    button.disabled = !attacks.includes(id);
    button.querySelector(".problem").textContent = canPlayerAct() && button.disabled ? attackProblem(id) : "";
  }
  attacksEl.hidden = isOver;
  endTurnEl.disabled = !canPlayerAct();
  endTurnEl.hidden = isOver;
  restartEl.hidden = !isOver || outcome === "cleared";
  restartEl.textContent = outcome === "won" ? "Start a new run" : "Try again from level 1";
}

function statusText() {
  if (outcome === "lost") return `Defeated on level ${levelIndex + 1}`;
  if (outcome === "won") return "🏆 You beat every level!";
  if (outcome === "cleared") return `Level ${levelIndex + 1} cleared! Choose an upgrade`;
  if (turn !== "player") return `${fighters[turn].name}'s turn...`;
  if (tappedTile && !livingFighterAt(tappedTile)) return "Tap again to move here";
  const target = `Target: ${fighters[targetId].name}`;
  return hasMoved ? `${target}. Attack or end your turn` : `${target}. Move or attack`;
}

function attackProblem(attackId) {
  const attack = hero.attacks[attackId];
  const wait = cooldowns[attackId];
  if (wait) return `Ready in ${wait} ${wait === 1 ? "turn" : "turns"}`;
  if (distance(position.player, position[targetId]) > attack.range) return "Too far";
  return attack.isLeap ? "No room to land" : "Rock in the way";
}

function renderUpgrades() {
  const buttons = upgradeChoices.map((id) => {
    const { icon, name, text } = UPGRADES[id];
    const iconEl = createElement("span", "icon", icon);
    const button = createElement("button", "", iconEl, createElement("span", "", name), createElement("small", "", text));
    button.addEventListener("click", () => chooseUpgrade(id));
    return button;
  });
  upgradesEl.replaceChildren(...buttons);
  upgradesEl.hidden = outcome !== "cleared";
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
restartEl.addEventListener("click", startRun);

startRun();
