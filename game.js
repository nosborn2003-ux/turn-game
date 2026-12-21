// Tweak these values to rebalance the game. Ranges are counted in tiles,
// horizontally and vertically (a diagonal neighbour is 2 tiles away).
// An attack deals the fighter's attack stat times the attack's multiplier.
// Every fighter other than the player is an enemy; add more to the list freely.
const FIGHTERS = {
  player: {
    name: "Hero",
    sprite: "🧙",
    color: "#7fb2ff", // marks its turns in the battle log
    maxHealth: 100,
    attack: 12,
    moveRange: 3,
    start: { row: 9, col: 4 },
    attacks: {
      quick: { name: "Quick Strike", multiplier: 0.75, hitChance: 1, range: 5, color: "#7fd4ff", size: 12 },
      heavy: { name: "Heavy Blow", multiplier: 2, hitChance: 0.6, range: 1, color: "#ffd56e", size: 22 },
    },
  },
  ogre: {
    name: "Ogre",
    sprite: "👹",
    color: "#ff8a5c",
    maxHealth: 80,
    attack: 12,
    moveRange: 3,
    start: { row: 0, col: 5 },
    attacks: {
      quick: { name: "Quick Strike", multiplier: 1, hitChance: 1, range: 1, color: "#ff8a5c", size: 12 },
      heavy: { name: "Heavy Blow", multiplier: 2, hitChance: 0.6, range: 1, color: "#ff5c5c", size: 22 },
    },
  },
  archer: {
    name: "Archer",
    sprite: "🧝",
    color: "#b6f09c",
    maxHealth: 18,
    attack: 6,
    moveRange: 3,
    keepsDistance: true, // attacks from as far away as it can
    start: { row: 0, col: 8 },
    attacks: {
      arrow: { name: "Arrow", multiplier: 1, hitChance: 0.8, range: 6, color: "#b6f09c", size: 10 },
    },
  },
};

// Rocks block both movement and attacks. They are placed at random each game.
const ROCK_COUNT = 8;

// The emoji shown for each stat, and its explanation in the key.
const STATS = {
  health: { icon: "❤️", name: "Health", meaning: "At 0, the fighter is defeated" },
  attack: { icon: "⚔️", name: "Attack", meaning: "Strength; next to an attack's name, the damage it deals" },
  moveRange: { icon: "👟", name: "Move range", meaning: "Tiles a fighter can move per turn" },
  accuracy: { icon: "🎯", name: "Accuracy", meaning: "Chance that an attack hits" },
  attackRange: { icon: "🏹", name: "Attack range", meaning: "Tiles away an attack can reach" },
};

const GRID_SIZE = 10;
const ENEMY_DELAY_MS = 500;
const STEP_MS = 130; // time to walk one tile
const STREAK_KEY = "turn-game-streak"; // where the browser saves the win streak

const TURN_ORDER = Object.keys(FIGHTERS);
const ENEMIES = TURN_ORDER.filter((id) => id !== "player");

const boardEl = document.getElementById("board");
const effectsEl = document.getElementById("effects");
const statusEl = document.getElementById("status");
const attacksEl = document.getElementById("attacks");
const endTurnEl = document.getElementById("end-turn");
const restartEl = document.getElementById("restart");
const streakEl = document.getElementById("streak");
const logEl = document.getElementById("log");
const statKeyEl = document.getElementById("stat-key-list");

let rocks; // tiles with a rock on them
let health;
let position;
let round; // goes up each time the player's turn comes round
let turn; // id of the fighter whose turn it is, or "over"
let targetId; // the enemy the player's attacks are aimed at
let hasMoved; // whether the current fighter has used its move this turn
let isAnimating; // true while a move or attack animation is playing
let walkingId; // the fighter whose move is being animated, or null
let streak = loadStreak(); // wins in a row: { current, best }
let turnLogEl; // the current turn's list of messages in the battle log

// ---- Turns ----

function startGame() {
  rocks = generateRocks();
  health = {};
  position = {};
  for (const [id, fighter] of Object.entries(FIGHTERS)) {
    health[id] = fighter.maxHealth;
    position[id] = fighter.start;
  }
  targetId = null;
  isAnimating = false;
  walkingId = null;
  round = 0;
  logEl.replaceChildren();
  startTurn("player");
}

function startTurn(fighterId) {
  turn = fighterId;
  hasMoved = false;
  if (turn === "player") {
    round++;
    updateTarget();
  }
  logTurnStart(turn);
  render();
  if (turn !== "player") setTimeout(enemyMove, ENEMY_DELAY_MS);
}

function endTurn() {
  if (turnLogEl.children.length === 0) log(`${FIGHTERS[turn].name} waits.`);

  let next = TURN_ORDER.indexOf(turn);
  do {
    next = (next + 1) % TURN_ORDER.length;
  } while (!isAlive(TURN_ORDER[next]));
  startTurn(TURN_ORDER[next]);
}

function isAlive(fighterId) {
  return health[fighterId] > 0;
}

function canPlayerAct() {
  return turn === "player" && !isAnimating;
}

// ---- Win streak ----

function loadStreak() {
  try {
    const { current, best } = JSON.parse(localStorage.getItem(STREAK_KEY));
    if (Number.isInteger(current) && Number.isInteger(best)) return { current, best };
  } catch {
    // Nothing saved yet, or the browser blocks storage.
  }
  return { current: 0, best: 0 };
}

function recordResult(won) {
  const current = won ? streak.current + 1 : 0;
  streak = { current, best: Math.max(streak.best, current) };
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
  } catch {
    // The streak still counts until the page is closed.
  }
}

// ---- Grid ----

function distance(a, b) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function sameTile(a, b) {
  return a.row === b.row && a.col === b.col;
}

function tileAt(index) {
  return { row: Math.floor(index / GRID_SIZE), col: index % GRID_SIZE };
}

function tileElement({ row, col }) {
  return boardEl.children[row * GRID_SIZE + col];
}

function isRock(tile) {
  return rocks.some((rock) => sameTile(rock, tile));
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

// Ids of the fighter's attacks that can hit tile `to` from tile `from`.
function attacksReaching(fighterId, from, to) {
  if (!hasClearShot(from, to)) return [];
  const attacks = Object.entries(FIGHTERS[fighterId].attacks);
  return attacks.filter(([, attack]) => distance(from, to) <= attack.range).map(([id]) => id);
}

// Ids of the attacks the player can use on an enemy from its current tile.
function playerAttacksOn(enemyId) {
  if (!isAlive(enemyId)) return [];
  return attacksReaching("player", position.player, position[enemyId]);
}

// Every tile that can be walked to from `start`, nearest first, with the
// number of steps it takes and the tile walked from (`previous`). Rocks and the `blocked` tiles are in the way.
function walkableTiles(start, maxSteps = Infinity, blocked = []) {
  const found = [{ ...start, steps: 0, previous: null }];
  for (const current of found) {
    const { row, col, steps } = current;
    if (steps === maxSteps) break;
    const neighbours = [
      { row: row - 1, col },
      { row: row + 1, col },
      { row, col: col - 1 },
      { row, col: col + 1 },
    ];
    for (const tile of neighbours) {
      const onGrid = tile.row >= 0 && tile.row < GRID_SIZE && tile.col >= 0 && tile.col < GRID_SIZE;
      const isBlocked = isRock(tile) || blocked.some((other) => sameTile(other, tile));
      if (onGrid && !isBlocked && !found.some((other) => sameTile(other, tile))) {
        found.push({ ...tile, steps: steps + 1, previous: current });
      }
    }
  }
  return found;
}

// Picks random tiles for the rocks, leaving space around each fighter's start
// and making sure no part of the grid is walled off.
function generateRocks() {
  const starts = Object.values(FIGHTERS).map((fighter) => fighter.start);
  const free = [];
  for (let index = 0; index < GRID_SIZE * GRID_SIZE; index++) {
    const tile = tileAt(index);
    if (starts.every((start) => distance(start, tile) > 1)) free.push(tile);
  }

  rocks = []; // so that last game's rocks do not get in the way
  while (true) {
    const candidates = [...free];
    const picked = [];
    while (picked.length < ROCK_COUNT) {
      const index = Math.floor(Math.random() * candidates.length);
      picked.push(...candidates.splice(index, 1));
    }
    const openTiles = GRID_SIZE * GRID_SIZE - ROCK_COUNT;
    if (walkableTiles(starts[0], Infinity, picked).length === openTiles) return picked;
  }
}

// Tiles the fighter can be on after moving, starting with its current one.
function reachableTiles(fighterId) {
  const others = TURN_ORDER.filter((id) => id !== fighterId && isAlive(id));
  const blocked = others.map((id) => position[id]);
  return walkableTiles(position[fighterId], FIGHTERS[fighterId].moveRange, blocked);
}

// Tiles the enemy could attack on its next turn, wherever the others go.
function threatenedTiles(enemyId) {
  const stops = walkableTiles(position[enemyId], FIGHTERS[enemyId].moveRange);
  return [...boardEl.children]
    .map((_, index) => tileAt(index))
    .filter((tile) => stops.some((stop) => attacksReaching(enemyId, stop, tile).length > 0));
}

// ---- Actions ----

// Walks the fighter to a tile found by reachableTiles, then calls `onArrival`.
function moveFighter(fighterId, destination, onArrival) {
  const { row, col, steps } = destination;
  hasMoved = true;
  if (steps === 0) {
    onArrival();
    return;
  }

  const path = [];
  for (let tile = destination; tile !== null; tile = tile.previous) path.unshift(tile);
  position[fighterId] = { row, col };
  log(`${FIGHTERS[fighterId].name} moves ${steps} ${steps === 1 ? "tile" : "tiles"}.`);
  if (prefersReducedMotion()) {
    onArrival();
    return;
  }

  isAnimating = true;
  walkingId = fighterId;
  render();
  const walker = showWalk(fighterId, path);
  setTimeout(() => {
    walker.remove();
    isAnimating = false;
    walkingId = null;
    onArrival();
  }, steps * STEP_MS);
}

function performAttack(attackerId, attackId, victimId) {
  const attack = FIGHTERS[attackerId].attacks[attackId];
  const from = position[attackerId];
  const to = position[victimId];
  const duration = 200 + 60 * distance(from, to);

  isAnimating = true;
  render();
  showProjectile(from, to, attack, duration);
  setTimeout(() => {
    isAnimating = false;
    resolveAttack(attackerId, attack, victimId);
  }, duration);
}

function resolveAttack(attackerId, attack, victimId) {
  const attacker = FIGHTERS[attackerId];
  const victim = FIGHTERS[victimId];

  if (Math.random() < attack.hitChance) {
    const damage = attacker.attack * attack.multiplier;
    health[victimId] = Math.max(0, health[victimId] - damage);
    log(`${attacker.name} uses ${attack.name} on ${victim.name} for ${damage} damage.`);
    showFloatingText(position[victimId], `-${damage}`);
  } else {
    log(`${attacker.name} uses ${attack.name} on ${victim.name} and misses!`);
    showFloatingText(position[victimId], "Miss");
  }
  if (!isAlive(victimId)) log(`${victim.name} is defeated!`);

  if (isAlive("player") && ENEMIES.some(isAlive)) {
    endTurn();
  } else {
    turn = "over";
    recordResult(isAlive("player"));
    render();
  }
}

// ---- Player ----

function playerMove(tile) {
  if (!canPlayerAct() || hasMoved) return;
  const destination = reachableTiles("player").find((other) => sameTile(other, tile));
  if (!destination || destination.steps === 0) return;
  moveFighter("player", destination, () => {
    updateTarget();
    if (ENEMIES.some((id) => playerAttacksOn(id).length > 0)) {
      render();
    } else {
      endTurn(); // Nothing left to do this turn.
    }
  });
}

function playerAttack(attackId) {
  if (canPlayerAct() && playerAttacksOn(targetId).includes(attackId)) {
    performAttack("player", attackId, targetId);
  }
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
  const byDistance = ENEMIES.filter(isAlive).sort(
    (a, b) => distance(position.player, position[a]) - distance(position.player, position[b])
  );
  const attackable = byDistance.find((id) => playerAttacksOn(id).length > 0);
  if (attackable) {
    targetId = attackable;
  } else if (targetId === null || !isAlive(targetId)) {
    targetId = byDistance[0];
  }
}

// ---- Enemies ----

function enemyMove() {
  moveFighter(turn, chooseEnemyTile(turn), () => {
    render();
    if (attacksReaching(turn, position[turn], position.player).length > 0) {
      setTimeout(enemyAttack, ENEMY_DELAY_MS);
    } else {
      endTurn();
    }
  });
}

function chooseEnemyTile(enemyId) {
  const tiles = reachableTiles(enemyId);
  const attackTiles = tiles.filter((tile) => attacksReaching(enemyId, tile, position.player).length > 0);
  if (attackTiles.length > 0) {
    if (!FIGHTERS[enemyId].keepsDistance) return attackTiles[0];
    const farthest = Math.max(...attackTiles.map((tile) => distance(tile, position.player)));
    return attackTiles.find((tile) => distance(tile, position.player) === farthest);
  }

  // Out of reach: get as close as possible to the player, on foot.
  const walks = walkableTiles(position.player);
  const stepsLeft = (tile) => walks.find((other) => sameTile(other, tile)).steps;
  const shortest = Math.min(...tiles.map(stepsLeft));
  return tiles.find((tile) => stepsLeft(tile) === shortest);
}

function enemyAttack() {
  const options = attacksReaching(turn, position[turn], position.player);
  performAttack(turn, options[Math.floor(Math.random() * options.length)], "player");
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

function showWalk(fighterId, path) {
  const start = tileCentre(path[0]);
  const keyframes = path.map((tile) => {
    const { x, y } = tileCentre(tile);
    return { transform: `translate(-50%, -50%) translate(${x - start.x}px, ${y - start.y}px)` };
  });
  const duration = (path.length - 1) * STEP_MS;
  // The caller removes the walker on arrival; endDelay keeps it visible until then.
  const el = showEffect("walker", start, keyframes, { duration, endDelay: 1000, fill: "forwards" });
  el.textContent = FIGHTERS[fighterId].sprite;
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

// ---- Rendering ----

// Starts a new block in the battle log; messages go into it until the next turn.
function logTurnStart(fighterId) {
  const fighter = FIGHTERS[fighterId];
  const block = document.createElement("li");
  block.className = "turn";
  block.style.setProperty("--turn-color", fighter.color);

  const heading = document.createElement("h3");
  const roundEl = document.createElement("small");
  roundEl.textContent = `Round ${round}`;
  heading.append(`${fighter.sprite} ${fighter.name}'s turn `, roundEl);

  turnLogEl = document.createElement("ul");
  block.append(heading, turnLogEl);
  logEl.append(block);
  logEl.scrollTop = logEl.scrollHeight;
}

function log(message) {
  const item = document.createElement("li");
  item.textContent = message;
  turnLogEl.append(item);
  logEl.scrollTop = logEl.scrollHeight;
}

// A stat as its emoji and value. The name is there for tooltips and screen readers.
function createStat(statId, value) {
  const { icon, name } = STATS[statId];
  const el = document.createElement("span");
  el.className = "stat";
  el.title = name;
  const iconEl = document.createElement("span");
  iconEl.textContent = icon;
  iconEl.setAttribute("role", "img");
  iconEl.setAttribute("aria-label", name);
  el.append(iconEl, ` ${value}`);
  return el;
}

// The damage, accuracy and range of one of the fighter's attacks.
function createAttackStats(fighter, attack) {
  const el = document.createElement("span");
  el.className = "stats";
  el.append(
    createStat("attack", fighter.attack * attack.multiplier),
    createStat("accuracy", `${attack.hitChance * 100}%`),
    createStat("attackRange", attack.range)
  );
  return el;
}

function render() {
  renderCards();
  renderBoard();
  renderPreviews();
  renderControls();
}

function renderCards() {
  for (const [id, fighter] of Object.entries(FIGHTERS)) {
    const card = document.getElementById(`card-${id}`);
    const percent = (health[id] / fighter.maxHealth) * 100;
    const fill = card.querySelector(".fill");
    card.querySelector(".health").replaceChildren(
      createStat("health", `${health[id]}/${fighter.maxHealth}`)
    );
    fill.style.width = `${percent}%`;
    fill.classList.toggle("low", percent <= 30);
    card.classList.toggle("active", turn === id);
    card.classList.toggle("target", turn === "player" && targetId === id);
    card.classList.toggle("defeated", !isAlive(id));
  }
}

function renderBoard() {
  const canMove = canPlayerAct() && !hasMoved;
  const reachable = canMove ? reachableTiles("player").slice(1) : [];

  [...boardEl.children].forEach((tileEl, index) => {
    const tile = tileAt(index);
    // Defeated enemies leave the board; the hero stays, greyed out.
    const occupant = TURN_ORDER.find(
      (id) => (isAlive(id) || id === "player") && sameTile(position[id], tile)
    );
    const isEnemy = occupant !== undefined && occupant !== "player";
    const isReachable = reachable.some((other) => sameTile(other, tile));

    let label = `Row ${tile.row + 1}, column ${tile.col + 1}`;
    if (occupant) label += `, ${FIGHTERS[occupant].name}`;
    if (isEnemy) label += occupant === targetId ? ", current target" : ", select as target";
    if (isRock(tile)) label += ", rock";
    if (isReachable) label += ", move here";

    tileEl.textContent = occupant && occupant !== walkingId ? FIGHTERS[occupant].sprite : "";
    tileEl.setAttribute("aria-label", label);
    tileEl.disabled = !(isReachable || (isEnemy && canPlayerAct()));
    tileEl.classList.toggle("rock", isRock(tile));
    tileEl.classList.toggle("reachable", isReachable);
    tileEl.classList.toggle("active", occupant !== undefined && occupant === turn);
    tileEl.classList.toggle("target", isEnemy && turn === "player" && occupant === targetId);
    tileEl.classList.toggle("defeated", occupant !== undefined && !isAlive(occupant));
  });
}

// Previews what the player is pointing at, with the mouse or else the keyboard:
// - a tile to move to: in red, what could be attacked from there (a stronger
//   red where every attack reaches)
// - an enemy or its card: in orange, where it could attack on its next turn
function renderPreviews() {
  const tileEls = [...boardEl.children];
  let from = null;
  let threatened = [];

  if (canPlayerAct()) {
    for (const state of [":hover", ":focus-visible"]) {
      const enemyId = ENEMIES.find(
        (id) =>
          isAlive(id) &&
          (tileElement(position[id]).matches(state) || document.getElementById(`card-${id}`).matches(state))
      );
      const moveEl = boardEl.querySelector(`.reachable${state}`);
      if (enemyId) threatened = threatenedTiles(enemyId);
      if (moveEl) from = tileAt(tileEls.indexOf(moveEl));
      if (enemyId || moveEl) break;
    }
  }

  const attackCount = Object.keys(FIGHTERS.player.attacks).length;
  tileEls.forEach((tileEl, index) => {
    const tile = tileAt(index);
    const count = from && !sameTile(from, tile) ? attacksReaching("player", from, tile).length : 0;
    tileEl.classList.toggle("in-range", count > 0);
    tileEl.classList.toggle("in-every-range", count === attackCount);
    tileEl.classList.toggle("threatened", threatened.some((other) => sameTile(other, tile)));
  });
}

function renderControls() {
  const attacks = canPlayerAct() ? playerAttacksOn(targetId) : [];

  if (turn === "over") {
    statusEl.textContent = isAlive("player") ? "You win!" : "You lose!";
  } else if (turn !== "player") {
    statusEl.textContent = `${FIGHTERS[turn].name}'s turn...`;
  } else {
    const target = `Target: ${FIGHTERS[targetId].name}`;
    statusEl.textContent = hasMoved ? `${target}. Attack or end your turn` : `${target}. Move or attack`;
  }

  for (const button of attacksEl.children) {
    const id = button.dataset.attack;
    const { range } = FIGHTERS.player.attacks[id];
    let problem = "";
    if (canPlayerAct() && !attacks.includes(id)) {
      const isTooFar = distance(position.player, position[targetId]) > range;
      problem = isTooFar ? "Too far" : "Rock in the way";
    }
    button.querySelector(".problem").textContent = problem;
    button.disabled = !attacks.includes(id);
  }
  streakEl.textContent = `🔥 Streak ${streak.current} · Best ${streak.best}`;
  endTurnEl.disabled = !canPlayerAct();
  endTurnEl.hidden = turn === "over";
  restartEl.hidden = turn !== "over";
}

// ---- Setup ----

function onTileClick(tile) {
  const enemyId = ENEMIES.find((id) => isAlive(id) && sameTile(position[id], tile));
  if (enemyId) {
    selectTarget(enemyId);
  } else {
    playerMove(tile);
  }
}

for (let index = 0; index < GRID_SIZE * GRID_SIZE; index++) {
  const tileEl = document.createElement("button");
  tileEl.className = "tile";
  tileEl.addEventListener("click", () => onTileClick(tileAt(index)));
  for (const type of ["mouseenter", "mouseleave", "focus", "blur"]) {
    tileEl.addEventListener(type, renderPreviews);
  }
  boardEl.append(tileEl);
}

for (const [id, fighter] of Object.entries(FIGHTERS)) {
  const card = document.getElementById("card-template").content.firstElementChild.cloneNode(true);
  card.id = `card-${id}`;
  card.querySelector(".name").textContent = `${fighter.sprite} ${fighter.name}`;
  card.querySelector(".stats").append(
    createStat("attack", fighter.attack),
    createStat("moveRange", fighter.moveRange)
  );
  if (id === "player") {
    logEl.after(card);
  } else {
    // The player's own attacks are described on the attack buttons.
    for (const attack of Object.values(fighter.attacks)) {
      const row = document.createElement("p");
      row.className = "attack";
      row.append(attack.name, createAttackStats(fighter, attack));
      card.append(row);
    }
    card.addEventListener("mouseenter", renderPreviews);
    card.addEventListener("mouseleave", renderPreviews);
    logEl.before(card);
  }
}

for (const [id, attack] of Object.entries(FIGHTERS.player.attacks)) {
  const button = document.createElement("button");
  button.dataset.attack = id;
  const problem = document.createElement("small");
  problem.className = "problem";
  button.append(attack.name, createAttackStats(FIGHTERS.player, attack), problem);
  button.addEventListener("click", () => playerAttack(id));
  attacksEl.append(button);
}
for (const { icon, name, meaning } of Object.values(STATS)) {
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = `${icon} ${name}`;
  description.textContent = meaning;
  statKeyEl.append(term, description);
}

endTurnEl.addEventListener("click", () => {
  if (canPlayerAct()) endTurn();
});
restartEl.addEventListener("click", startGame);

startGame();
