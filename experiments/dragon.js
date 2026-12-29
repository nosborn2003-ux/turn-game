// An experiment, not part of the game: a dragon fight that tests whether being
// hunted across a shrinking board, with spells to answer with, is fun. It runs on
// top of the real game's scripts and replaces some of their functions, so nothing
// in the game changes. Delete the experiments folder to remove it.

// ---- Numbers to tweak ----

const HUNT = {
  name: "Dragon Hunt",
  hint: "Defeat the dragon before the fire takes all the ground.",
  heroStart: { row: 8, col: 4 },
  // The goblins start at random in the top three rows, and the rocks are random too.
  // The dragon goes last, after the fire has spread. `fire: null` turns off the
  // game's own dragon fire.
  enemies: [
    { type: "goblin", moveRange: 4 },
    { type: "goblin", moveRange: 4 },
    { type: "goblin", moveRange: 4 },
    { type: "dragon", fire: null, start: { row: 0, col: 5 } },
  ],
  // Two bridges, each two tiles wide so that one enemy can't block it.
  river: {
    water: [0, 1, 4, 5, 8, 9].map((col) => ({ row: 5, col })),
    bridges: [2, 3, 6, 7].map((col) => ({ row: 5, col })),
  },
};

// At the end of its turn the dragon sets the ground alight around the hero, up to
// `radius` tiles away. After the goblins' turns the fire burns everyone on it but
// the dragon, then grows one tile outward.
const FIRE = { damage: 20, radius: 0 };

// `cooldown` 2 means usable every second turn.
const SPELLS = {
  rock: { icon: "🪨", name: "Raise Rock", range: 4, cooldown: 2, note: "Blocks a tile, or puts out its fire" },
  gust: { icon: "💨", name: "Gust", range: 3, cooldown: 2, push: 3, slamDamage: 12, note: "Pushes all in front of you 3 tiles" },
};

const HUNT_KEY = "turn-game-dragon-hunt"; // raise a number at its end after a change in balance
// Every attempt: { ending, rounds, health, dragonHealth, burned, uses }

// ---- State ----

const spellsEl = document.getElementById("spells");
let spell = null; // the one being aimed
let hasCast = false; // whether a spell was cast this turn; there is one per turn, besides an attack
let uses = {}; // how often each attack and spell was used in this attempt
let burned = 0; // goblins lost to the fire
let ending = null; // once over: "won" or "lost"

// The real game's functions that are extended below.
const base = {
  writeSaved,
  startTurn,
  performAttack,
  playerAttack,
  onTileClick,
  reachableTiles,
  buildAttackButtons,
  renderBoard,
  renderPreviews,
  renderControls,
  statusText,
};

// The real run and records are never touched.
writeSaved = (key, value) => {
  if (key === HUNT_KEY || key === SETTINGS_KEY) base.writeSaved(key, value);
};

// ---- Starting and ending ----

function startHunt() {
  stopPlay();
  showPage(gameEl);
  isTutorial = false;
  startIndex = 0;
  levelIndex = 0;
  ownedUpgrades = [];
  buildHero();
  runStats = { turns: 0, kills: 0, damageDealt: 0, damageTaken: 0, defeatedBy: null };
  uses = {};
  burned = 0;
  ending = null;
  level = structuredClone(HUNT);
  const starts = shuffled(allTiles().filter(({ row, col }) => row <= 2 && !(row === 0 && col === 5)));
  for (const enemy of level.enemies) enemy.start ??= starts.pop();
  setUpFighters();
  position.player = level.heroStart;
  rocks = generateRocks();
  resetLevel();
  fire = { ownerId: "fire", tiles: [] };
  buildCards();
  buildAttackButtons();
  logEl.replaceChildren();
  addLogBlock(level.name, "Experiment", "#f2c14e");
  log(level.hint);
  startTurn("player");
}

restart = startHunt;
showHome = () => (location.href = "../index.html");

// Only the dragon has to be defeated.
checkLevelOver = () => {
  if (isAlive("player") && isAlive("dragon1")) return false;
  turn = "over";
  spell = null;
  outcome = ending = isAlive("player") ? "won" : "lost";
  const attempt = { ending, rounds: round, health: health.player, dragonHealth: health.dragon1, burned, uses };
  writeSaved(HUNT_KEY, [...loadAttempts(), attempt]);
  playEffect(outcome);
  render();
  return true;
};

function loadAttempts() {
  const saved = readSaved(HUNT_KEY);
  return Array.isArray(saved) ? saved : [];
}

// ---- Turns ----

startTurn = (fighterId) => {
  spell = null;
  hasCast = false;
  base.startTurn(fighterId);
};

// As in the game, but the fire has its turn just before the dragon.
endTurn = () => {
  if (turnLogEl.children.length === 0) log(`${fighters[turn].name} waits.`);
  const order = Object.keys(fighters);
  const next = order.slice(order.indexOf(turn) + 1).find(isAlive) ?? "player";
  if (next === "dragon1") spreadFire(() => startTurn(next));
  else startTurn(next);
};

startEnemyTurn = () => {
  enemyAct(() => {
    if (turn === "dragon1") breatheFire();
    endTurn();
  });
};

// Moving only ends the turn when there is nothing left to do.
playerMove = (tile) => {
  if (!canPlayerAct() || hasMoved) return;
  const destination = reachableTiles("player").find((other) => sameTile(other, tile));
  if (!destination || destination.steps === 0) return;
  moveFighter("player", destination, () => {
    if (checkLevelOver()) return;
    finishAction();
  });
};

function finishAction() {
  updateTarget();
  const canAttack = enemyIds().some((id) => playerAttacksOn(id).length > 0);
  const canCast = !hasCast && Object.keys(SPELLS).some((id) => !cooldowns[id]);
  if (!hasMoved || canAttack || canCast) render();
  else endTurn();
}

performAttack = (attackerId, attackId, victimIds, onDone) => {
  if (attackerId === "player") countUse(hero.attacks[attackId].name);
  base.performAttack(attackerId, attackId, victimIds, onDone);
};

playerAttack = (attackId) => {
  spell = null;
  base.playerAttack(attackId);
};

function countUse(name) {
  uses[name] = (uses[name] ?? 0) + 1;
}

// ---- Fire ----

function isBurning(tile) {
  return includesTile(fire.tiles, tile);
}

// The hero has its next turn to get away before this burns.
function breatheFire() {
  const lit = allTiles().filter(
    (tile) => distance(tile, position.player) <= FIRE.radius && !isRock(tile) && !isWater(tile) && !isBurning(tile)
  );
  fire = { ...fire, tiles: [...fire.tiles, ...lit] };
  playEffect("fire");
  for (const tile of lit) showFlame(tile);
  log("Dragon sets the ground under you on fire. Move!");
}

function spreadFire(onDone) {
  turn = "fire";
  isAnimating = true;
  addLogBlock("🔥 The fire", `Round ${round}`, "#ffb03b");
  render();
  if (fire.tiles.length > 0) playEffect("fire");
  for (const tile of fire.tiles) showFlame(tile);
  later(() => {
    isAnimating = false;
    const { hurtIds, sweptIds, collapsed } = advanceFire();
    if (collapsed.length > 0) log("A burning bridge collapses!");
    for (const id of sweptIds) sweepAway(id);
    for (const id of hurtIds) burnFighter(id, FIRE.damage, "Fire");
    if (!checkLevelOver()) onDone();
  }, fire.tiles.length > 0 ? paced(FIRE_MS) : 0);
}

// Moves the fire on by one round. Returns who it hurts, who falls off a burning
// bridge, and the bridges that collapse. Water stops it for good, and a rock for
// one round, which destroys the rock.
function advanceFire() {
  const isOn = (tiles) => (id) => isAlive(id) && !fighters[id].flies && includesTile(tiles, position[id]);
  const collapsed = fire.tiles.filter(isBridge);
  const lasting = fire.tiles.filter((tile) => !isBridge(tile));
  const ids = Object.keys(fighters);
  const result = { hurtIds: ids.filter(isOn(lasting)), sweptIds: ids.filter(isOn(collapsed)), collapsed };

  const { water, bridges } = level.river;
  const river = {
    water: [...water, ...collapsed],
    bridges: bridges.filter((tile) => !includesTile(collapsed, tile)),
  };
  level = { ...level, river };
  const reached = allTiles().filter(
    (tile) => !isWater(tile) && !includesTile(lasting, tile) && neighbours(tile).some((other) => includesTile(lasting, other))
  );
  fire = { ...fire, tiles: [...lasting, ...reached.filter((tile) => !isRock(tile))] };
  rocks = rocks.filter((rock) => !includesTile(reached, rock));
  return result;
}

function burnFighter(id, damage, cause) {
  log(`${cause} burns ${fighters[id].name} for ${damage} damage.`);
  damageFighter(id, damage, cause);
  if (id !== "player" && !isAlive(id)) burned++;
}

function sweepAway(id) {
  log(`${fighters[id].name} is swept away by the river.`);
  damageFighter(id, health[id], "The river");
}

// ---- Spells ----

function castableTiles(id) {
  const from = position.player;
  const { range } = SPELLS[id];
  if (id === "gust") return neighbours(from).filter((tile) => !isRock(tile)); // one for each direction
  const inRange = allTiles().filter((tile) => distance(from, tile) <= range && !sameTile(from, tile));
  return inRange.filter((tile) => !isRock(tile) && !isWater(tile) && !livingFighterAt(tile));
}

// The tiles a spell would change or reach, to preview it.
function affectedTiles(id, tile) {
  if (id === "rock") return [tile];
  const from = position.player;
  const rowStep = tile.row - from.row;
  const colStep = tile.col - from.col;
  return allTiles().filter((other) => {
    const down = other.row - from.row;
    const right = other.col - from.col;
    const ahead = down * rowStep + right * colStep;
    const aside = Math.abs(down * colStep) + Math.abs(right * rowStep);
    return ahead >= 1 && ahead <= SPELLS.gust.range && aside <= 1 && !isRock(other) && hasClearShot(from, other);
  });
}

// Where a gust would push everyone, as { id, path, end }. The furthest go first,
// to make way for the others. `end` is "slam", "swept", "burned" or null.
function gustMoves(tile) {
  const from = position.player;
  const rowStep = tile.row - from.row;
  const colStep = tile.col - from.col;
  const ahead = ({ row, col }) => (row - from.row) * rowStep + (col - from.col) * colStep;
  const area = affectedTiles("gust", tile);
  const places = Object.fromEntries(Object.keys(fighters).filter(isAlive).map((id) => [id, position[id]]));
  return enemyIds()
    .filter((id) => isAlive(id) && includesTile(area, position[id]))
    .sort((a, b) => ahead(position[b]) - ahead(position[a]))
    .map((id) => {
      const path = [position[id]];
      let end = null;
      while (path.length <= SPELLS.gust.push && !end) {
        const last = path[path.length - 1];
        const next = { row: last.row + rowStep, col: last.col + colStep };
        if (!isOnGrid(next) || isRock(next) || includesTile(Object.values(places), next)) {
          end = "slam";
        } else {
          path.push(next);
          if (isWater(next) && !canCrossWater(id)) end = "swept";
        }
      }
      if (!end && isBurning(path[path.length - 1]) && !fighters[id].flies) end = "burned";
      if (end === "swept") delete places[id];
      else places[id] = path[path.length - 1];
      return { id, path, end };
    });
}

function aimSpell(id) {
  if (!canPlayerAct() || hasCast || cooldowns[id]) return;
  spell = spell === id ? null : id;
  tappedTile = null;
  render();
}

function castSpell(id, tile) {
  if (!canPlayerAct() || hasCast || cooldowns[id] || !includesTile(castableTiles(id), tile)) return;
  const { name, cooldown, slamDamage } = SPELLS[id];
  spell = null;
  tappedTile = null;
  cooldowns[id] = cooldown;
  countUse(name);
  log(`${hero.name} casts ${name}.`);

  if (id === "rock") {
    rocks = [...rocks, tile];
    fire = { ...fire, tiles: fire.tiles.filter((other) => !sameTile(other, tile)) };
    playEffect("hit");
    finishCast();
  } else {
    const moves = gustMoves(tile);
    playEffect("miss");
    animateMoves(moves, STEP_MS, () => {
      for (const { id: victimId, end } of moves) {
        if (end === "swept") {
          sweepAway(victimId);
        } else if (end === "slam") {
          log(`${fighters[victimId].name} slams into something for ${slamDamage} damage.`);
          damageFighter(victimId, slamDamage);
        } else if (end === "burned") {
          burnFighter(victimId, FIRE.damage, "Fire");
        }
      }
      if (!checkLevelOver()) finishCast();
    });
  }
}

// You can still move, if you haven't, and attack.
function finishCast() {
  hasCast = true;
  finishAction();
}

onTileClick = (tile) => {
  if (!spell) {
    base.onTileClick(tile);
    return;
  }
  if (!includesTile(castableTiles(spell), tile)) return;
  const isSecondTap = tappedTile !== null && sameTile(tappedTile, tile);
  if (isTouch && !isSecondTap) {
    tappedTile = tile;
    render();
  } else {
    castSpell(spell, tile);
  }
};

// ---- Enemies ----

// As in the game, but they only stop on fire to attack, and then take the nearest
// tile without a care. When cut off from the hero, they get as close as they can.
chooseEnemyTile = (enemyId) => {
  const { flies } = fighters[enemyId];
  const tiles = reachableTiles(enemyId);
  const attackTile = tiles.find((tile) => attacksReaching(enemyId, tile, position.player).length > 0);
  if (attackTile) return attackTile;

  const walks = walkableTiles(position.player, Infinity, [], canCrossWater(enemyId));
  const stepsLeft = (tile) => walks.find((other) => sameTile(other, tile))?.steps ?? 100 + distance(tile, position.player);
  const safeTiles = tiles.filter((tile) => flies || !isBurning(tile));
  return (safeTiles.length > 0 ? safeTiles : tiles).reduce((best, tile) => (stepsLeft(tile) < stepsLeft(best) ? tile : best));
};

// Where the enemies would go on their next turn, by id, if the hero stood on
// `heroTile` and cast the spell being aimed at `aimed`. Both are optional.
function forecast(heroTile, aimed) {
  const before = { position, health, rocks, fire, level };
  position = { ...position };
  health = { ...health };
  const steps = {};
  try {
    if (aimed && spell === "gust") {
      for (const { id, path, end } of gustMoves(aimed)) {
        position[id] = path[path.length - 1];
        const damage = { swept: Infinity, slam: SPELLS.gust.slamDamage, burned: FIRE.damage }[end] ?? 0;
        health[id] = Math.max(0, health[id] - damage);
      }
    } else if (aimed && spell === "rock") {
      rocks = [...rocks, aimed];
      fire = { ...fire, tiles: fire.tiles.filter((tile) => !sameTile(tile, aimed)) };
    }
    if (heroTile) position.player = heroTile;
    for (const id of enemyIds().filter(isAlive)) {
      if (id === "dragon1") {
        const { hurtIds, sweptIds } = advanceFire();
        for (const hurtId of hurtIds) health[hurtId] = Math.max(0, health[hurtId] - FIRE.damage);
        for (const sweptId of sweptIds) health[sweptId] = 0;
      }
      const { row, col } = chooseEnemyTile(id);
      position[id] = { row, col };
      steps[id] = position[id];
    }
  } finally {
    ({ position, health, rocks, fire, level } = before);
  }
  return steps;
}

// ---- Page ----

buildAttackButtons = () => {
  base.buildAttackButtons();
  const buttons = Object.entries(SPELLS).map(([id, { icon, name, note }]) => {
    const button = createElement("button", "", `${icon} ${name}`, createElement("small", "problem"));
    button.title = note;
    button.dataset.spell = id;
    button.addEventListener("click", () => aimSpell(id));
    return button;
  });
  spellsEl.replaceChildren(...buttons);
};

renderControls = () => {
  base.renderControls();
  progressEl.textContent = "🐲 Dragon Hunt";
  spellsEl.hidden = turn === "over";
  for (const button of spellsEl.children) {
    const id = button.dataset.spell;
    const wait = cooldowns[id];
    button.disabled = !canPlayerAct() || hasCast || Boolean(wait);
    button.setAttribute("aria-pressed", spell === id);
    button.querySelector(".problem").textContent = wait ? `Ready in ${wait} ${wait === 1 ? "turn" : "turns"}` : "Ready";
  }
};

statusText = () => {
  if (turn === "fire") return "The fire spreads...";
  if (ending === "won") return "🐲 Dragon defeated!";
  if (ending === "lost") return `Defeated. The dragon had ${health.dragon1} health left`;
  if (spell && canPlayerAct()) {
    return tappedTile ? "Tap again to cast" : `${SPELLS[spell].note}. Choose a purple tile`;
  }
  if (turn === "player" && !(tappedTile && !livingFighterAt(tappedTile))) {
    const actions = [!hasMoved && "move", !hasCast && "cast", "attack"].filter(Boolean).join(", ");
    return `You can ${actions} or end your turn`;
  }
  return base.statusText();
};

renderBoard = () => {
  base.renderBoard();
  const isAiming = spell !== null && canPlayerAct();
  const castable = isAiming ? castableTiles(spell) : [];
  [...boardEl.children].forEach((tileEl, index) => {
    const isCastable = includesTile(castable, tileAt(index));
    tileEl.classList.toggle("castable", isCastable);
    if (!isAiming) return;
    tileEl.classList.remove("reachable");
    tileEl.disabled = !isCastable;
    const label = tileEl.getAttribute("aria-label").replace(/, (move here|select as target)/, "");
    tileEl.setAttribute("aria-label", label + (isCastable ? `, cast ${SPELLS[spell].name} here` : ""));
  });
};

// While aiming: in purple, what the spell would reach, and an outline where a
// gust would leave each enemy. A small copy of each enemy shows where it goes next,
// given the move or spell being pointed at.
renderPreviews = () => {
  base.renderPreviews();
  const isAiming = spell !== null && canPlayerAct();
  const aimed = isAiming ? aimedTile() : undefined;
  const affected = aimed ? affectedTiles(spell, aimed) : [];
  const landings = aimed && spell === "gust" ? gustMoves(aimed).map(({ path }) => path[path.length - 1]) : [];
  const heroTile = canPlayerAct() && !isAiming ? pointedAt().moveTile : undefined;
  const next = canPlayerAct() ? Object.entries(forecast(heroTile, aimed)) : [];
  [...boardEl.children].forEach((tileEl, index) => {
    const tile = tileAt(index);
    const comingId = next.find(([, stop]) => sameTile(stop, tile))?.[0];
    tileEl.classList.toggle("coming", comingId !== undefined);
    tileEl.dataset.coming = comingId ? fighters[comingId].sprite : "";
    if (isAiming) tileEl.classList.remove("in-range", "in-every-range", "threatened", "tapped");
    tileEl.classList.toggle("affected", includesTile(affected, tile));
    tileEl.classList.toggle("landing", includesTile(landings, tile));
  });
};

function aimedTile() {
  if (isTouch) return tappedTile ?? undefined;
  return castableTiles(spell).find((tile) => tileElement(tile).matches(":hover, :focus-visible"));
}

// This attempt, and all of them together.
renderSummary = () => {
  summaryEl.hidden = ending === null;
  if (ending === null) return;
  const attempts = loadAttempts();
  const count = (kind) => attempts.filter((attempt) => attempt.ending === kind).length;
  const totals = {};
  for (const attempt of attempts) {
    for (const [name, times] of Object.entries(attempt.uses)) totals[name] = (totals[name] ?? 0) + times;
  }
  const list = (counts) =>
    Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, times]) => `${name} ×${times}`)
      .join(", ") || "Nothing";
  const rows = {
    "This time": `${round} rounds, ${health.player} health left, ${burned} goblins burned`,
    "Defeated by": runStats.defeatedBy,
    Used: list(uses),
    "All attempts": `${attempts.length}: ${count("won")} won, ${count("lost")} lost`,
    "Used in all": list(totals),
  };
  const shown = Object.entries(rows).filter(([, value]) => value !== null);
  summaryEl.replaceChildren(
    ...shown.flatMap(([label, value]) => [createElement("dt", "", label), createElement("dd", "", value)])
  );
};

// The game's own listeners call its original renderPreviews, so these follow it.
for (const tileEl of boardEl.children) {
  for (const type of ["mouseenter", "mouseleave", "focus", "blur"]) {
    tileEl.addEventListener(type, () => renderPreviews());
  }
}
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && spell) aimSpell(spell);
});

startHunt();
showPopup(
  "🐲 The dragon is hunting you",
  [
    createElement("p", "", "Defeat the dragon before the fire takes all the ground. The goblins don't have to be defeated."),
    createElement(
      "ul",
      "",
      createElement("li", "", "Every turn the dragon sets the ground under you on fire 🔥. Move away on your next turn!"),
      createElement("li", "", "Fire burns whoever is on it after the goblins move, then grows 1 tile in every direction. Goblins burn too."),
      createElement("li", "", "Water stops fire. A burning bridge can still be crossed for one turn, then it collapses with anyone on it."),
      createElement("li", "", "🪨 Raise Rock blocks a tile, or puts out its fire. It holds fire back for one round."),
      createElement("li", "", "💨 Gust pushes everyone in front of you: into fire, water or something solid."),
      createElement("li", "", "Each turn you can move, cast a spell and attack. Attacking ends your turn. Dashed outlines show where enemies will go next.")
    ),
  ],
  "Start"
);
