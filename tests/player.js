// The simulated player for sim-run.js. Each turn it
// scores every move and attack it could make: damage dealt and kills, minus the
// damage it could take back, weighted by how careful the player is.

const [playerName, gameCount, picks = "random", ...tweak] = decodeURIComponent(location.hash.slice(1)).split(":");
const CAUTION = { careful: 1, mid: 0.65, bold: 0.35, reckless: 0 }[playerName];
if (CAUTION === undefined) throw Error(`unknown player "${playerName}"`);
if (tweak.length > 0) eval(tweak.join(":"));

const SMART_PICKS = ["epicBlade", "blade", "vitality", "steady", "vampire", "chain", "cleave", "knockback", "ambush", "longShot", "boots"];
const MAX_TURNS = 120; // a fight longer than this counts as stuck
const startedAt = Date.now();
const secondsSpent = () => (Date.now() - startedAt) / 1000;

// Leave out everything that only matters on screen, and saving.
render = buildPlayerCard = buildAttackButtons = () => {};
showFlame = showFloatingText = showShake = introduceEnemies = () => {};
showLunge = showShot = () => 0;
saveRecords = saveRun = clearSavedRun = () => {};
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

// `stay` leaves out moving, for when the move has been made.
function choosePlay(stay = false) {
  const alive = enemyIds().filter((id) => isAlive(id) && isKnown(id));
  const home = position.player;
  const threats = {};
  for (const id of alive) {
    const attacks = Object.values(fighters[id].attacks);
    const total = attacks.reduce((sum, attack) => sum + (damageOf(fighters[id], attack) + (attack.poison ? attack.poison.turns * poisonDamageOf(fighters[id], attack) : 0)) * attack.hitChance, 0);
    threats[id] = { tiles: new Set(threatenedTiles(id).map(tileKey)), damage: total / attacks.length };
  }
  const burning = new Set(fire.map(tileKey));
  const fireDamage = (tile, deadId) => {
    if (burning.has(tileKey(tile)) && deadId !== "dragon1") return fighters.dragon1.fire.damage;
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
  // With nobody in sight, it goes to look in the closest bush.
  const hideouts = (level.bushes ?? []).filter((tile) => !canSee("player", home, tile));
  const goals = alive.length > 0 ? alive.map((id) => position[id]) : hideouts;
  for (const tile of reachableTiles("player").slice(0, stay ? 1 : undefined)) {
    position.player = tile;
    const base = -0.4 * Math.min(20, ...(walks && alive.length > 0 ? stepsTo(tile) : goals.map((goal) => distance(tile, goal))));
    consider({ tile, score: base - CAUTION * danger(tile) });
    for (const enemyId of alive) {
      for (const attackId of playerAttacksOn(enemyId)) {
        const attack = hero.attacks[attackId];
        const { hitChance } = attack;
        const damage = damageOf(hero, attack, tile);
        const victims = attack.bounce ? chainFrom(enemyId, attack.bounce) : attack.hitsAll ? alive.filter((id) => isInReach(attack, tile, position[id])) : [enemyId];
        let value = 0;
        let deadId = null;
        for (const id of victims) {
          value += Math.min(damage, health[id]) * hitChance;
          if (health[id] <= damage) {
            const healing = distance(tile, position[id]) === 1 ? hero.healOnKill : 0;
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
        const risk = hitChance * danger(tile, deadId) + (1 - hitChance) * danger(tile);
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
    let { tile, enemyId, attackId } = choosePlay();
    if (tile.steps > 0) {
      playerMove(tile);
      // It may see more from there, or have walked into someone.
      if (turn === "player" && level.bushes) ({ enemyId, attackId } = choosePlay(true));
    }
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
  }
  return turns;
}

function pickUpgrade() {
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
