// An experiment, not part of the game: one handmade level that tests whether
// changing the board with spells is fun. It runs on top of the real game's
// scripts and replaces some of their functions, so nothing in the game changes.
// Delete the experiments folder to remove it.

// ---- Numbers to tweak ----

const FOREST = {
  name: "Burning Forest",
  hint: "Reach the exit 🏁, or defeat every enemy.",
  heroStart: { row: 7, col: 4 },
  exit: { row: 0, col: 8 },
  // All across the river, and slower than in the game, to leave time for traps.
  enemies: [
    { type: "ogre", maxHealth: 80, moveRange: 3, start: { row: 1, col: 3 } },
    { type: "ogre", maxHealth: 80, moveRange: 3, start: { row: 1, col: 7 } },
    { type: "goblin", moveRange: 3, start: { row: 0, col: 1 } },
    { type: "goblin", moveRange: 3, start: { row: 0, col: 3 } },
    { type: "goblin", moveRange: 3, start: { row: 1, col: 5 } },
    { type: "goblin", moveRange: 3, start: { row: 0, col: 6 } },
    { type: "goblin", moveRange: 3, start: { row: 0, col: 9 } },
  ],
  rocks: [
    { row: 2, col: 1 },
    { row: 2, col: 5 },
    { row: 6, col: 2 },
    { row: 6, col: 7 },
    { row: 8, col: 6 },
  ],
  // Row 4, then up to row 3 on the right. One bridge is close, the other is near the exit.
  river: {
    water: [
      ...[0, 1, 2, 4, 5, 6].map((col) => ({ row: 4, col })),
      ...[6, 7, 9].map((col) => ({ row: 3, col })),
    ],
    bridges: [{ row: 4, col: 3 }, { row: 3, col: 8 }],
  },
};

// The fire starts along the bottom edge. After the enemies' turns, the marked
// tiles burn and stay scorched, and more are marked. It hurts everyone.
const WILDFIRE = { damage: 30, scorchDamage: 20, spread: 3, spreadGrowth: 1 };

// `cooldown` 2 means usable every second turn.
const SPELLS = {
  rock: { icon: "🪨", name: "Raise Rock", range: 4, cooldown: 2, note: "Blocks a tile for good" },
  ignite: { icon: "🔥", name: "Ignite", range: 4, cooldown: 3, note: "Burns a tile, then those around it" },
  gust: { icon: "💨", name: "Gust", range: 3, cooldown: 2, push: 3, slamDamage: 12, note: "Pushes all in front of you 3 tiles" },
};

const FOREST_KEY = "turn-game-forest-2"; // raise the number after a change in balance
// Every attempt: { ending, rounds, health, uses }

// ---- State ----

const spellsEl = document.getElementById("spells");
let spell = null; // the one being aimed
let hasCast = false; // whether a spell was cast this turn, after which you can still move
let uses = {}; // how often each attack and spell was used in this attempt
let ending = null; // once over: "escaped", "defeated all" or "lost"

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
  if (key === FOREST_KEY || key === SETTINGS_KEY) base.writeSaved(key, value);
};

// ---- Starting and ending ----

function startForest() {
  stopPlay();
  showPage(gameEl);
  isTutorial = false;
  startIndex = 0;
  levelIndex = 0;
  ownedUpgrades = [];
  buildHero();
  runStats = { turns: 0, kills: 0, damageDealt: 0, damageTaken: 0, defeatedBy: null };
  uses = {};
  ending = null;
  level = structuredClone(FOREST);
  setUpFighters();
  position.player = level.heroStart;
  rocks = level.rocks;
  resetLevel();
  scorched = allTiles().filter(({ row }) => row === GRID_SIZE - 1);
  spreadFire();
  buildCards();
  buildAttackButtons();
  logEl.replaceChildren();
  addLogBlock(level.name, "Experiment", "#f2c14e");
  log(level.hint);
  startTurn("player");
}

restart = startForest;
showHome = () => (location.href = "../index.html");

checkLevelOver = () => {
  const hasEscaped = isAlive("player") && sameTile(position.player, level.exit);
  if (isAlive("player") && !hasEscaped && enemyIds().some(isAlive)) return false;
  turn = "over";
  fire = null;
  spell = null;
  outcome = isAlive("player") ? "won" : "lost";
  ending = "lost";
  if (outcome === "won") ending = hasEscaped ? "escaped" : "defeated all";
  writeSaved(FOREST_KEY, [...loadAttempts(), { ending, rounds: round, health: health.player, uses }]);
  playEffect(outcome);
  render();
  return true;
};

function loadAttempts() {
  const saved = readSaved(FOREST_KEY);
  return Array.isArray(saved) ? saved : [];
}

// ---- Turns ----

startTurn = (fighterId) => {
  spell = null;
  hasCast = false;
  base.startTurn(fighterId);
};

// As in the game, but the fire has its turn after the last enemy.
endTurn = () => {
  if (turnLogEl.children.length === 0) log(`${fighters[turn].name} waits.`);
  const order = Object.keys(fighters);
  const next = order.slice(order.indexOf(turn) + 1).find(isAlive);
  if (next) startTurn(next);
  else burnForest();
};

// Moving only ends the turn when there is nothing left to do.
playerMove = (tile) => {
  if (!canPlayerAct() || hasMoved) return;
  const destination = reachableTiles("player").find((other) => sameTile(other, tile));
  if (!destination || destination.steps === 0) return;
  moveFighter("player", destination, () => {
    if (checkLevelOver()) return;
    if (hasCast) {
      endTurn();
      return;
    }
    updateTarget();
    const canAttack = enemyIds().some((id) => playerAttacksOn(id).length > 0);
    if (canAttack || Object.keys(SPELLS).some((id) => !cooldowns[id])) render();
    else endTurn();
  });
};

performAttack = (attackerId, attackId, victimIds, onDone) => {
  if (attackerId === "player") countUse(hero.attacks[attackId].name);
  base.performAttack(attackerId, attackId, victimIds, onDone);
};

playerAttack = (attackId) => {
  if (hasCast) return;
  spell = null;
  base.playerAttack(attackId);
};

function countUse(name) {
  uses[name] = (uses[name] ?? 0) + 1;
}

// ---- Fire ----

function canBurn(tile) {
  return !isRock(tile) && !isWater(tile) && !includesTile(scorched, tile) && !sameTile(tile, level.exit);
}

function markFire(tiles) {
  const marked = fire?.tiles ?? [];
  fire = { ownerId: "fire", tiles: [...marked, ...tiles.filter((tile) => canBurn(tile) && !includesTile(marked, tile))] };
}

// Marks tiles next to the scorched ground, more of them every round.
function spreadFire() {
  const edge = allTiles().filter((tile) => canBurn(tile) && neighbours(tile).some((other) => includesTile(scorched, other)));
  markFire(shuffled(edge).slice(0, WILDFIRE.spread + WILDFIRE.spreadGrowth * round));
}

function burnForest() {
  turn = "fire";
  isAnimating = true;
  addLogBlock("🔥 The fire", `Round ${round}`, "#ffb03b");
  render();
  playEffect("fire");
  const marked = fire?.tiles ?? [];
  for (const tile of marked) showFlame(tile);
  later(() => {
    isAnimating = false;
    fire = null;
    const alreadyScorched = scorched;
    burnGround(marked);
    for (const id of Object.keys(fighters).filter(isAlive)) {
      if (includesTile(marked, position[id])) burnFighter(id, WILDFIRE.damage, "Fire");
      else if (includesTile(alreadyScorched, position[id])) burnFighter(id, WILDFIRE.scorchDamage, "Scorched ground");
    }
    if (checkLevelOver()) return;
    spreadFire();
    startTurn("player");
  }, paced(FIRE_MS));
}

// The ground stays scorched, but a bridge collapses into the river.
function burnGround(tiles) {
  scorched = [...scorched, ...tiles.filter((tile) => !isBridge(tile))];
  const burnedBridges = tiles.filter(isBridge);
  if (burnedBridges.length === 0) return;
  const { river } = level;
  river.bridges = river.bridges.filter((tile) => !includesTile(burnedBridges, tile));
  river.water.push(...burnedBridges);
  log("A bridge burns and collapses!");
  for (const tile of burnedBridges) {
    const id = livingFighterAt(tile);
    if (id) sweepAway(id);
  }
}

function burnFighter(id, damage, cause) {
  log(`${cause} burns ${fighters[id].name} for ${damage} damage.`);
  damageFighter(id, damage, cause);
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
  if (id === "ignite") return inRange.filter((tile) => canBurn(tile) && hasClearShot(from, tile));
  return inRange.filter((tile) => !isRock(tile) && !isWater(tile) && !livingFighterAt(tile) && !sameTile(tile, level.exit));
}

// The tiles a spell would change or reach, to preview it.
function affectedTiles(id, tile) {
  if (id === "rock") return [tile];
  if (id === "ignite") return [tile, ...neighbours(tile).filter(canBurn)];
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
// to make way for the others. `end` is "slam", "swept" or null.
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
    scorched = scorched.filter((other) => !sameTile(other, tile));
    if (fire) fire.tiles = fire.tiles.filter((other) => !sameTile(other, tile));
    playEffect("hit");
    finishCast();
  } else if (id === "ignite") {
    const victimId = livingFighterAt(tile);
    const around = neighbours(tile);
    if (fire) fire.tiles = fire.tiles.filter((other) => !sameTile(other, tile));
    playEffect("fire");
    showFlame(tile);
    burnGround([tile]);
    if (victimId && isAlive(victimId)) burnFighter(victimId, WILDFIRE.damage, name);
    markFire(around);
    if (!checkLevelOver()) finishCast();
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
        }
      }
      if (!checkLevelOver()) finishCast();
    });
  }
}

// Casting before moving leaves the move, such as through a gap a gust has made.
function finishCast() {
  if (hasMoved || reachableTiles("player").length === 1) {
    endTurn();
    return;
  }
  hasCast = true;
  updateTarget();
  render();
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

reachableTiles = (fighterId) => {
  const tiles = base.reachableTiles(fighterId);
  // Nobody may stand in the way out.
  return fighterId === "player" ? tiles : tiles.filter((tile) => tile.steps === 0 || !sameTile(tile, level.exit));
};

// As in the game, but they stay off burning ground, unless it is the only way to
// attack. They can also be cut off from the hero, and then get as close as they can.
chooseEnemyTile = (enemyId) => {
  const isSafe = (tile) => !includesTile(scorched, tile) && !includesTile(fire?.tiles ?? [], tile);
  const tiles = reachableTiles(enemyId);
  const attackTiles = tiles.filter((tile) => attacksReaching(enemyId, tile, position.player).length > 0);
  if (attackTiles.length > 0) return attackTiles.find(isSafe) ?? attackTiles[0];

  const walks = walkableTiles(position.player);
  const stepsLeft = (tile) => walks.find((other) => sameTile(other, tile))?.steps ?? 100 + distance(tile, position.player);
  const safeTiles = tiles.filter(isSafe);
  return (safeTiles.length > 0 ? safeTiles : tiles).reduce((best, tile) => (stepsLeft(tile) < stepsLeft(best) ? tile : best));
};

// Where the enemies would go on their next turn, by id, if the hero stood on
// `heroTile` and cast the spell being aimed at `aimed`. Both are optional.
function forecast(heroTile, aimed) {
  const before = { position, health, rocks, fire };
  position = { ...position };
  health = { ...health };
  const steps = {};
  try {
    if (aimed && spell === "gust") {
      for (const { id, path, end } of gustMoves(aimed)) {
        position[id] = path[path.length - 1];
        if (end === "swept" || (end === "slam" && health[id] <= SPELLS.gust.slamDamage)) health[id] = 0;
      }
    } else if (aimed && spell === "rock") {
      rocks = [...rocks, aimed];
    } else if (aimed && spell === "ignite") {
      const victimId = livingFighterAt(aimed);
      if (victimId && (isBridge(aimed) || health[victimId] <= WILDFIRE.damage)) health[victimId] = 0;
      if (isBridge(aimed)) rocks = [...rocks, aimed]; // gone, so nobody can cross it
      markFire([aimed, ...neighbours(aimed)]);
    }
    if (heroTile) position.player = heroTile;
    for (const id of enemyIds().filter(isAlive)) {
      const { row, col } = chooseEnemyTile(id);
      position[id] = { row, col };
      steps[id] = position[id];
    }
  } finally {
    ({ position, health, rocks, fire } = before);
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
  progressEl.textContent = "🌲 Burning Forest";
  spellsEl.hidden = turn === "over";
  if (hasCast) for (const button of attacksEl.children) button.disabled = true;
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
  if (ending === "escaped") return "🏁 You escaped the forest!";
  if (ending === "defeated all") return "⚔️ You defeated them all!";
  if (ending === "lost") return "Defeated in the forest";
  if (spell && canPlayerAct()) {
    return tappedTile ? "Tap again to cast" : `${SPELLS[spell].note}. Choose a purple tile`;
  }
  if (turn === "player" && !(tappedTile && !livingFighterAt(tappedTile))) {
    if (hasCast) return "Now move, or end your turn";
    return hasMoved ? "Attack, cast or end your turn" : "Move, attack or cast";
  }
  return base.statusText();
};

renderBoard = () => {
  base.renderBoard();
  const exitEl = tileElement(level.exit);
  exitEl.classList.add("exit");
  if (!exitEl.textContent) exitEl.textContent = "🏁";
  exitEl.setAttribute("aria-label", `${exitEl.getAttribute("aria-label")}, exit`);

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
    if (hasCast) tileEl.classList.remove("in-range", "in-every-range");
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
    "This time": `${round} rounds, ${health.player} health left, ${runStats.kills} of ${enemyIds().length} enemies defeated`,
    "Defeated by": runStats.defeatedBy,
    Used: list(uses),
    "All attempts": `${attempts.length}: ${count("escaped")} escaped, ${count("defeated all")} defeated all, ${count("lost")} lost`,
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

startForest();
showPopup(
  "🌲 The forest is burning",
  [
    createElement("p", "", "Reach the exit 🏁, or defeat every enemy. There are too many to simply trade hits with, so use the land."),
    createElement(
      "ul",
      "",
      createElement("li", "", "Each turn: move, and attack or cast one spell. You can also cast first and then move."),
      createElement("li", "", "Small faces in a dashed outline show where each enemy will go next. Point at a move or a spell to see how that changes."),
      createElement("li", "", "🪨 Raise Rock blocks a tile for good, and puts out its fire."),
      createElement("li", "", "🔥 Ignite burns a tile at once, and those around it after the enemies' turns."),
      createElement("li", "", "💨 Gust pushes everyone in front of you. Into the river is best."),
      createElement("li", "", "Fire hurts everyone, you too. It doesn't cross the river, but the bridges can burn.")
    ),
  ],
  "Start"
);
