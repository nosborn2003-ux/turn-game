// Tests of the rules. Runs inside a copy of the page; see run.sh.
// `pending` holds every setTimeout callback, so time only passes when a test says so.
const REAL = Math.random, out = [];
const ok = (n, c) => out.push((c ? "PASS " : "FAIL ") + n);
const FIX = [[2,2],[3,6],[3,7],[4,4],[5,5],[6,2],[6,3],[7,7]].map(([row, col]) => ({ row, col }));
const key2 = (t) => t.row * 10 + t.col;
const P = (row, col) => ({ row, col }), at = (r, c) => tileElement(P(r, c));
const rnd = (v) => (Math.random = () => v);
const walk = () => { while (movingIds.length) pending.shift()(); };
const step = () => { pending.shift()(); walk(); };
const btn = (id) => attacksEl.querySelector(`[data-attack=${id}]`);
const clickAt = (r, c) => { at(r, c).click(); walk(); };
const until = (f) => { let n = 0; while (!f() && n++ < 500) step(); };
const mine = () => until(() => canPlayerAct() || turn === "over");
// Custom fight: put({ogre:[r,c]}, [r,c], upgrades)
function put(enemies, player, ups = [], keepRocks = true) {
  pending = []; Math.random = REAL; isTutorial = false; ownedUpgrades = [...ups]; buildHero();
  const generate = generateLevel;
  generateLevel = () => ({ name: "T", hint: "h", enemies: enemies.map(([type, r, c, extra]) => ({ type, start: P(r, c), ...extra })) });
  startLevel(0); generateLevel = generate;
  if (keepRocks) rocks = FIX;
  position.player = P(...player); targetId = null; startTurn("player");
}
const realIntro = introduceEnemies; introduceEnemies = () => {};
try {
  localStorage.clear(); records = loadRecords(); pending = []; startRun();
  // setup
  ok("starts at level 1", levelIndex === 0 && turn === "player" && !attacksEl.hidden && upgradesEl.hidden && restartEl.hidden);

  // basics
  put([["ogre", 9, 5]], [9, 0]); ok("fireball only at 5", !btn("fireball").disabled && btn("whack").disabled);
  rnd(0.1); btn("fireball").click(); ok("locked while animating", isAnimating && btn("fireball").disabled && endTurnEl.disabled);
  btn("fireball").click(); endTurnEl.click(); playerMove(P(8, 0)); ok("no double action", pending.length === 1 && position.player.row === 9);
  step(); ok("9 damage, then ogre", health.ogre1 === 45 && turn === "ogre1");
  put([["ogre", 9, 1]], [9, 0]); rnd(0.8); btn("whack").click(); step(); ok("staff whack misses", health.ogre1 === 54);
  put([["archer", 4, 5]], [4, 3]); ok("rock blocks shot", btn("fireball").disabled && btn("fireball").textContent.includes("Rock in the way"));
  put([["ogre", 9, 4], ["archer", 9, 0]], [9, 2]); clickAt(9, 0); ok("click selects target, no move", targetId === "archer1" && !hasMoved);
  clickAt(8, 2); ok("move then attack", hasMoved && turn === "player" && position.player.row === 8); clickAt(7, 2); ok("one move per turn", position.player.row === 8);

  // enemies
  put([["ogre", 9, 1]], [9, 0]); rnd(0.1); endTurnEl.click(); mine(); ok("ogre hits 15", health.player === 85);
  put([["ogre", 0, 0], ["healer", 0, 2]], [9, 9]); health.ogre1 = 30; endTurnEl.click(); mine(); ok("healer mends ogre 6", health.ogre1 === 36 && health.player === 100);
  put([["ogre", 0, 0], ["healer", 9, 4]], [9, 0]); rnd(0.1); endTurnEl.click(); until(() => turn === "healer1"); mine(); ok("healer attacks if nobody is hurt", health.player < 100);
  put([["goblin", 5, 0], ["goblin", 9, 6]], [9, 0]); rnd(0.1); endTurnEl.click(); mine(); ok("goblins close in and stab", health.player === 92 || health.player === 84);
  clickAt(...Object.values(position.goblin2)); ok("goblins numbered, and only the selected one described", fighters.goblin2.name === "Goblin 2" && targetId === "goblin2" && targetCardEl.textContent.includes("Goblin 2") && document.querySelectorAll(".fighter").length === 2);

  // dragon
  put([["dragon", 0, 9]], [9, 3]); endTurnEl.click(); mine();
  ok("fire around the hero, which hurts nobody yet", fire.length === 9 && fire.every((t) => distance(t, P(9, 3)) <= 2 && !isRock(t)) && at(9, 2).textContent === "🔥" && health.player === 100);
  endTurnEl.click(); mine(); ok("fire does 20 if you stay", health.player === 80);
  ok("it spreads next to where it burned", fire.length === 9 + 4 + 2 && new Set(fire.map(key2)).size === 15 && fire.slice(9).every((t) => fire.slice(0, 9).some((s) => distance(s, t) === 1)));
  put([["dragon", 0, 9]], [9, 3]); endTurnEl.click(); mine(); const lit = [...fire]; clickAt(9, 6); mine(); ok("dodging works, and the fire keeps burning", health.player === 100 && lit.every((t) => includesTile(fire, t)) && at(9, 2).classList.contains("burning"));
  position.player = P(9, 3); hasMoved = true; endTurnEl.click(); mine(); ok("going back into it hurts", health.player === 80);
  put([["dragon", 0, 9]], [9, 3]); fire = Array.from({ length: 10 }, (_, c) => P(3, c)); round = 5; endTurnEl.click(); mine(); ok("fire spreads faster in later rounds", fire.length === 10 + 9 + 4 + 4 * 2);
  put([["dragon", 9, 5, { maxHealth: 5 }], ["goblin", 0, 0]], [9, 3]); fire = [P(9, 3), P(9, 2)]; clickAt(9, 5); rnd(0.1); btn("fireball").click(); step(); ok("the fire ends with the dragon", fire.length === 0 && turn !== "over");
  put([["dragon", 0, 9]], [9, 3]); health.player = 20; fire = [P(9, 3)]; endTurnEl.click(); until(() => turn === "over"); ok("fire can defeat you", outcome === "lost" && !pending.length);
  let trapped = 0; for (let k = 0; k < 400; k++) { put([["dragon", 0, 9]], [9, 4], [], false); const free = allTiles().filter((t) => !isRock(t) && distance(t, position.dragon1) > 2); position.player = free[Math.floor(REAL() * free.length)];
    if (reachableTiles("player").every((t) => distance(t, position.player) <= 2)) trapped++; pending = []; }
  ok(`first blast always escapable (${trapped}/400 trapped)`, trapped < 8);

  // upgrades
  put([["goblin", 9, 1], ["goblin", 0, 9]], [9, 0], ["vampire"]); health.player = 50; rnd(0.1); btn("fireball").click(); step(); ok("vampire heals 5 on adjacent kill", health.player === 55 && health.goblin1 === 0);
  put([["goblin", 9, 3], ["goblin", 0, 9]], [9, 0], ["vampire"]); health.player = 50; rnd(0.1); btn("fireball").click(); step(); ok("no vampire heal from afar", health.player === 50 && health.goblin1 === 0);
  put([["goblin", 9, 1], ["goblin", 0, 9]], [9, 0], ["vampire"]); health.player = 97; rnd(0.1); btn("fireball").click(); step(); ok("healing capped at max", health.player === 100);
  put([["ogre", 9, 3]], [9, 2], ["knockback"]); rnd(0.1); btn("whack").click(); step(); ok("knockback 3 tiles, no slam", sameTile(position.ogre1, P(9, 6)) && health.ogre1 === 30);
  put([["ogre", 8, 5]], [9, 5], ["knockback"]); rnd(0.1); btn("whack").click(); step(); ok("slam into rock after 2 tiles", sameTile(position.ogre1, P(6, 5)) && health.ogre1 === 18);
  put([["ogre", 6, 5]], [7, 5], ["knockback"]); rnd(0.1); btn("whack").click(); step(); ok("slam when already against rock", sameTile(position.ogre1, P(6, 5)) && health.ogre1 === 18);
  put([["ogre", 9, 8], ["archer", 9, 9]], [9, 7], ["knockback"]); rnd(0.1); clickAt(9, 8); btn("whack").click(); step(); ok("slam into another fighter hurts only the pushed one", sameTile(position.ogre1, P(9, 8)) && health.ogre1 === 18 && health.archer1 === 18);
  put([["ogre", 9, 1]], [9, 2], ["knockback"]); rnd(0.1); btn("whack").click(); step(); ok("slam into edge", sameTile(position.ogre1, P(9, 0)) && health.ogre1 === 18);
  put([["ogre", 9, 1]], [9, 2], ["knockback", "vampire"]); health.ogre1 = 30; health.player = 50; rnd(0.1); btn("whack").click(); step(); ok("slam kill wins the level and feeds vampire", turn === "over" && outcome === "cleared" && health.player === 85 && !pending.length);
  put([["ogre", 9, 1]], [9, 2], ["knockback"]); rnd(0.9); btn("whack").click(); step(); ok("a miss does not push", sameTile(position.ogre1, P(9, 1)) && health.ogre1 === 54);
  put([["ogre", 9, 1], ["ogre", 9, 3], ["archer", 0, 0]], [9, 2], ["cleave"]); rnd(0.1); btn("whack").click(); step(); ok("cleave hits both neighbours only", health.ogre1 === 30 && health.ogre2 === 30 && health.archer1 === 18);
  put([["ogre", 9, 1], ["ogre", 9, 3]], [9, 2], ["cleave", "knockback"]); rnd(0.1); btn("whack").click(); step(); ok("cleave + knockback", sameTile(position.ogre1, P(9, 0)) && sameTile(position.ogre2, P(9, 6)));
  put([["ogre", 9, 3]], [9, 2]); hero.attacks.whack.cooldown = 3; rnd(0.1); btn("whack").click(); step(); mine(); ok("cooling down", btn("whack").textContent.includes("Ready in 2 turns") && btn("whack").disabled); endTurnEl.click(); mine(); ok("ready in 1", cooldowns.whack === 1); endTurnEl.click(); mine(); ok("ready third turn", !cooldowns.whack);
  put([["ogre", 9, 9]], [9, 0], ["blade", "boots", "longShot", "steady"]); ok("stat upgrades", btn("fireball").textContent.includes("⚔️ 11🏹 6") && btn("whack").textContent.includes("⚔️ 30🎯 90%") && hero.moveRange === 4 && upgradeText("steady", 2).includes("never misses"));
  ok("base hero unchanged by upgrades", HERO.attack === 12 && HERO.moveRange === 3 && !HERO.attacks.whack.push && HERO.attacks.whack.hitChance === 0.75);

  // whole run, by clearing levels
  localStorage.clear(); records = loadRecords(); pending = []; Math.random = REAL; startRun();
  const clear = () => { const ids = enemyIds(); ids.slice(1).forEach((i) => (health[i] = 0)); health[ids[0]] = 1; position[ids[0]] = P(9, 6); rocks = []; updateTarget(); render(); btn("fireball").click(); step(); };
  health.player = 40; clear(); ok("level cleared, healed 30, 3 choices", outcome === "cleared" && health.player === 70 && upgradesEl.children.length === 3 && !upgradesEl.hidden && attacksEl.hidden && restartEl.hidden && !pending.length);
  const rolls = (n) => Array.from({ length: n }, () => pickUpgradeChoices()), count = (lists, rarity) => lists.flat().filter((id) => UPGRADES[id].rarity === rarity).length;
  { const was = levelIndex; levelIndex = 3; const lists = rolls(1000), firsts = Array.from({ length: 3000 }, () => pickRarity(Object.keys(UPGRADES))), share = (rarity) => firsts.filter((r) => r === rarity).length / 30; levelIndex = was;
    ok("choices are distinct", lists.every((c) => c.length === 3 && new Set(c).size === 3));
    ok("rarities: 60, 30 and 10%", Math.abs(share("common") - 60) < 5 && Math.abs(share("rare") - 30) < 5 && Math.abs(share("epic") - 10) < 4 && count(lists, "common") > count(lists, "rare") && count(lists, "rare") > count(lists, "epic") && count(lists, "epic") > 0); }
  const offered = (index) => { const was = [levelIndex, ownedUpgrades], seen = new Set(); [levelIndex, ownedUpgrades] = [index, []]; for (let k = 0; k < 300; k++) pickUpgradeChoices().forEach((id) => seen.add(id)); [levelIndex, ownedUpgrades] = was; return [...seen].sort().join(); };
  ok("upgrades are introduced a few at a time", offered(0) === "blade,boots,cleave,epicBlade,vampire,vitality" && offered(1) === "blade,boots,cleave,epicBlade,longShot,vampire,vitality" && offered(2).includes("steady") && !offered(4).includes("knockback") && offered(5) === "boots,chain,cleave,epicBlade,knockback,steady,vampire");
  upgradesEl.children[0].click(); ok("next level keeps health and upgrade", levelIndex === 1 && health.player === 70 + hero.maxHealth - 100 && ownedUpgrades.length === 1 && playerCardEl.textContent.includes("Upgrades") && records.bestLevel === 2 && !!fighters.archer1);
  while (levelIndex < 5) { clear(); upgradesEl.children[0].click(); }
  ok("reaches the dragon", fighters.dragon1 && progressEl.textContent === "Level 6"); ownedUpgrades = ["vitality"]; buildHero(); fighters.player = hero; buildAttackButtons(); health.player = 12; clear(); 
  ok("dragon ends the chapter: full health, three rare or epic choices", outcome === "cleared" && health.player === 115 && upgradeChoices.length === 3 && upgradeChoices.every((id) => UPGRADES[id].rarity !== "common") && [...upgradesEl.children].every((el, i) => el.className === UPGRADES[upgradeChoices[i]].rarity) && statusEl.textContent.includes("Dragon defeated") && summaryEl.hidden && restartEl.hidden && records.dragonsDefeated === 1);
  while (pending.length) pending.shift()(); const chapterText = popupEl.textContent; ok("chapter pop-up", popupEl.open && chapterText.includes("Chapter 1 complete") && chapterText.includes("full health")); popupEl.close();
  ok("records saved", JSON.stringify(loadRecords()) === '{"bestLevel":7,"dragonsDefeated":1}' && resumeRun() && outcome === "cleared" && upgradeChoices.length === 3);
  upgradesEl.children[0].click(); ok("the run goes on", levelIndex === 6 && canPlayerAct() && !fighters.dragon1 && progressEl.textContent === "Level 7" && records.bestLevel === 7);
  startRun(); ok("new run resets", levelIndex === 0 && health.player === 100 && ownedUpgrades.length === 0 && hero.attack === 12);
  health.player = 0; checkLevelOver(); ok("loss offers retry", outcome === "lost" && restartEl.textContent === "Try again" && statusEl.textContent === "Defeated on level 1"); localStorage.clear();

  // tutorial
  localStorage.clear(); records = loadRecords(); pending = []; Math.random = REAL;
  const E$ = (i) => document.getElementById(i), look = (id) => { tileElement(position[id]).focus({ focusVisible: true }); renderPreviews(); };
  showHome(); ok("newcomers are pointed to the tutorial", !E$("start-tutorial").classList.contains("quiet") && E$("start").classList.contains("quiet"));
  startRun(); ok("a run has no tutorial", tutorialEl.hidden && !statusEl.hidden); clickAt(9, 3); if (canPlayerAct()) endTurnEl.click(); mine();
  const savedRun = localStorage.getItem(RUN_KEY), savedRecords = localStorage.getItem(PROGRESS_KEY), untouched = () => localStorage.getItem(RUN_KEY) === savedRun && localStorage.getItem(PROGRESS_KEY) === savedRecords;
  showHome(); E$("start-tutorial").click();
  ok("tutorial starts its own fight", isTutorial && hint === "move" && !tutorialEl.hidden && statusEl.hidden && health.ogre1 === 33 && rocks.length === 5 && progressEl.textContent === "Tutorial 1/2" && fighters.ogre1.attack === 10);
  const flush = () => { let n = 0; while (pending.length && n++ < 60) pending.shift()(); }, pop = (id) => { flush(); const good = popupEl.open && hint === id && E$("popup-title").textContent === HINTS[id].title && tutorialTextEl.textContent === HINTS[id].task && canPlayerAct() !== (id === "upgrade"); E$("close-popup").click(); return good; };
  ok("pop-up 1 move", pop("move") && !popupEl.open); look("ogre1"); ok("looking early changes nothing", !isLooking); render(); flush(); ok("each pop-up shows once", !popupEl.open);
  rnd(0.1); clickAt(7, 4); ok("pop-up 2 attack", pop("attack")); btn("fireball").click(); mine(); ok("pop-up 3 look", pop("threat") && !hasLooked);
  look("ogre1"); ok("time to look first", isLooking && !hasLooked && !popupEl.open); ok("pop-up 4 staff whack", pop("whack"));
  btn("whack").click(); until(() => turn === "over"); ok("pop-up 5 upgrade", pop("upgrade") && upgradesEl.children.length === 3 && upgradeChoices.join() === "boots,longShot,cleave");
  upgradesEl.children[2].click(); ok("pop-up 6 archer, with the upgrade", pop("archer") && levelIndex === 1 && hero.attacks.whack.hitsAll && rocks.length === 5);
  const orange = threatenedTiles("archer1"); const rk = rocks; rocks = []; const openOrange = threatenedTiles("archer1"); rocks = rk;
  ok("rocks shield the start", !includesTile(orange, position.player) && includesTile(openOrange, position.player));
  look("archer1"); ok("pop-up 7 end turn", pop("endTurn")); endTurnEl.click(); mine(); const hpT = health.player; flush(); ok("the archer could not shoot, next: " + hint, hpT === 100 && ["goblin", "wait"].includes(hint) && popupEl.open); E$("close-popup").click();
  if (hint === "wait") { endTurnEl.click(); mine(); flush(); E$("close-popup").click(); } ok("goblin is in range by turn 3", hint === "goblin"); selectTarget("goblin1"); btn("fireball").click(); mine(); ok("pop-up for the archer", pop("chase"));
  health.archer1 = 0; checkLevelOver(); render(); ok("tutorial complete", outcome === "won" && tutorialEl.hidden && statusEl.textContent.includes("complete") && (flush(), popupEl.open) && E$("popup-title").textContent.includes("complete") && E$("close-popup").textContent === "Back to start page" && restartEl.hidden && leaveEl.hidden && summaryEl.hidden && records.dragonsDefeated === 0);
  ok("tutorial leaves the run and records alone", untouched()); popupEl.close(); popupEl.dispatchEvent(new Event("close")); ok("closing the last pop-up goes to the start page", !E$("home").hidden && !isTutorial && !continueEl.hidden); continueEl.click(); ok("the real run continues", !isTutorial && tutorialEl.hidden && fighters.ogre1.maxHealth === 54 && leaveEl.hidden);
  showHome(); startTutorial(); health.player = 0; checkLevelOver(); ok("losing the tutorial", statusEl.textContent.includes("practice") && !restartEl.hidden && untouched()); restartEl.click(); ok("try again restarts the tutorial", isTutorial && levelIndex === 0 && canPlayerAct());
  endTurnEl.click(); E$("restart-run").click(); ok("menu restarts the tutorial", isTutorial && round === 1); E$("leave-tutorial").click(); ok("leave tutorial", !isTutorial && !E$("home").hidden && !continueEl.hidden);
  clearSavedRun(); showHome(); ok("afterwards a new run stands out", !E$("start").classList.contains("quiet") && E$("start-tutorial").classList.contains("quiet")); records = loadRecords(); Math.random = REAL;

  // summary
  pending = []; Math.random = REAL; startRun(); rocks = []; position.player = P(9, 0); position.ogre1 = P(9, 1); updateTarget(); render(); rnd(0.1); btn("fireball").click(); mine();
  ok("no summary mid-run", summaryEl.hidden && runStats.damageDealt === 9);
  health.player = 5; endTurnEl.click(); until(() => turn === "over"); const sum = summaryEl.textContent;
  ok("summary after a loss", !summaryEl.hidden && sum === "Level reached1Defeated byOgre's HitUpgradesNone" && !restartEl.hidden);
  put([["dragon", 0, 9]], [9, 3]); health.player = 5; fire = [P(9, 3)]; endTurnEl.click(); until(() => turn === "over"); ok("fire named as cause", runStats.defeatedBy === "Fire");
  Math.random = REAL; pending = []; startRun(); ok("new run resets stats", runStats.damageDealt === 0 && runStats.defeatedBy === null && summaryEl.hidden);
  ok("target card describes the target", targetCardEl.textContent.includes("Ogre") && targetCardEl.querySelectorAll(".detail").length === 1 && tileElement(position.ogre1).classList.contains("has-health"));
  localStorage.clear();

  // saving
  const snap = () => JSON.stringify([hero, ownedUpgrades, levelIndex, fighters, health, position, rocks, fire, cooldowns, round, turn, outcome, upgradeChoices, targetId, runStats]);
  const forget = () => { hero = fighters = health = position = rocks = fire = cooldowns = round = turn = outcome = upgradeChoices = targetId = runStats = ownedUpgrades = levelIndex = undefined; pending = []; };
  Math.random = REAL; startRun(); ["cleave", "blade", "steady"].forEach((u) => ownedUpgrades.push(u)); buildHero(); startLevel(5); pending = []; clickAt(9, 3); if (canPlayerAct()) endTurnEl.click(); mine();
  let was = snap(); forget(); ok("resumes mid-fight exactly", resumeRun() && snap() === was && fire.length > 0 && canPlayerAct() && hero.attacks.whack.hitsAll);
  const hp0 = health.player; endTurnEl.click(); mine(); ok("resumed fight plays on", turn === "player" || outcome === "lost");
  startRun(); rocks = []; health.ogre1 = 1; position.ogre1 = P(9, 6); updateTarget(); render(); rnd(0.1); btn("fireball").click(); step();
  was = snap(); forget(); ok("resumes at the upgrade choice", resumeRun() && snap() === was && outcome === "cleared" && upgradesEl.children.length === 3); Math.random = REAL; upgradesEl.children[0].click(); ok("and continues from it", levelIndex === 1 && turn === "player");
  health.player = 0; checkLevelOver(); ok("a lost run is not resumed", !resumeRun());
  startRun(); const good = readSaved(RUN_KEY); for (const [name, value] of [["older version", { ...good, version: 0 }], ["changed level", { ...good, health: { player: 5, wolf1: 3 } }], ["missing parts", { version: RUN_VERSION }], ["unknown upgrade", { ...good, ownedUpgrades: ["nope"] }]]) { writeSaved(RUN_KEY, value); ok(`bad save ignored: ${name}`, resumeRun() === false); }
  localStorage.setItem(RUN_KEY, "{junk"); ok("bad save ignored: junk", resumeRun() === false);

  // healing
  startRun(); writeSaved(RUN_KEY, { ...readSaved(RUN_KEY), difficulty: "hard" }); ok("a run saved with a difficulty continues", resumeRun() && fighters.ogre1.attack === 10);
  health.player = 20; enemyIds().forEach((e) => (health[e] = 0)); checkLevelOver(); ok("heals 30%", health.player === 50);
  localStorage.clear(); records = loadRecords();

  // start page, restart and quit
  const el = (i) => document.getElementById(i), drain = () => { let n = 0; while (pending.length && n++ < 500) pending.shift()(); };
  localStorage.clear(); records = loadRecords(); pending = []; Math.random = REAL; showHome();
  ok("start page without a run", !el("home").hidden && el("game").hidden && continueEl.hidden);
  el("start").click(); ok("start page starts a run", !el("game").hidden && el("home").hidden && levelIndex === 0 && canPlayerAct());
  clickAt(9, 3); if (canPlayerAct()) endTurnEl.click(); mine(); was = snap(); el("quit-run").click();
  ok("quit keeps the run", el("game").hidden && !continueEl.hidden && el("continue-details").textContent.startsWith("Level 1, "));
  continueEl.click(); ok("continue brings it back", snap() === was && !el("game").hidden && canPlayerAct()); el("restart-run").click(); ok("restart starts over", round === 1 && levelIndex === 0);
  for (const [name, act] of [["restart", () => el("restart-run").click()], ["quit", () => el("quit-run").click()]]) for (let k = 0; k < 12; k++) {
    pending = []; startRun(); startLevel(k % 6); endTurnEl.click(); for (let i = 0; i < k && pending.length && turn !== "player"; i++) pending.shift()();
    act(); const before = snap(); drain(); if (snap() !== before || !canPlayerAct() || movingIds.length) { ok(`${name} during an enemy turn, case ${k}`, false); } }
  ok("restart and quit during enemy turns leave nothing behind", true);
  startRun(); health.player = 0; checkLevelOver(); ok("after a loss both buttons show", !leaveEl.hidden && !restartEl.hidden); leaveEl.click(); ok("nothing to continue after a loss", continueEl.hidden && !el("home").hidden);
  localStorage.clear(); records = loadRecords();

  // enemy pop-ups
  introduceEnemies = realIntro; const shut = () => { popupEl.close(); popupEl.dispatchEvent(new Event("close")); }, names = () => [...document.querySelectorAll("#popup-body dt")].map((d) => d.textContent).join();
  localStorage.clear(); records = loadRecords(); pending = []; Math.random = REAL;
  startTutorial(); ok("no pop-ups in the tutorial", !popupEl.open); startRun(); ok("pop-up for the ogre", popupEl.open && names() === "👹Ogre" && document.getElementById("popup-body").textContent.includes(ENEMY_TYPES.ogre.about)); document.getElementById("close-popup").click(); shut();
  const shown = []; for (let i = 0; i < 6; i++) { startLevel(i); shown.push(popupEl.open ? names() : "-"); if (popupEl.open) shut(); } ok(`one pop-up per new enemy: ${shown}`, shown.join() === "-,🧝Archer,👺Goblin,-,-,🐲Dragon");
  startRun(); ok("only once per browser", !popupEl.open && readSaved(MET_KEY).length === 4); writeSaved(MET_KEY, "junk"); startRun(); ok("bad list ignored", popupEl.open && names() === "👹Ogre"); popupEl.close();
  localStorage.removeItem(MET_KEY); showHome(); continueEl.click(); ok("unread pop-up returns on continue", popupEl.open); shut(); ok("every enemy type is described", Object.values(ENEMY_TYPES).every((t) => t.about)); introduceEnemies = () => {};
  localStorage.clear(); records = loadRecords();

  // upgrade levels
  const own = (...ids) => { ownedUpgrades = ids; buildHero(); return hero; };
  ok("vampire levels", own("vampire").healOnKill === 5 && own("vampire", "vampire").healOnKill === 10 && own("vampire", "vampire", "vampire").healOnKill === 15);
  ok("boots and long shot stop at level 2", maxUpgradeLevel("boots") === 2 && maxUpgradeLevel("longShot") === 2 && own("boots", "boots").moveRange === 5 && own("longShot", "longShot").attacks.fireball.range === 7);
  ok("the epic blade adds 6 each time", own("epicBlade", "epicBlade", "blade").attack === 27);
  ok("cleave, steady and vitality levels", own("cleave", "cleave").attacks.whack.range === 2 && own("steady", "steady").attacks.whack.hitChance === 1 && own("vitality", "vitality").maxHealth === 130);
  ok("every upgrade level has a text", Object.keys(UPGRADES).every((id) => { for (let l = 1; l <= Math.min(maxUpgradeLevel(id), 5); l++) if (!upgradeText(id, l)) return false; return true; }));
  put([["ogre", 9, 1]], [9, 2], ["knockback", "knockback"]); rnd(0.1); btn("whack").click(); step(); ok("level 2 slam", health.ogre1 === 12);
  put([["ogre", 8, 1], ["ogre", 9, 3]], [9, 2], ["cleave", "cleave"]); rnd(0.1); btn("whack").click(); step(); ok("level 2 cleave reaches 2 tiles", health.ogre1 === 30 && health.ogre2 === 30); Math.random = REAL;
  const maxed = Object.keys(UPGRADES).flatMap((id) => Array(maxUpgradeLevel(id) === Infinity ? 0 : maxUpgradeLevel(id)).fill(id)); own(...maxed); ok("maxed upgrades are not offered", pickUpgradeChoices().sort().join() === "blade,epicBlade,vitality"); { const was = levelIndex; levelIndex = 5; ok("after a dragon, common ones fill in when the rest are maxed", pickUpgradeChoices().sort().join() === "blade,epicBlade,vitality"); levelIndex = was; }
  put([["ogre", 9, 1]], [9, 0], ["vampire"]); health.player = 50; outcome = "cleared"; upgradeChoices = ["vampire", "vitality", "blade"]; render(); ok("shows the next level", upgradesEl.children[0].textContent.includes("Vampire 2") && upgradesEl.children[0].textContent.includes("Heal 10"));
  chooseUpgrade("vitality"); ok("vitality adds health at once", health.player === 65 && hero.maxHealth === 115 && document.getElementById("player-card").textContent.includes("🧛"));

  // making levels
  localStorage.clear(); records = loadRecords(); pending = []; let oddLevels = [], kinds = new Set(), most = 0; startRun();
  for (let k = 0; k < 600; k++) { const i = k % 60; own(...Array(Math.floor(i / 3)).fill("blade"), ...Array(Math.floor(i / 3)).fill("vitality")); health = { player: 50 }; pending = []; startLevel(i);
    const foes = enemyIds(), types = level.enemies.map((e) => e.type); most = Math.max(most, foes.length); types.forEach((t) => kinds.add(t));
    const isBad = foes.length < 1 || foes.length > 10 || new Set(Object.values(position).map(key2)).size !== foes.length + 1 || rocks.length !== (level.river || level.bushes ? 5 : 8) || walkableTiles(P(9, 4)).length !== 100 - rocks.length - (level.river?.water.length ?? 0) || !level.river !== !(i >= 6 && (i < 12 || level.river)) || !level.bushes !== !(i >= 12 && (i < 18 || level.bushes)) || types.every((t) => t === "healer") || types.includes("dragon") !== ((i + 1) % 6 === 0) || Object.values(position).some((p) => rocks.some((r) => distance(r, p) <= 1)) || types.some((t) => i + 1 < (RUN.enemies[t]?.from ?? 0)) || (foes.length > 1 && estimateToll(level.enemies) > RUN.maxToll * hero.maxHealth) || Object.values(fighters).some((f) => ![f.maxHealth, f.attack].every(Number.isInteger));
    if (isBad) oddLevels.push(i + 1 + ":" + level.enemies.map((e) => e.type)); }
  ok(`600 levels are valid, up to ${most} enemies ${oddLevels.slice(0, 3)}`, oddLevels.length === 0 && kinds.size === 8 && most >= 7);
  let noDebut = 0; for (let k = 0; k < 200; k++) for (const [type, { from }] of Object.entries(RUN.enemies)) { own(); health = { player: 100 }; startLevel(from - 1); if (!fighters[`${type}1`]) noDebut++; } ok("each enemy appears on its first level", noDebut === 0);
  own(); startLevel(5); ok("no growth in the first chapter", enemyIds().every((id) => fighters[id].maxHealth === ENEMY_TYPES[id.replace(/\d/, "")].maxHealth));
  own("vampire", "vampire", "vitality"); pending = []; startLevel(12); ok("later enemies are stronger", enemyIds().every((id) => fighters[id].maxHealth === Math.round(ENEMY_TYPES[id.replace(/\d/, "")].maxHealth * (1 + 7 * RUN.healthGrowth))));
  was = snap(); const lvl = JSON.stringify(level); forget(); showHome(); ok("start page shows the run", document.getElementById("continue-details").textContent.startsWith("Level 13, ") && snap() === was && JSON.stringify(level) === lvl);
  continueEl.click(); enemyIds().forEach((e) => (health[e] = 0)); checkLevelOver(); ok("an ordinary level has no chapter pop-up", outcome === "cleared" && !pending.length && upgradesEl.children.length === 3); upgradesEl.children[0].click(); ok("to the next level", levelIndex === 13 && canPlayerAct() && records.bestLevel === 60);
  health.player = 0; checkLevelOver(); ok("summary later on", summaryEl.textContent.includes("Level reached14") && /🧛×[23]/u.test(summaryEl.textContent) && !resumeRun());
  const load = (old) => { writeSaved(PROGRESS_KEY, old); return JSON.stringify(loadRecords()); };
  ok("old records carry over", load({ bestLevel: 6, runsWon: 2 }) === '{"bestLevel":6,"dragonsDefeated":2}' && load({ bestLevel: 4, runsWon: 0, bestEndless: 17 }) === '{"bestLevel":17,"dragonsDefeated":0}' && load({ bestLevel: "x" }) === '{"bestLevel":1,"dragonsDefeated":0}' && load("junk") === '{"bestLevel":1,"dragonsDefeated":0}');
  localStorage.clear(); records = loadRecords();

  // every run starts at level 1
  pending = []; Math.random = REAL; startRun(); startLevel(5); enemyIds().forEach((e) => (health[e] = 0)); checkLevelOver(); pending = []; records.bestLevel = 13; showHome(); el("start").click(); ok("a run starts at level 1, however far you have been", levelIndex === 0 && canPlayerAct() && ownedUpgrades.length === 0);
  startLevel(12); health.player = 0; checkLevelOver(); ok("a later loss", summaryEl.textContent.includes("Level reached13") && restartEl.textContent === "Try again"); restartEl.click(); ok("trying again starts at level 1", levelIndex === 0 && canPlayerAct());
  startRun(); startTutorial(); health.player = 0; checkLevelOver(); restartEl.click(); ok("the tutorial retries itself", isTutorial && canPlayerAct() && hint === "move"); showHome();
  localStorage.clear(); records = loadRecords();

  // rivers: a straight one along row 5, with bridges at columns 2 and 7
  const straight = { bridges: [P(5, 2), P(5, 7)], water: Array.from({ length: 10 }, (_, c) => P(5, c)).filter((t) => ![2, 7].includes(t.col)) };
  const wet = (enemies, player, ups) => { put(enemies, player, ups); rocks = []; level.river = straight; updateTarget(); render(); };
  const canReach = (id, r, c) => includesTile(reachableTiles(id), P(r, c));
  wet([["ogre", 4, 4]], [6, 4]); ok("the hero can't walk on water or through it", !canReach("player", 5, 4) && !canReach("player", 4, 3) && at(5, 4).classList.contains("water") && at(5, 4).disabled); ok("attacks cross water", !btn("fireball").disabled);
  wet([["ogre", 0, 0]], [6, 2]); ok("but bridges can be crossed", canReach("player", 5, 2) && canReach("player", 4, 2) && at(5, 2).classList.contains("bridge"));
  wet(["ogre", "archer", "goblin", "healer", "crocodile", "dragon"].map((type, i) => [type, 4, [4, 5, 6, 8, 9, 3][i]]), [9, 9]); ok("only healers, crocodiles and dragons cross water", enemyIds().filter((id) => canReach(id, 5, position[id].col)).join() === "healer1,crocodile1,dragon1");
  wet([["ogre", 4, 5]], [6, 5]); rnd(0.1); endTurnEl.click(); mine(); ok("an ogre heads for a bridge", health.player === 100 && !isWater(position.ogre1) && distance(position.ogre1, P(5, 7)) <= 1);
  wet([["crocodile", 3, 5]], [6, 5]); ok("preview shows a bite from the water", includesTile(threatenedTiles("crocodile1"), P(6, 5))); rnd(0.1); endTurnEl.click(); mine(); ok("a crocodile bites from the water", sameTile(position.crocodile1, P(5, 5)) && health.player === 89);
  wet([["ogre", 6, 4], ["archer", 0, 0]], [7, 4], ["knockback", "vampire"]); health.player = 50; clickAt(6, 4); rnd(0.1); btn("whack").click(); step(); ok("knocked into the river: swept away, feeds vampire", !isAlive("ogre1") && health.player === 55 && runStats.damageDealt === 54);
  wet([["ogre", 6, 4]], [7, 4], ["knockback"]); rnd(0.1); btn("whack").click(); step(); ok("sweeping away the last enemy clears the level", outcome === "cleared");
  wet([["crocodile", 6, 4]], [7, 4], ["knockback"]); rnd(0.1); btn("whack").click(); step(); ok("swimmers are only pushed", sameTile(position.crocodile1, P(3, 4)) && health.crocodile1 === 12);
  wet([["ogre", 6, 2]], [7, 2], ["knockback"]); rnd(0.1); btn("whack").click(); step(); ok("pushed along a bridge", sameTile(position.ogre1, P(3, 2)) && health.ogre1 === 30);
  wet([["ogre", 6, 4], ["crocodile", 5, 4]], [7, 4], ["knockback"]); clickAt(6, 4); rnd(0.1); btn("whack").click(); step(); ok("slams into a swimmer instead", sameTile(position.ogre1, P(6, 4)) && health.ogre1 === 18);
  wet([["dragon", 0, 9]], [7, 4]); endTurnEl.click(); mine(); ok("water does not burn", fire.length > 0 && !fire.some(isWater)); round = 30; position.player = P(9, 9); let spreads = false; for (let k = 0; k < 40; k++) { fire = [P(6, 4)]; turn = "dragon1"; spreadFire(); spreads ||= includesTile(fire, P(4, 4)); } turn = "player"; ok("and stops the fire", !spreads && fire.length > 1);
  let gaps = 0, wide = 0; for (let k = 0; k < 400; k++) { pending = []; own(); health = { player: 100 }; startLevel(6); const { water, bridges } = level.river; rocks = []; level.river = { water: [...water, ...bridges], bridges: [] }; const extra = bridges.slice(2); wide += extra.length; if (Math.abs(bridges[0].col - bridges[1].col) < 4 || extra.length > 2 || extra.some((t) => bridges.slice(0, 2).filter((b) => distance(b, t) === 1 && b.row === t.row).length !== 1) || new Set(bridges.map((t) => t.col)).size !== bridges.length || bridges.some(({ row, col }) => [row - 1, row + 1].some((r) => includesTile([...water, ...bridges], P(r, col)))) || walkableTiles(P(9, 4)).some((t) => t.row < 3) || water.some((t) => t.row < 3 || t.row > 6)) gaps++; } ok("rivers have two bridges and no gaps", gaps === 0);
  ok(`some bridges are two wide: ${wide} of 800`, wide > 100 && wide < 400);
  levelIndex = 4; own(); let early = 0, late = 0; for (let k = 0; k < 200; k++) { levelIndex = 4; if (pickUpgradeChoices().includes("knockback")) early++; levelIndex = 5; if (pickUpgradeChoices().includes("knockback")) late++; } ok("knockback comes with the rivers", early === 0 && late > 20);
  // bushes: a patch of six around row 5, columns 4 to 6
  const patch = [P(5, 4), P(5, 5), P(5, 6), P(4, 4), P(4, 5), P(4, 6)];
  const leafy = (enemies, player, ups, bushes = patch) => { put(enemies, player, ups); rocks = []; level.bushes = bushes; heroSeenAt = position.player; targetId = null; startTurn("player"); };
  leafy([["ogre", 5, 5], ["archer", 0, 0]], [8, 5]); ok("an enemy in a bush is hidden from 3 tiles away", !isInSight("ogre1") && at(5, 5).firstChild.textContent === "🌿" && !at(5, 5).getAttribute("aria-label").includes("Ogre") && !at(5, 5).classList.contains("has-health") && targetId === "archer1");
  ok("and can't be selected or attacked", (selectTarget("ogre1"), targetId === "archer1") && playerAttacksOn("ogre1").length === 0 && !btn("fireball").textContent.includes("Rock"));
  position.player = P(7, 5); updateTarget(); render(); ok("but seen and attacked from 2 tiles away", isInSight("ogre1") && targetId === "ogre1" && !btn("fireball").disabled && at(5, 5).firstChild.textContent === "👹" && at(5, 5).classList.contains("target"));
  leafy([["ogre", 5, 5]], [8, 5]); ok("no target when nobody is in sight", targetId === null && targetCardEl.style.visibility === "hidden" && btn("fireball").disabled && btn("fireball").textContent.includes("No enemy in sight") && canPlayerAct());
  leafy([["ogre", 5, 5]], [9, 5], ["boots", "boots"]); hero.moveRange = 5; ok("a hidden enemy doesn't show in where you can move", includesTile(reachableTiles("player"), P(5, 5)) && !at(5, 5).disabled); at(5, 5).click(); while (movingIds.length) pending.shift()(); ok("walking into it stops in front of it", sameTile(position.player, P(6, 5)) && targetId === "ogre1" && canPlayerAct() && !btn("whack").disabled);
  leafy([["archer", 0, 4]], [5, 5]); ok("the hero in a bush can't be shot from afar", attacksReaching("archer1", P(1, 5), P(5, 5)).length === 0 && attacksReaching("archer1", P(3, 5), P(5, 5)).length === 1 && !includesTile(threatenedTiles("archer1"), P(5, 5)));
  leafy([["ogre", 0, 5]], [8, 5]); position.player = P(5, 5); heroSeenAt = P(6, 5); noticeHero(); ok("the enemies search the closest bush", isBush(heroSeenAt) && distance(heroSeenAt, P(6, 5)) === 1);
  heroSeenAt = P(9, 9); noticeHero(); ok("they don't know where the hero really is", !sameTile(heroSeenAt, P(9, 9)) && isBush(heroSeenAt)); 
  leafy([["ogre", 5, 1]], [5, 6]); heroSeenAt = P(4, 4); rnd(0.1); hero.attacks.fireball.range = 9; updateTarget(); render(); btn("fireball").click(); ok("attacking from a bush shows where the hero is", sameTile(heroSeenAt, P(5, 6)));
  leafy([["archer", 5, 0]], [5, 6]); reveal("player"); turn = "archer1"; const spot = chooseEnemyTile("archer1"); ok("but an archer has to come close", distance(spot, P(5, 6)) === 3); 
  leafy([["archer", 4, 5]], [8, 5]); rnd(0.1); position.archer1 = P(4, 5); performAttack("archer1", "arrow", ["player"], () => {}); pending.shift()(); render(); ok("an enemy that shoots from a bush shows where it is, but stays protected", at(4, 5).classList.contains("glimpsed") && at(4, 5).firstChild.textContent === "🧝" && at(4, 5).disabled && playerAttacksOn("archer1").length === 0);
  let was2 = revealedIds.join(); fighters.archer1.moveRange = 1; turn = "archer1"; moveFighter("archer1", reachableTiles("archer1")[1], () => {}); ok("until it moves", was2 === "archer1" && revealedIds.length === 0);
  leafy([["archer", 0, 4]], [9, 5]); rnd(0.1); turn = "archer1"; ok("archers shoot from inside a bush if they can", isBush(chooseEnemyTile("archer1")) === reachableTiles("archer1").some((t) => isBush(t) && attacksReaching("archer1", t, P(9, 5)).length));
  leafy([["dragon", 0, 0]], [8, 5]); position.player = P(5, 5); heroSeenAt = P(5, 5); turn = "dragon1"; spreadFire(); ok("bushes burn down", fire.length > 6 && level.bushes.length === 0 && at(5, 5) && !isBush(P(5, 5))); fire = []; ok("and don't grow back", !isBush(P(5, 5)));
  leafy([["ogre", 0, 5]], [5, 5]); fighters.ogre1.attacks.smash.range = 9; ok("some enemies could see into bushes", attacksReaching("ogre1", P(0, 5), P(5, 5)).length === 0 && ((fighters.ogre1.seesIntoBushes = true), attacksReaching("ogre1", P(0, 5), P(5, 5)).length === 1));
  leafy([["ogre", 0, 5]], [8, 5]); position.player = P(5, 5); heroSeenAt = P(4, 4); revealedIds = ["ogre1"]; saveRun(); const seenWas = JSON.stringify([heroSeenAt, revealedIds, level.bushes]); heroSeenAt = revealedIds = undefined; ok("what the enemies know is saved", resumeRun() && JSON.stringify([heroSeenAt, revealedIds, level.bushes]) === seenWas);
  leafy([["owl", 0, 5]], [5, 5]); ok("an owl sees into bushes from afar", attacksReaching("owl1", P(0, 5), P(5, 5)).length === 1 && includesTile(threatenedTiles("owl1"), P(5, 5))); rnd(0.1); endTurnEl.click(); mine(); ok("and hits the hero there", health.player === 92);
  leafy([["owl", 4, 5]], [8, 5]); ok("but can hide in one too", !isInSight("owl1"));
  leafy([["ogre", 5, 7]], [5, 6], ["ambush"]); ok("ambush: 1.5 times the damage from a bush", btn("fireball").textContent.includes("⚔️ 14") && btn("whack").textContent.includes("⚔️ 36")); rnd(0.1); btn("whack").click(); step(); ok("which it does", health.ogre1 === 18);
  leafy([["ogre", 8, 6]], [8, 5], ["ambush", "ambush"]); ok("but not outside", btn("whack").textContent.includes("⚔️ 24")); position.player = P(5, 5); render(); ok("ambush 2: twice the damage", btn("whack").textContent.includes("⚔️ 48"));
  { const was = levelIndex; own(); levelIndex = 10; let soon = rolls(300).flat().includes("ambush"); levelIndex = 11; ok("ambush comes with the bushes", !soon && rolls(300).flat().includes("ambush")); levelIndex = was; }
  // poison
  const bitten = () => { put([["spider", 9, 1], ["ogre", 0, 9]], [9, 0]); rocks = []; rnd(0.1); strike("spider1", fighters.spider1.attacks.bite, "player"); render(); };
  bitten(); ok("a spider's bite is weak, but poisons", health.player === 95 && poison.turns === 3 && playerCardEl.textContent.includes("☠️ 3") && playerCardEl.textContent.includes("👟 2") && reachableTiles("player").every((t) => t.steps <= 2));
  rnd(0.99); const after = []; for (let k = 0; k < 4; k++) { endTurnEl.click(); after.push(health.player); mine(); } ok(`poison hurts at the end of 3 turns: ${after}`, after.join() === "92,89,86,86" && poison === null && reachableTiles("player").some((t) => t.steps === 3));
  bitten(); endTurnEl.click(); mine(); rnd(0.1); strike("spider1", fighters.spider1.attacks.bite, "player"); ok("another bite only starts it again", poison.turns === 3 && poison.damage === 3);
  bitten(); saveRun(); poison = undefined; ok("poison is saved", resumeRun() && poison.turns === 3); pending = [];
  bitten(); health.player = 2; endTurnEl.click(); ok("poison can defeat the hero", outcome === "lost" && runStats.defeatedBy === "Spider's poison" && !summaryEl.hidden && turn === "over");
  bitten(); startLevel(1); ok("poison ends with the level", poison === null);
  // chain fireball
  const row = (cols, ups = ["chain"]) => { put(cols.map((c) => ["ogre", 5, c]), [5, 0], ups); rocks = []; clickAt(5, cols[0]); rnd(0.1); btn("fireball").click(); let n = 0; while (turn === "player" && n++ < 20) pending.shift()(); return enemyIds().map((id) => 54 - health[id]).join(); };
  ok("chain fireball bounces up to 2 tiles, enemy to enemy", row([3, 5, 7, 9]) === "9,9,9,9"); ok("but not 3 tiles", row([3, 5, 8]) === "9,9,0"); ok("and not without the upgrade", row([3, 5], []) === "9,0");
  put([["goblin", 5, 2], ["goblin", 5, 4]], [5, 0], ["chain"]); rocks = []; clickAt(5, 2); rnd(0.1); btn("fireball").click(); pending.shift()(); ok("it goes on after a kill", !isAlive("goblin1") && isAnimating && outcome === null); pending.shift()(); ok("and can clear the level", outcome === "cleared");
  put([["ogre", 5, 3], ["ogre", 5, 5]], [5, 0], ["chain"]); rocks = [P(5, 4)]; ok("rocks stop a bounce", chainFrom("ogre1", 2).join() === "ogre1");
  introduceEnemies = realIntro; writeSaved(MET_KEY, [...Object.keys(ENEMY_TYPES), "river"]); startLevel(12); ok("bushes are explained", popupEl.open && E$("popup-title").textContent === "New terrain" && popupEl.textContent.includes("Bushes")); popupEl.close(); introduceEnemies = () => {};
  let badBushes = 0, rivers = 0, loose = 0; for (let k = 0; k < 200; k++) { pending = []; own(); health = { player: 100 }; startLevel(12 + (k % 6)); const { bushes, river } = level; if (river) rivers++; const groups = []; for (const t of bushes) { const near = groups.filter((g) => g.some((o) => distance(o, t) === 1)); groups.splice(0, groups.length, ...groups.filter((g) => !near.includes(g)), [t, ...near.flat()]); } if (!river && (groups.length !== 3 || groups.some((g) => g.length !== 8))) loose++; if (bushes.length < 18 || rocks.length !== 5 || new Set(bushes.map(key2)).size !== bushes.length || bushes.some((t) => isRock(t) || livingFighterAt(t)) || walkableTiles(position.player).length !== 100 - rocks.length - (river?.water.length ?? 0)) badBushes++; } ok(`chapter 3 is a forest: ${badBushes} bad, ${rivers} of 200 with a river`, badBushes === 0 && rivers > 30 && rivers < 95); ok("bushes grow in three groups of eight", loose === 0);
  const later3 = new Set(); for (let k = 0; k < 200; k++) { pending = []; startLevel(20); const { bushes, river } = level; later3.add(`${Boolean(river)}${Boolean(bushes)}`); if (river && bushes?.some((t) => isWater(t) || isBridge(t))) badBushes++; } ok("later levels mix both", later3.size === 4 && badBushes === 0);
  introduceEnemies = realIntro; localStorage.clear(); writeSaved(MET_KEY, ["ogre", "archer", "goblin", "dragon"]); pending = []; startRun(); const chapter2 = []; for (let i = 6; i < 9; i++) { startLevel(i); chapter2.push(popupEl.open ? E$("popup-title").textContent + ":" + names() : "-"); if (popupEl.open) shut(); } ok(`chapter 2 brings one new thing at a time: ${chapter2}`, chapter2.join() === "New terrain:🌊River,New enemy:🐊Crocodile,New enemy:🧚Healer"); introduceEnemies = () => {};
  was = snap(); const riverWas = JSON.stringify(level); forget(); level = undefined; ok("the river is saved", resumeRun() && snap() === was && JSON.stringify(level) === riverWas && level.river.bridges.length >= 2);
  localStorage.clear(); records = loadRecords();

  // previews never miss a real threat, for every enemy type
  let missed = 0, checked = 0;
  for (let k = 0; k < 40; k++) for (const type of Object.keys(ENEMY_TYPES)) { put([[type, 0, 9], ["ogre", 0, 5]], [9, 4], [], false); pending = [];
    const free = shuffled(allTiles().filter((t) => !isRock(t))); position.player = free[0]; enemyIds().forEach((e, i) => (position[e] = free[i + 1]));
    const e = `${type}1`, real = reachableTiles(e).some((t) => attacksReaching(e, t, position.player).length); if (real) { checked++; if (!includesTile(threatenedTiles(e), position.player)) missed++; } }
  ok(`threat preview never misses (${checked} checked)`, missed === 0 && checked > 40);
} catch (e) { ok("exception " + e.stack, false); }
document.body.innerHTML = "<pre>RESULT\n" + out.join("\n") + "\nEND</pre>";
