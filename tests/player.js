// The simulated player for sim-run.js. Each turn it
// scores every move and attack it could make: damage dealt and kills, minus the
// damage it could take back, weighted by how careful the player is.

const [playerName, gameCount, picks = "random", ...tweak] = decodeURIComponent(location.hash.slice(1)).split(":");
const CAUTION = { careful: 1, mid: 0.65, bold: 0.35, reckless: 0 }[playerName];
if (CAUTION === undefined) throw Error(`unknown player "${playerName}"`);
if (tweak.length > 0) eval(tweak.join(":"));

const SMART_PICKS = ["blade", "vitality", "steady", "vampire", "cleave", "knockback", "leap", "chain", "ambush", "slipAway", "longShot", "boots"];
const MAX_TURNS = 120; // a fight longer than this counts as stuck
const startedAt = Date.now();
const secondsSpent = () => (Date.now() - startedAt) / 1000;

// Leave out everything that only matters on screen, and saving.
render = buildCards = buildAttackButtons = logLevelStart = logTurnStart = log = () => {};
showProjectile = showFlame = showFloatingText = introduceEnemies = () => {};
saveRecords = saveRun = clearSavedRun = () => {};
turnLogEl = { children: [1] };
animateMoves = (moves, stepMs, onDone) => {
  for (const { id, path } of moves) {
    const { row, col } = path[path.length - 1];
    position[id] = { row, col };
  }
  onDone();
};

const tileKey = (tile) => tile.row * GRID_SIZE + tile.col;
const runTimers = () => {
  while (!canPlayerAct() && turn !== "over") pending.shift()();
};
const canHitPlayer = (id) => reachableTiles(id).some((tile) => attacksReaching(id, tile, position.player).length > 0);

// Where a push would leave an enemy, and whether it is slammed into something or
// swept away.
function pushResult(id, from, tiles) {
  const rowStep = Math.sign(position[id].row - from.row);
  const colStep = Math.sign(position[id].col - from.col);
  let tile = position[id];
  for (let i = 0; i < tiles; i++) {
    const next = { row: tile.row + rowStep, col: tile.col + colStep };
    const occupant = isOnGrid(next) && livingFighterAt(next);
    if (!isOnGrid(next) || isRock(next) || (occupant && occupant !== "player")) return { tile, isSlammed: true };
    tile = next;
    if (isWater(tile) && !canCrossWater(id)) return { tile, isSwept: true };
  }
  return { tile, isSlammed: false };
}

function choosePlay() {
  const alive = enemyIds().filter(isAlive);
  const home = position.player;
  const threats = {};
  for (const id of alive) {
    const attacks = Object.values(fighters[id].attacks);
    const total = attacks.reduce((sum, attack) => sum + damageOf(fighters[id], attack) * attack.hitChance, 0);
    threats[id] = { tiles: new Set(threatenedTiles(id).map(tileKey)), damage: total / attacks.length };
  }
  const burning = new Set((fire?.tiles ?? []).map(tileKey));
  const burned = new Set(scorched.map(tileKey));
  const fireDamage = (tile, deadId) => {
    if (burning.has(tileKey(tile)) && fire.ownerId !== deadId) return fighters.dragon1.fire.damage;
    if (burned.has(tileKey(tile)) && deadId !== "dragon1") return fighters.dragon1.fire.scorchDamage;
    return 0;
  };
  const danger = (tile, deadId) =>
    alive
      .filter((id) => id !== deadId && threats[id].tiles.has(tileKey(tile)))
      .reduce((sum, id) => sum + threats[id].damage, fireDamage(tile, deadId));

  let best = null;
  const consider = (play) => {
    if (!best || play.score > best.score) best = play;
  };
  // With a river in between, what counts is the way across a bridge.
  const walks = level.river ? alive.map((id) => new Map(walkableTiles(position[id]).map((tile) => [tileKey(tile), tile.steps]))) : null;
  const stepsTo = (tile) => walks.map((steps) => steps.get(tileKey(tile)) ?? Infinity);
  for (const tile of reachableTiles("player")) {
    position.player = tile;
    const base = -0.4 * Math.min(20, ...(walks ? stepsTo(tile) : alive.map((id) => distance(tile, position[id]))));
    consider({ tile, score: base - CAUTION * danger(tile) });
    for (const enemyId of alive) {
      for (const attackId of playerAttacksOn(enemyId)) {
        const attack = hero.attacks[attackId];
        const { hitChance } = attack;
        const damage = currentDamage(hero, attack);
        const end = attack.isLeap ? landingTile(enemyId) : tile;
        const victims = victimsOf(attack, enemyId);
        let value = 0;
        let deadId = null;
        for (const id of victims) {
          value += Math.min(damage, health[id]) * hitChance;
          if (health[id] <= damage) {
            const healing = distance(end, position[id]) === 1 ? hero.healOnKill : 0;
            value += hitChance * (8 + Math.min(healing, hero.maxHealth - health.player));
            deadId = id;
          } else if (attack.push) {
            const before = position[id];
            const { tile: after, isSlammed, isSwept } = pushResult(id, tile, attack.push.tiles);
            if (isSwept) {
              value += hitChance * (8 + health[id] - damage + threats[id].damage * CAUTION);
              continue;
            }
            const slam = Math.round(hero.attack * attack.push.slamMultiplier);
            if (isSlammed) value += hitChance * Math.min(slam, health[id] - damage);
            position[id] = after;
            if (threats[id].tiles.has(tileKey(tile)) && !canHitPlayer(id)) {
              value += CAUTION * hitChance * threats[id].damage;
            }
            position[id] = before;
          }
        }
        // With Slip Away, it can get out of the way after a kill.
        const others = alive.filter((id) => id !== deadId).map((id) => position[id]);
        const stops = deadId && hero.slipAway ? walkableTiles(end, hero.slipAway, others) : [end];
        const risk = hitChance * Math.min(...stops.map((stop) => danger(stop, deadId))) + (1 - hitChance) * danger(end);
        consider({ tile, enemyId, attackId, score: base + value - CAUTION * risk });
      }
    }
  }
  position.player = home;
  return best;
}

// Plays the current level to its end. Returns the number of turns it took.
function playLevel(onTurn = () => {}) {
  let turns = 0;
  while (turn !== "over" && turns < MAX_TURNS) {
    turns++;
    onTurn();
    const { tile, enemyId, attackId } = choosePlay();
    if (tile.steps > 0) playerMove(tile);
    if (turn === "player") {
      if (attackId) {
        selectTarget(enemyId);
        playerAttack(attackId);
        if (canPlayerAct()) throw Error(`${attackId} was refused`);
      } else {
        endTurn();
      }
    }
    runTimers();
    while (isSlipping && turn === "player") {
      const { tile: stop } = choosePlay();
      if (stop.steps > 0) playerMove(stop);
      else endTurn();
      runTimers();
    }
  }
  return turns;
}

function pickUpgrade() {
  if (outcome === "drafting") {
    if (BUILDS[picks]) buildChoices = [{ id: picks, upgrades: makeBuild(picks, startIndex) }];
    chooseBuild(Math.floor(Math.random() * buildChoices.length));
    return;
  }
  const offered = pickUpgradeChoices();
  let id = shuffled(offered)[0];
  if (picks === "smart" && Math.random() < 0.7) id = SMART_PICKS.find((other) => offered.includes(other));
  if (UPGRADES[picks] && levelIndex === 0) id = picks;
  upgradeChoices = [id];
  chooseUpgrade(id);
}

const percent = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : "-");
function report(lines) {
  const pre = document.createElement("pre");
  pre.textContent = ["RESULT", ...lines, "END"].join("\n");
  document.body.replaceChildren(pre);
}
