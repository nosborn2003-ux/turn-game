"use strict";

// ---- Your numbers ----

const GRID_SIZE = 10;

const FIGHTERS = {
  player: {
    name: "You", emoji: "🧙", health: 20, movement: 4,
    attacks: [
      { name: "Fireball", range: 4, damage: 3 },
      { name: "Staff Whack", range: 1, damage: 7 },
    ],
  },
  ogre: { name: "Ogre", emoji: "👹", health: 11, movement: 3, attacks: [{ name: "Hit", range: 1, damage: 5 }] },
  archer: { name: "Archer", emoji: "🧝", health: 6, movement: 5, attacks: [{ name: "Arrow", range: 6, damage: 2 }] },
};

const ENEMIES = ["ogre", "archer"]; // in turn order: the ogre first, so that the archer can follow it

const HEAL_PER_WIN = 5; // health carries over from level to level, plus this much

// ---- A fight ----
// A fight is { rocks, at, health }, with `at` (tiles) and `health` by fighter.
// The first ogre's id is "ogre", the second's is "ogre2", and so on.

const MAP_SYMBOLS = { Y: "player", O: "ogre", A: "archer" };

function newFight(board, playerHealth = FIGHTERS.player.health) {
  const rows = board.map.trim().split("\n").map((row) => row.trim().split(/\s+/));
  if (rows.length !== GRID_SIZE || rows.some((row) => row.length !== GRID_SIZE)) {
    throw new Error(`"${board.name}" needs ${GRID_SIZE} rows of ${GRID_SIZE} tiles.`);
  }
  const fight = { rocks: [], at: {}, health: {} };
  for (const { row, col } of allTiles()) {
    const symbol = rows[row][col];
    const type = MAP_SYMBOLS[symbol];
    if (symbol === "#") fight.rocks.push({ row, col });
    else if (type) {
      const count = Object.keys(fight.at).filter((id) => typeOf(id) === type).length;
      if (type === "player" && count > 0) throw new Error(`"${board.name}" has more than one Y.`);
      const id = count === 0 ? type : `${type}${count + 1}`;
      fight.at[id] = { row, col };
      fight.health[id] = FIGHTERS[type].health;
    } else if (symbol !== ".") throw new Error(`"${board.name}" has an unknown symbol: ${symbol}`);
  }
  if (!fight.at.player) throw new Error(`"${board.name}" needs a Y for you.`);
  fight.health.player = playerHealth;
  return fight;
}

function healthAfterWin(health) {
  return Math.min(FIGHTERS.player.health, health + HEAL_PER_WIN);
}

function typeOf(id) {
  return id.replace(/\d+$/, "");
}

function statsOf(id) {
  return FIGHTERS[typeOf(id)];
}

function enemyIds(fight) {
  return ENEMIES.flatMap((type) => Object.keys(fight.at).filter((id) => typeOf(id) === type));
}

function livingIds(fight) {
  return Object.keys(fight.at).filter((id) => fight.health[id] > 0);
}

function livingEnemies(fight) {
  return enemyIds(fight).filter((id) => fight.health[id] > 0);
}

function outcomeOf(fight) {
  if (fight.health.player <= 0) return "lost";
  return livingEnemies(fight).length === 0 ? "won" : null;
}

// ---- Moving and attacking ----

// The tiles a fighter can be on after moving, with its own first.
function reachable(fight, id) {
  const others = livingIds(fight).filter((other) => other !== id).map((other) => fight.at[other]);
  return stepsFrom(fight.at[id], [...fight.rocks, ...others], statsOf(id).movement);
}

function canHit(fight, attack, attackerId, from, victimId) {
  return canReach(fight, attack, attackerId, from, fight.at[victimId]);
}

// Whether an attack made from one tile reaches another. Rocks and the fighters
// in between block shots.
function canReach(fight, attack, attackerId, from, to) {
  if (distance(from, to) > attack.range) return false;
  const others = livingIds(fight).filter((id) => id !== attackerId).map((id) => fight.at[id]).filter((tile) => !same(tile, to));
  return ![...fight.rocks, ...others].some((tile) => lineCrosses(from, to, tile));
}

function hit(fight, attack, victimId) {
  fight.health[victimId] = Math.max(0, fight.health[victimId] - attack.damage);
}

// ---- Enemies ----

function chooseEnemyMove(fight, id) {
  return typeOf(id) === "ogre" ? chooseOgreMove(fight, id) : chooseArcherMove(fight, id);
}

// Charges: hits the player if it can, and otherwise gets as close as it can.
function chooseOgreMove(fight, id = "ogre") {
  const tiles = reachable(fight, id);
  const [attack] = FIGHTERS.ogre.attacks;
  return tiles.find((tile) => canHit(fight, attack, id, tile, "player")) ?? closestToPlayer(fight, tiles);
}

// Goes where it can shoot the player. Of those tiles, it takes the one best
// covered by the ogre, and then the one farthest from the player.
function chooseArcherMove(fight, id = "archer") {
  const tiles = reachable(fight, id);
  const [attack] = FIGHTERS.archer.attacks;
  const canShootFrom = tiles.filter((tile) => canHit(fight, attack, id, tile, "player"));
  if (canShootFrom.length === 0) return closestToPlayer(fight, tiles);
  return best(canShootFrom, (tile) => distance(tile, fight.at.player) - 100 * exposure(fight, tile));
}

// How far from being "behind the ogre" a tile is: 0 if an ogre is on a
// shortest way between it and the player, and more the further off it is.
function exposure(fight, tile) {
  const { player } = fight.at;
  const ogres = livingEnemies(fight).filter((id) => typeOf(id) === "ogre").map((id) => fight.at[id]);
  if (ogres.length === 0) return 0;
  return Math.min(...ogres.map((ogre) => distance(player, ogre) + distance(ogre, tile))) - distance(player, tile);
}

function closestToPlayer(fight, tiles) {
  const steps = stepsFrom(fight.at.player, fight.rocks);
  return best(tiles, (tile) => -steps.find((other) => same(other, tile)).steps);
}

// ---- The grid ----
// Distance is counted in steps, without diagonals.

function distance(a, b) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function same(a, b) {
  return a.row === b.row && a.col === b.col;
}

function includes(tiles, tile) {
  return tiles.some((other) => same(other, tile));
}

function allTiles() {
  return Array.from({ length: GRID_SIZE ** 2 }, (_, i) => ({ row: Math.floor(i / GRID_SIZE), col: i % GRID_SIZE }));
}

function neighbours({ row, col }) {
  return [{ row: row - 1, col }, { row: row + 1, col }, { row, col: col - 1 }, { row, col: col + 1 }]
    .filter((tile) => tile.row >= 0 && tile.row < GRID_SIZE && tile.col >= 0 && tile.col < GRID_SIZE);
}

// Every tile that can be walked to, nearest first, with the steps it takes and
// the tile before it on the way (`previous`).
function stepsFrom(start, blocked, maxSteps = Infinity) {
  const found = [{ row: start.row, col: start.col, steps: 0, previous: null }];
  for (const current of found) {
    if (current.steps === maxSteps) break;
    for (const tile of neighbours(current)) {
      if (!includes(blocked, tile) && !includes(found, tile)) {
        found.push({ ...tile, steps: current.steps + 1, previous: current });
      }
    }
  }
  return found;
}

// Whether the straight line between the centres of two tiles passes through
// a third tile. Only touching its corner does not count.
function lineCrosses(from, to, tile) {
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

// ---- Helpers ----

// The item with the highest score, and the first of them if several share it.
function best(items, score) {
  let winner;
  let highest = -Infinity;
  for (const item of items) {
    const value = score(item);
    if (value > highest) [winner, highest] = [item, value];
  }
  return winner;
}
