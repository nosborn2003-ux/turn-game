"use strict";

const STEP_MS = 110; // to slide one tile
const LUNGE_MS = 340; // a melee attack, there and back
const SHOT_MS = 140; // a ranged attack, plus SHOT_TILE_MS for each tile it flies
const SHOT_TILE_MS = 45;
const PAUSE_MS = 450; // to see what happened

// Shown in place of the words, which are still there for screen readers.
const ICONS = Object.fromEntries(Object.entries({ health: "❤️", movement: "👟", damage: "⚔️", range: "🏹" })
  .map(([word, emoji]) => [word, `<span role="img" aria-label="${word}">${emoji}</span>`]));

const homeEl = document.getElementById("home");
const gameEl = document.getElementById("game");
const levelEl = document.getElementById("level");
const nextEl = document.getElementById("next");
const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const cardsEl = document.getElementById("cards");
const attacksEl = document.getElementById("attacks");
const endTurnEl = document.getElementById("end-turn");

const pieces = {}; // the element of each fighter, which moves from tile to tile

// The health the player reaches each level with, the best so far. A level without
// one is still locked.
const PROGRESS_KEY = "new-game-progress";
let arrivalHealth = loadProgress();

let levelIndex = 0;
let fight;
let turnStart; // the player's tile when the turn began
let targetId;
let isPlayerTurn;
let isOver; // whether the result of the fight is being shown
let pointedTile = null; // what the mouse is on, or the last tile tapped
let pointedCardId = null; // the enemy whose card the mouse is on
let isTouch = false; // whether the last input was a touch
let playId = 0; // goes up with each new fight, which cancels what was due in the last one

function start(index) {
  playId++;
  levelIndex = index;
  isOver = false;
  fight = newFight(BOARDS[index], arrivalHealth[index]);
  targetId = null;
  pointedTile = null;
  homeEl.hidden = true;
  gameEl.hidden = false;
  levelEl.textContent = `Level ${index + 1} of ${BOARDS.length}: ${BOARDS[index].name}`;
  setUpBoard();
  startPlayerTurn("Move, then attack.");
}

function showHome() {
  playId++;
  homeEl.hidden = false;
  gameEl.hidden = true;

  const furthest = Math.min(arrivalHealth.length, BOARDS.length) - 1;
  const playEl = document.getElementById("play");
  playEl.textContent = furthest === 0 ? "Play" : `Continue to level ${furthest + 1}`;
  playEl.onclick = () => start(furthest);
  document.getElementById("levels").replaceChildren(...BOARDS.map(({ name }, i) => {
    const el = document.createElement("button");
    el.disabled = i > furthest;
    el.textContent = el.disabled ? `🔒 Level ${i + 1}` : `${i + 1}. ${name} (❤️ ${arrivalHealth[i]})`;
    el.addEventListener("click", () => start(i));
    return el;
  }));
  document.getElementById("reset").hidden = furthest === 0;
}

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY));
    if (Array.isArray(saved) && saved.length > 0 && saved.every((health) => health > 0)) return saved;
  } catch {
    // Nothing usable is saved, so start from the beginning.
  }
  return [FIGHTERS.player.health];
}

function saveProgress(progress) {
  arrivalHealth = progress;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // The browser doesn't allow saving. The game works without it.
  }
}

// After a fight, one button takes the place of the attacks.
function showResult() {
  const isLast = levelIndex === BOARDS.length - 1;
  isOver = true;
  if (outcomeOf(fight) === "lost") {
    render("You were defeated.");
    nextEl.textContent = "Try again";
    nextEl.onclick = () => start(levelIndex);
  } else {
    const { player } = fight.health;
    const next = healthAfterWin(player);
    if (isLast) {
      render(`You beat the last level with ❤️ ${player} left.`);
    } else {
      const progress = [...arrivalHealth];
      progress[levelIndex + 1] = Math.max(next, progress[levelIndex + 1] ?? 0);
      saveProgress(progress);
      render(`You won with ❤️ ${player} left${next > player ? `, and get ❤️ ${next - player} back` : ""}.`);
    }
    nextEl.textContent = isLast ? "Back to the start" : "Next level";
    nextEl.onclick = isLast ? showHome : () => start(levelIndex + 1);
  }
}

function startPlayerTurn(message) {
  isPlayerTurn = true;
  if (isTouch) pointedTile = null;
  turnStart = fight.at.player;
  if (!livingEnemies(fight).includes(targetId)) targetId = livingEnemies(fight)[0];
  render(message);
}

// The player can change their mind about the move until they attack, or until
// they move somewhere with nothing in reach, which ends the turn.
function playerTiles() {
  return reachable({ ...fight, at: { ...fight.at, player: turnStart } }, "player");
}

// Touch screens cannot hover, so there the first tap on a tile previews it and
// the second moves.
function clickTile(tile) {
  if (!isPlayerTurn) return;
  const isFirstTap = isTouch && !(pointedTile && same(pointedTile, tile));
  pointedTile = tile;
  const enemyId = livingEnemies(fight).find((id) => same(fight.at[id], tile));
  if (enemyId) targetId = enemyId;
  else if (!isFirstTap && includes(playerTiles(), tile)) {
    // The slide is only for show, so there is no need to wait for it to go on.
    const others = livingEnemies(fight).map((id) => fight.at[id]);
    const duration = slide("player", stepsFrom(fight.at.player, [...fight.rocks, ...others]).find((other) => same(other, tile)));
    if (!same(tile, turnStart) && !canAttack()) {
      endAfterMove(duration);
      return;
    }
  }
  render();
}

function canAttack() {
  return FIGHTERS.player.attacks.some((attack) => livingEnemies(fight).some((id) => canHit(fight, attack, "player", fight.at.player, id)));
}

async function endAfterMove(duration) {
  isPlayerTurn = false;
  render("Nothing in reach, so your turn is over.");
  if (await wait(duration)) await playEnemies();
}

function pointAt(tile) {
  if (isTouch) return;
  pointedTile = tile;
  renderPreviews();
}

async function playerAttack(attack) {
  if (!isPlayerTurn || !canHit(fight, attack, "player", fight.at.player, targetId)) return;
  isPlayerTurn = false;
  if (await playAttack("player", attack, targetId, `You hit the ${nameOf(targetId)} for ${attack.damage}.`)) await playEnemies();
}

async function playEnemies() {
  isPlayerTurn = false;
  render();
  const events = [];
  for (const id of livingEnemies(fight)) {
    const duration = slide(id, chooseEnemyMove(fight, id));
    if (duration > 0) {
      render(`The ${nameOf(id)} moves.`);
      if (!(await wait(duration))) return;
    }
    const [attack] = statsOf(id).attacks;
    if (canHit(fight, attack, id, fight.at[id], "player")) {
      events.push(`The ${nameOf(id)} hit you for ${attack.damage}.`);
      if (!(await playAttack(id, attack, "player", events.at(-1)))) return;
    }
    if (outcomeOf(fight)) break;
  }

  if (outcomeOf(fight)) showResult();
  else startPlayerTurn(events.join(" ") || "Nobody hit you.");
}

// Whether the same fight is still going on afterwards.
async function wait(ms) {
  const id = playId;
  await new Promise((resolve) => setTimeout(resolve, ms));
  return id === playId;
}

// ---- Animations ----

// Moves a fighter to a tile found by stepsFrom, sliding along the way there.
// Returns how long that takes.
function slide(id, destination) {
  const path = [];
  for (let tile = destination; tile; tile = tile.previous) path.unshift(tile);
  fight.at[id] = { row: destination.row, col: destination.col };
  const duration = animated(STEP_MS * (path.length - 1));
  const keyframes = path.map((tile) => ({ transform: translation(destination, tile) }));
  if (duration > 0) pieces[id].animate(keyframes, { duration, easing: "ease-in-out" });
  return duration;
}

// Shows an attack and then deals its damage. Returns whether the same fight is
// still going on.
async function playAttack(attackerId, attack, victimId, message) {
  const from = fight.at[attackerId];
  const to = fight.at[victimId];
  render();
  if (!(await wait(attack.range === 1 ? lunge(attackerId, from, to) : shoot(attackerId, from, to)))) return false;

  hit(fight, attack, victimId);
  render(message, victimId);
  const shake = [0, -4, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` }));
  pieces[victimId].animate(shake, animated(220));
  showEffect("damage", to, [{ transform: "none", opacity: 1 }, { transform: "translateY(-90%)", opacity: 0 }], { duration: 800, easing: "ease-out" }).textContent = `-${attack.damage}`;
  return wait(PAUSE_MS);
}

// Melee: the attacker leaps at its victim and slashes. Returns when it lands.
function lunge(attackerId, from, to) {
  const [x, y] = offset(from, to);
  const duration = animated(LUNGE_MS);
  const landsAt = 0.4;
  pieces[attackerId].animate([
    { transform: "none", easing: "ease-in" },
    { transform: `translate(${x * -0.15}px, ${y * -0.15}px)`, offset: 0.15, easing: "ease-in" },
    { transform: `translate(${x * 0.55}px, ${y * 0.55}px)`, offset: landsAt, easing: "ease-out" },
    { transform: "none" },
  ], duration);
  const angle = Math.atan2(y, x) * 180 / Math.PI;
  showEffect("slash", to, [
    { transform: `rotate(${angle - 80}deg) scale(0.8)`, opacity: 1 },
    { transform: `rotate(${angle + 80}deg) scale(1.1)`, opacity: 0 },
  ], { duration: animated(260), delay: duration * landsAt * 0.8, easing: "ease-out" });
  return duration * landsAt;
}

// Ranged: a fireball, or the archer's arrow, flies to the victim. Returns
// when it lands.
function shoot(attackerId, from, to) {
  const [x, y] = offset(from, to);
  const duration = animated(SHOT_MS + SHOT_TILE_MS * distance(from, to));
  const turned = `rotate(${Math.atan2(y, x)}rad)`;
  showEffect(typeOf(attackerId) === "archer" ? "arrow" : "fireball", from, [
    { transform: turned },
    { transform: `translate(${x}px, ${y}px) ${turned}` },
  ], { duration, easing: "ease-in" });
  return duration;
}

// Adds an element on a tile, which is removed when its animation is over.
function showEffect(kind, tile, keyframes, options) {
  const el = document.createElement("div");
  el.className = `effect ${kind}`;
  const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = tileElement(tile);
  Object.assign(el.style, { left: `${offsetLeft}px`, top: `${offsetTop}px`, width: `${offsetWidth}px`, height: `${offsetHeight}px` });
  boardEl.append(el);
  el.animate(keyframes, { fill: "backwards", ...options }).onfinish = () => el.remove();
  return el;
}

// How long an animation takes: no time for those who have asked for less motion.
function animated(ms) {
  return matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms;
}

// The way from one tile to another, in pixels.
function offset(from, to) {
  const [a, b] = [tileElement(from), tileElement(to)];
  return [b.offsetLeft - a.offsetLeft, b.offsetTop - a.offsetTop];
}

function translation(from, to) {
  const [x, y] = offset(from, to);
  return `translate(${x}px, ${y}px)`;
}

function tileElement({ row, col }) {
  return boardEl.children[row * GRID_SIZE + col];
}

function nameOf(id) {
  return statsOf(id).name.toLowerCase();
}

// ---- Drawing ----

// Puts out the rocks and new pieces, and clears what is left of the last fight.
function setUpBoard() {
  for (const el of boardEl.querySelectorAll(".effect")) el.remove();
  for (const tile of allTiles()) {
    const isRock = includes(fight.rocks, tile);
    tileElement(tile).textContent = isRock ? "🪨" : "";
    tileElement(tile).classList.toggle("rock", isRock);
  }
  for (const id in fight.at) {
    pieces[id] = document.createElement("div");
    pieces[id].className = "piece";
    pieces[id].innerHTML = `${statsOf(id).emoji}<b></b>`;
  }
}

function render(message, hitId) {
  if (message !== undefined) statusEl.textContent = message;
  const moves = isPlayerTurn ? playerTiles() : [];
  allTiles().forEach((tile, i) => {
    const el = boardEl.children[i];
    const id = livingIds(fight).find((other) => same(fight.at[other], tile));
    el.classList.toggle("move", includes(moves, tile));
    el.classList.toggle("target", isPlayerTurn && id === targetId);
    el.classList.toggle("hit", Boolean(id) && id === hitId);
    el.ariaLabel = `Row ${tile.row + 1}, column ${tile.col + 1}${id ? `, ${statsOf(id).name}` : ""}`;
  });
  for (const id in fight.at) {
    const tileEl = tileElement(fight.at[id]);
    if (pieces[id].parentElement !== tileEl) tileEl.append(pieces[id]);
    pieces[id].classList.toggle("defeated", fight.health[id] <= 0);
    pieces[id].querySelector("b").textContent = fight.health[id];
  }

  cardsEl.replaceChildren(...["player", ...enemyIds(fight)].map((id) => {
    const { name, emoji, health, movement, attacks } = statsOf(id);
    const el = document.createElement("div");
    el.className = "card";
    el.classList.toggle("dead", fight.health[id] <= 0);
    for (const type of ["mouseenter", "mouseleave"]) {
      el.addEventListener(type, () => {
        pointedCardId = type === "mouseenter" ? id : null;
        renderPreviews();
      });
    }
    const attackText = id === "player" ? "" : attacks.map((a) => ` ${ICONS.damage} ${a.damage} ${ICONS.range} ${a.range}`).join("");
    el.innerHTML = `<b>${emoji} ${name}</b> ${ICONS.health} ${fight.health[id]}/${health} ${ICONS.movement} ${movement}${attackText}`;
    return el;
  }));

  attacksEl.replaceChildren(...FIGHTERS.player.attacks.map((attack) => {
    const el = document.createElement("button");
    const inReach = isPlayerTurn && canHit(fight, attack, "player", fight.at.player, targetId);
    const left = fight.health[targetId] - attack.damage;
    const effect = !inReach ? "can't hit from here" : left <= 0 ? `finishes the ${nameOf(targetId)}` : `leaves the ${nameOf(targetId)} on ${left}`;
    el.innerHTML = `<b>${attack.name}</b> ${ICONS.damage} ${attack.damage} ${ICONS.range} ${attack.range}<br><small>${isPlayerTurn ? effect : "&nbsp;"}</small>`;
    el.disabled = !inReach;
    el.addEventListener("click", () => playerAttack(attack));
    return el;
  }));
  endTurnEl.disabled = !isPlayerTurn;
  attacksEl.hidden = isOver;
  nextEl.hidden = !isOver;
  pointedCardId = null; // the cards were just replaced
  renderPreviews();
}

// Pointing at a tile you can move to, or your own, shows in red what you could
// attack from there. Pointing at an enemy shows in orange where it could attack.
function renderPreviews() {
  const isPointedAt = (tile) => pointedTile !== null && same(pointedTile, tile);
  const enemyId = livingEnemies(fight).find((id) => id === pointedCardId || isPointedAt(fight.at[id]));
  const from = isPlayerTurn && !enemyId ? playerTiles().find(isPointedAt) : undefined;
  const threat = isPlayerTurn && enemyId ? threatOf(enemyId) : [];
  const { attacks } = FIGHTERS.player;
  allTiles().forEach((tile, i) => {
    const isTarget = from && !same(from, tile) && !includes(fight.rocks, tile);
    const reaching = isTarget ? attacks.filter((attack) => canReach(fight, attack, "player", from, tile)).length : 0;
    const { classList } = boardEl.children[i];
    classList.toggle("in-range", reaching > 0);
    classList.toggle("in-every-range", reaching === attacks.length);
    classList.toggle("threat", includes(threat, tile));
    classList.toggle("pointed", Boolean(from) && same(from, tile));
  });
}

// The tiles where an enemy could hit the player on its next turn, as things stand now.
function threatOf(id) {
  const [attack] = statsOf(id).attacks;
  const tiles = reachable({ ...fight, at: { ...fight.at, player: { row: -9, col: -9 } } }, id);
  return allTiles().filter((tile) => {
    if (includes(fight.rocks, tile)) return false;
    const imagined = { ...fight, at: { ...fight.at, player: tile } };
    return tiles.some((from) => !same(from, tile) && canHit(imagined, attack, id, from, "player"));
  });
}

boardEl.append(...allTiles().map((tile) => {
  const el = document.createElement("button");
  el.className = "tile";
  el.addEventListener("click", () => clickTile(tile));
  el.addEventListener("mouseenter", () => pointAt(tile));
  el.addEventListener("mouseleave", () => pointAt(null));
  el.addEventListener("focus", () => { if (el.matches(":focus-visible")) pointAt(tile); });
  return el;
}));
document.addEventListener("pointerdown", (event) => { isTouch = event.pointerType === "touch"; }, true);
document.addEventListener("pointermove", (event) => { if (event.pointerType === "mouse") isTouch = false; }, true);
document.addEventListener("keydown", () => { isTouch = false; }, true);

endTurnEl.addEventListener("click", () => { if (isPlayerTurn) playEnemies(); });
document.getElementById("restart").addEventListener("click", () => start(levelIndex));
document.getElementById("menu").addEventListener("click", showHome);
document.getElementById("reset").addEventListener("click", () => {
  if (!confirm("Start over from level 1? This locks the other levels again.")) return;
  saveProgress([FIGHTERS.player.health]);
  showHome();
});

// Shows mistakes in a board's map on the page.
window.addEventListener("error", (event) => { document.getElementById("mistake").textContent = event.message; });
for (const board of BOARDS) newFight(board);
showHome();
