// Tweak these values to rebalance the game. Ranges are counted in tiles,
// horizontally and vertically (a diagonal neighbour is 2 tiles away).
// An attack deals the fighter's attack stat times the attack's multiplier.
const FIGHTERS = {
  player: {
    name: "Hero",
    sprite: "🧙",
    maxHealth: 100,
    attack: 12,
    moveRange: 4,
    start: { row: 9, col: 4 },
    attacks: {
      quick: { name: "Quick Strike", multiplier: 0.75, hitChance: 1, range: 5 },
      heavy: { name: "Heavy Blow", multiplier: 2, hitChance: 0.6, range: 1 },
    },
  },
  enemy: {
    name: "Ogre",
    sprite: "👹",
    maxHealth: 100,
    attack: 12,
    moveRange: 3,
    start: { row: 0, col: 5 },
    attacks: {
      quick: { name: "Quick Strike", multiplier: 1, hitChance: 1, range: 1 },
      heavy: { name: "Heavy Blow", multiplier: 2, hitChance: 0.6, range: 1 },
    },
  },
};

// Rocks block both movement and attacks.
const ROCKS = [
  { row: 2, col: 2 },
  { row: 3, col: 6 },
  { row: 3, col: 7 },
  { row: 4, col: 4 },
  { row: 5, col: 5 },
  { row: 6, col: 2 },
  { row: 6, col: 3 },
  { row: 7, col: 7 },
];

const GRID_SIZE = 10;
const ENEMY_DELAY_MS = 700;

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const attacksEl = document.getElementById("attacks");
const endTurnEl = document.getElementById("end-turn");
const restartEl = document.getElementById("restart");
const logEl = document.getElementById("log");

let health;
let position;
let turn; // "player", "enemy" or "over"
let hasMoved; // whether the current fighter has used its move this turn

function startGame() {
  health = { player: FIGHTERS.player.maxHealth, enemy: FIGHTERS.enemy.maxHealth };
  position = { player: FIGHTERS.player.start, enemy: FIGHTERS.enemy.start };
  logEl.replaceChildren();
  log("The battle begins!");
  startTurn("player");
}

function startTurn(fighterId) {
  turn = fighterId;
  hasMoved = false;
  render();
  if (turn === "enemy") setTimeout(enemyMove, ENEMY_DELAY_MS);
}

function opponentOf(fighterId) {
  return fighterId === "player" ? "enemy" : "player";
}

function distance(a, b) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function sameTile(a, b) {
  return a.row === b.row && a.col === b.col;
}

function isRock(tile) {
  return ROCKS.some((rock) => sameTile(rock, tile));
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
  return !ROCKS.some((rock) => lineCrossesTile(from, to, rock));
}

// Ids of the attacks the fighter could use from a tile (by default, its own).
function availableAttacks(fighterId, from = position[fighterId]) {
  const target = position[opponentOf(fighterId)];
  if (!hasClearShot(from, target)) return [];
  const attacks = Object.entries(FIGHTERS[fighterId].attacks);
  return attacks.filter(([, attack]) => distance(from, target) <= attack.range).map(([id]) => id);
}

// Every tile that can be walked to from `start`, nearest first, with the
// number of steps it takes. Rocks and the optional `blocked` tile are in the way.
function walkableTiles(start, maxSteps = Infinity, blocked = null) {
  const found = [{ ...start, steps: 0 }];
  for (const { row, col, steps } of found) {
    if (steps === maxSteps) break;
    const neighbours = [
      { row: row - 1, col },
      { row: row + 1, col },
      { row, col: col - 1 },
      { row, col: col + 1 },
    ];
    for (const tile of neighbours) {
      const onGrid = tile.row >= 0 && tile.row < GRID_SIZE && tile.col >= 0 && tile.col < GRID_SIZE;
      const isBlocked = isRock(tile) || (blocked !== null && sameTile(tile, blocked));
      if (onGrid && !isBlocked && !found.some((other) => sameTile(other, tile))) {
        found.push({ ...tile, steps: steps + 1 });
      }
    }
  }
  return found;
}

function reachableTiles(fighterId) {
  const { moveRange } = FIGHTERS[fighterId];
  return walkableTiles(position[fighterId], moveRange, position[opponentOf(fighterId)]).slice(1);
}

function moveFighter(fighterId, { row, col, steps }) {
  position[fighterId] = { row, col };
  hasMoved = true;
  log(`${FIGHTERS[fighterId].name} moves ${steps} ${steps === 1 ? "tile" : "tiles"}.`);
}

function performAttack(attackerId, attackId) {
  const targetId = opponentOf(attackerId);
  const attacker = FIGHTERS[attackerId];
  const attack = attacker.attacks[attackId];

  if (Math.random() < attack.hitChance) {
    const damage = attacker.attack * attack.multiplier;
    health[targetId] = Math.max(0, health[targetId] - damage);
    log(`${attacker.name} uses ${attack.name} for ${damage} damage.`);
  } else {
    log(`${attacker.name} uses ${attack.name} and misses!`);
  }

  if (health[targetId] === 0) {
    turn = "over";
    log(`${FIGHTERS[targetId].name} is defeated!`);
    render();
  } else {
    startTurn(targetId);
  }
}

function playerMove(tile) {
  if (turn !== "player" || hasMoved) return;
  const destination = reachableTiles("player").find((other) => sameTile(other, tile));
  if (!destination) return;
  moveFighter("player", destination);
  if (availableAttacks("player").length > 0) {
    render();
  } else {
    startTurn("enemy"); // Nothing left to do this turn.
  }
}

function playerAttack(attackId) {
  if (turn === "player" && availableAttacks("player").includes(attackId)) {
    performAttack("player", attackId);
  }
}

function endPlayerTurn() {
  if (turn === "player") startTurn("enemy");
}

// The opponent walks towards you until it can attack, then picks one of the
// attacks that reach you at random.
function enemyMove() {
  if (availableAttacks("enemy").length === 0) {
    moveFighter("enemy", chooseEnemyTile());
    render();
  }

  if (availableAttacks("enemy").length > 0) {
    setTimeout(enemyAttack, ENEMY_DELAY_MS);
  } else {
    startTurn("player");
  }
}

function chooseEnemyTile() {
  const tiles = reachableTiles("enemy");
  const attackTile = tiles.find((tile) => availableAttacks("enemy", tile).length > 0);
  if (attackTile) return attackTile;

  // Out of reach: take the tile with the shortest walk left to the player.
  const closest = walkableTiles(position.player).find((near) => tiles.some((tile) => sameTile(tile, near)));
  return tiles.find((tile) => sameTile(tile, closest));
}

function enemyAttack() {
  const options = availableAttacks("enemy");
  performAttack("enemy", options[Math.floor(Math.random() * options.length)]);
}

function log(message) {
  const item = document.createElement("li");
  item.textContent = message;
  logEl.append(item);
  logEl.scrollTop = logEl.scrollHeight;
}

function render() {
  const canMove = turn === "player" && !hasMoved;
  const attacks = turn === "player" ? availableAttacks("player") : [];
  const canAttack = attacks.length > 0;
  renderCards();
  renderBoard(canMove ? reachableTiles("player") : [], canAttack);

  if (turn === "over") {
    statusEl.textContent = health.player > 0 ? "You win!" : "You lose!";
  } else if (turn === "enemy") {
    statusEl.textContent = `${FIGHTERS.enemy.name}'s turn...`;
  } else if (canMove) {
    statusEl.textContent = canAttack
      ? "Your turn: move or attack"
      : "Your turn: move to a blue tile";
  } else {
    statusEl.textContent = "Your turn: attack or end your turn";
  }

  for (const button of attacksEl.children) {
    const { range } = FIGHTERS.player.attacks[button.dataset.attack];
    let rangeText = `Range ${range}`;
    if (turn === "player" && distance(position.player, position.enemy) > range) {
      rangeText += " (too far)";
    } else if (turn === "player" && !attacks.includes(button.dataset.attack)) {
      rangeText += " (rock in the way)";
    }
    button.querySelector(".range").textContent = rangeText;
    button.disabled = !attacks.includes(button.dataset.attack);
  }
  endTurnEl.disabled = turn !== "player";
  endTurnEl.hidden = turn === "over";
  restartEl.hidden = turn !== "over";
}

function renderCards() {
  for (const [id, fighter] of Object.entries(FIGHTERS)) {
    const card = document.getElementById(id);
    const percent = (health[id] / fighter.maxHealth) * 100;
    const fill = card.querySelector(".fill");
    card.querySelector(".name").textContent = `${fighter.sprite} ${fighter.name}`;
    card.querySelector(".health").textContent = `Health ${health[id]}/${fighter.maxHealth}`;
    card.querySelector(".stats").textContent = `Attack ${fighter.attack} · Move range ${fighter.moveRange}`;
    fill.style.width = `${percent}%`;
    fill.classList.toggle("low", percent <= 30);
    card.classList.toggle("active", turn === id);
    card.classList.toggle("defeated", health[id] === 0);
  }
}

function renderBoard(reachable, canAttack) {
  const reachableIndexes = new Set(reachable.map((tile) => tile.row * GRID_SIZE + tile.col));

  [...boardEl.children].forEach((tileEl, index) => {
    const tile = { row: Math.floor(index / GRID_SIZE), col: index % GRID_SIZE };
    const occupant = Object.keys(FIGHTERS).find((id) => sameTile(position[id], tile));
    const isReachable = reachableIndexes.has(index);

    let label = `Row ${tile.row + 1}, column ${tile.col + 1}`;
    if (occupant) label += `, ${FIGHTERS[occupant].name}`;
    if (isRock(tile)) label += ", rock";
    if (isReachable) label += ", move here";

    tileEl.textContent = occupant ? FIGHTERS[occupant].sprite : "";
    tileEl.setAttribute("aria-label", label);
    tileEl.disabled = !isReachable;
    tileEl.classList.toggle("rock", isRock(tile));
    tileEl.classList.toggle("reachable", isReachable);
    tileEl.classList.toggle("active", occupant !== undefined && occupant === turn);
    tileEl.classList.toggle("target", occupant === "enemy" && canAttack);
    tileEl.classList.toggle("defeated", occupant !== undefined && health[occupant] === 0);
  });
}

for (let index = 0; index < GRID_SIZE * GRID_SIZE; index++) {
  const tile = { row: Math.floor(index / GRID_SIZE), col: index % GRID_SIZE };
  const tileEl = document.createElement("button");
  tileEl.className = "tile";
  tileEl.addEventListener("click", () => playerMove(tile));
  boardEl.append(tileEl);
}

for (const [id, attack] of Object.entries(FIGHTERS.player.attacks)) {
  const button = document.createElement("button");
  button.dataset.attack = id;
  const details = document.createElement("small");
  const range = document.createElement("small");
  range.className = "range";
  const damage = FIGHTERS.player.attack * attack.multiplier;
  details.textContent = `${damage} damage, ${attack.hitChance * 100}% to hit`;
  button.append(attack.name, details, range);
  button.addEventListener("click", () => playerAttack(id));
  attacksEl.append(button);
}
endTurnEl.addEventListener("click", endPlayerTurn);
restartEl.addEventListener("click", startGame);

startGame();
