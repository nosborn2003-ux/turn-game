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
  localStorage.clear(); records = loadRecords(); settings = loadSettings(); pending = []; startRun();
  // setup
  ok("starts at level 1", levelIndex === 0 && turn === "player" && !attacksEl.hidden && upgradesEl.hidden && restartEl.hidden);

  // basics
  put([["ogre", 9, 5]], [9, 0]); ok("quick only at 5", !btn("quick").disabled && btn("heavy").disabled);
  rnd(0.1); btn("quick").click(); ok("locked while animating", isAnimating && btn("quick").disabled && endTurnEl.disabled);
  btn("quick").click(); endTurnEl.click(); playerMove(P(8, 0)); ok("no double action", pending.length === 1 && position.player.row === 9);
  step(); ok("9 damage, then ogre", health.ogre1 === 45 && turn === "ogre1");
  put([["ogre", 9, 1]], [9, 0]); rnd(0.8); btn("heavy").click(); step(); ok("heavy misses", health.ogre1 === 54);
  put([["archer", 4, 5]], [4, 3]); ok("rock blocks shot", btn("quick").disabled && btn("quick").textContent.includes("Rock in the way"));
  put([["ogre", 9, 4], ["archer", 9, 0]], [9, 2]); clickAt(9, 0); ok("click selects target, no move", targetId === "archer1" && !hasMoved);
  clickAt(8, 2); ok("move then attack", hasMoved && turn === "player" && position.player.row === 8); clickAt(7, 2); ok("one move per turn", position.player.row === 8);

  // enemies
  put([["ogre", 9, 1]], [9, 0]); rnd(0.1); endTurnEl.click(); mine(); ok("ogre hits 15", health.player === 85);
  put([["ogre", 0, 0], ["healer", 0, 2]], [9, 9]); health.ogre1 = 30; endTurnEl.click(); mine(); ok("healer mends ogre 6", health.ogre1 === 36 && health.player === 100);
  put([["ogre", 0, 0], ["healer", 9, 4]], [9, 0]); rnd(0.1); endTurnEl.click(); until(() => turn === "healer1"); mine(); ok("healer attacks if nobody is hurt", health.player < 100);
  put([["goblin", 5, 0], ["goblin", 9, 6]], [9, 0]); rnd(0.1); endTurnEl.click(); mine(); ok("goblins close in and stab", health.player === 92 || health.player === 84);
  ok("goblins numbered, share a card", fighters.goblin2.name === "Goblin 2" && enemyCardsEl.children.length === 1 && enemyCardsEl.querySelectorAll(".unit").length === 2);

  // dragon
  put([["dragon", 0, 9]], [9, 3]); endTurnEl.click(); mine();
  ok("fire marked around hero, nothing burned yet", fire && fire.tiles.length === 9 && fire.tiles.every((t) => distance(t, P(9, 3)) <= 2 && !isRock(t)) && at(9, 2).textContent === "🔥" && health.player === 100 && scorched.length === 0);
  endTurnEl.click(); mine(); ok("blast does 30 if you stay, not scorch as well", health.player === 70 && scorched.length === 9);
  ok("spread is marked in advance, next to scorched ground", fire.tiles.length === 15 && fire.tiles.slice(9).every((t) => !includesTile(scorched, t) && scorched.some((s) => distance(s, t) === 1)));
  put([["dragon", 0, 9]], [9, 3]); endTurnEl.click(); mine(); clickAt(9, 6); mine(); ok("dodging works, ground scorched", health.player === 100 && scorched.length === 9 && at(9, 2).classList.contains("scorched"));
  fire = null; position.player = P(9, 3); hasMoved = true; endTurnEl.click(); mine(); ok("scorched ground does 20", health.player === 80);
  put([["dragon", 0, 9]], [9, 3]); scorched = Array.from({ length: 10 }, (_, c) => P(3, c)); round = 5; endTurnEl.click(); mine(); ok("fire spreads faster in later rounds", fire.tiles.length === 9 + 4 + 4 * 2);
  put([["dragon", 9, 5, { maxHealth: 5 }], ["goblin", 0, 0]], [9, 3]); fire = { ownerId: "dragon1", tiles: [P(9, 3)] }; scorched = [P(9, 2)]; clickAt(9, 5); rnd(0.1); btn("quick").click(); step(); ok("fire and scorching end with the dragon", fire === null && scorched.length === 0 && turn !== "over");
  put([["dragon", 0, 9]], [9, 3]); health.player = 20; fire = { ownerId: "dragon1", tiles: [P(9, 3)] }; endTurnEl.click(); until(() => turn === "over"); ok("fire can defeat you", outcome === "lost" && !pending.length);
  put([["dragon", 0, 9]], [9, 3]); health.player = 10; scorched = [P(9, 3)]; endTurnEl.click(); until(() => turn === "over"); ok("scorched ground can defeat you", outcome === "lost" && !pending.length);
  let trapped = 0; for (let k = 0; k < 400; k++) { put([["dragon", 0, 9]], [9, 4], [], false); const free = allTiles().filter((t) => !isRock(t) && distance(t, position.dragon1) > 2); position.player = free[Math.floor(REAL() * free.length)];
    if (reachableTiles("player").every((t) => distance(t, position.player) <= 2)) trapped++; pending = []; }
  ok(`first blast always escapable (${trapped}/400 trapped)`, trapped < 8);

  // upgrades
  put([["goblin", 9, 1], ["goblin", 0, 9]], [9, 0], ["vampire"]); health.player = 50; rnd(0.1); btn("quick").click(); step(); ok("vampire heals 5 on adjacent kill", health.player === 55 && health.goblin1 === 0);
  put([["goblin", 9, 3], ["goblin", 0, 9]], [9, 0], ["vampire"]); health.player = 50; rnd(0.1); btn("quick").click(); step(); ok("no vampire heal from afar", health.player === 50 && health.goblin1 === 0);
  put([["goblin", 9, 1], ["goblin", 0, 9]], [9, 0], ["vampire"]); health.player = 97; rnd(0.1); btn("quick").click(); step(); ok("healing capped at max", health.player === 100);
  put([["goblin", 9, 3], ["goblin", 0, 9]], [9, 0], ["vampire", "leap"]); health.player = 50; rnd(0.1); btn("leap").click(); walk(); step(); ok("leap kill counts as adjacent", health.player === 55);
  put([["ogre", 9, 3]], [9, 2], ["knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("knockback 3 tiles, no slam", sameTile(position.ogre1, P(9, 6)) && health.ogre1 === 30);
  put([["ogre", 8, 5]], [9, 5], ["knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("slam into rock after 2 tiles", sameTile(position.ogre1, P(6, 5)) && health.ogre1 === 18);
  put([["ogre", 6, 5]], [7, 5], ["knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("slam when already against rock", sameTile(position.ogre1, P(6, 5)) && health.ogre1 === 18);
  put([["ogre", 9, 8], ["archer", 9, 9]], [9, 7], ["knockback"]); rnd(0.1); clickAt(9, 8); btn("heavy").click(); step(); ok("slam into another fighter hurts only the pushed one", sameTile(position.ogre1, P(9, 8)) && health.ogre1 === 18 && health.archer1 === 18);
  put([["ogre", 9, 1]], [9, 2], ["knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("slam into edge", sameTile(position.ogre1, P(9, 0)) && health.ogre1 === 18);
  put([["ogre", 9, 1]], [9, 2], ["knockback", "vampire"]); health.ogre1 = 30; health.player = 50; rnd(0.1); btn("heavy").click(); step(); ok("slam kill wins the level and feeds vampire", turn === "over" && outcome === "cleared" && health.player === 85 && !pending.length);
  put([["ogre", 9, 1]], [9, 2], ["knockback"]); rnd(0.9); btn("heavy").click(); step(); ok("a miss does not push", sameTile(position.ogre1, P(9, 1)) && health.ogre1 === 54);
  put([["ogre", 9, 1], ["ogre", 9, 3], ["archer", 0, 0]], [9, 2], ["cleave"]); rnd(0.1); btn("heavy").click(); step(); ok("cleave hits both neighbours only", health.ogre1 === 30 && health.ogre2 === 30 && health.archer1 === 18);
  put([["ogre", 9, 1], ["ogre", 9, 3]], [9, 2], ["cleave", "knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("cleave + knockback", sameTile(position.ogre1, P(9, 0)) && sameTile(position.ogre2, P(9, 6)));
  put([["ogre", 9, 6]], [9, 2], ["leap"]); ok("leap button", btn("leap") && !btn("leap").disabled); rnd(0.1); btn("leap").click(); walk(); ok("lands next to target", sameTile(position.player, P(9, 5))); step(); ok("leap 24 damage", health.ogre1 === 30);
  mine(); ok("leap cooling down", btn("leap").textContent.includes("Ready in 2 turns") && btn("leap").disabled); endTurnEl.click(); mine(); ok("ready in 1", cooldowns.leap === 1); endTurnEl.click(); mine(); ok("leap ready third turn", !btn("leap").disabled);
  put([["ogre", 9, 3]], [9, 2], ["leap"]); rnd(0.1); btn("leap").click(); walk(); step(); ok("leap when adjacent stays put", sameTile(position.player, P(9, 2)) && health.ogre1 === 30);
  put([["archer", 4, 5]], [4, 3], ["leap"]); ok("leap goes over rocks", !btn("leap").disabled && btn("quick").disabled);
  put([["archer", 9, 9], ["ogre", 8, 9], ["ogre", 9, 8]], [9, 5], ["leap"]); clickAt(9, 9); ok("no room to land", targetId === "archer1" ? btn("leap").textContent.includes("No room") : false);
  put([["ogre", 9, 9]], [9, 0], ["blade", "boots", "longShot", "steady"]); ok("stat upgrades", btn("quick").textContent.includes("⚔️ 11🎯 100%🏹 6") && btn("heavy").textContent.includes("⚔️ 30🎯 90%") && hero.moveRange === 4 && upgradeText("steady", 2).includes("never misses"));
  ok("base hero unchanged by upgrades", HERO.attack === 12 && HERO.moveRange === 3 && !HERO.attacks.leap && !HERO.attacks.heavy.push && HERO.attacks.heavy.hitChance === 0.75);

  // whole run, by clearing levels
  localStorage.clear(); records = loadRecords(); pending = []; Math.random = REAL; startRun();
  const clear = () => { const ids = enemyIds(); ids.slice(1).forEach((i) => (health[i] = 0)); health[ids[0]] = 1; position[ids[0]] = P(9, 6); rocks = []; updateTarget(); render(); btn("quick").click(); step(); };
  health.player = 40; clear(); ok("level cleared, healed 30, 3 choices", outcome === "cleared" && health.player === 70 && upgradesEl.children.length === 3 && !upgradesEl.hidden && attacksEl.hidden && restartEl.hidden && !pending.length);
  let special = 0; for (let k = 0; k < 200; k++) { const c = pickUpgradeChoices(); if (c.length === 3 && new Set(c).size === 3 && c.some((i) => UPGRADES[i].special)) special++; } ok("choices distinct, always one special", special === 200);
  upgradesEl.children[0].click(); ok("next level keeps health and upgrade", levelIndex === 1 && health.player === 70 + hero.maxHealth - 100 && ownedUpgrades.length === 1 && playerCardEl.textContent.includes("Upgrades") && records.bestLevel === 2 && !!fighters.archer1);
  while (levelIndex < 5) { clear(); upgradesEl.children[0].click(); }
  ok("reaches the dragon", fighters.dragon1 && progressEl.textContent === "Level 6 · Best 6 · 🐲 0"); ownedUpgrades = ["vitality"]; buildHero(); fighters.player = hero; buildAttackButtons(); health.player = 12; clear(); 
  ok("dragon ends the chapter: full health, three special choices", outcome === "cleared" && health.player === 115 && upgradeChoices.length === 3 && upgradeChoices.every((id) => UPGRADES[id].special) && statusEl.textContent.includes("Dragon defeated") && summaryEl.hidden && restartEl.hidden && records.dragonsDefeated === 1);
  while (pending.length) pending.shift()(); const chapterText = popupEl.textContent; ok("chapter pop-up with the run so far", popupEl.open && chapterText.includes("Chapter 1 complete") && chapterText.includes("Dragons defeated1") && chapterText.includes("Level reached6")); popupEl.close();
  ok("records saved", JSON.stringify(loadRecords()) === '{"bestLevel":7,"dragonsDefeated":1}' && resumeRun() && outcome === "cleared" && upgradeChoices.length === 3);
  upgradesEl.children[0].click(); ok("the run goes on", levelIndex === 6 && canPlayerAct() && !fighters.dragon1 && progressEl.textContent === "Level 7 · Best 7 · 🐲 1");
  startRun(); ok("new run resets", levelIndex === 0 && health.player === 100 && ownedUpgrades.length === 0 && hero.attack === 12 && !btn("leap"));
  health.player = 0; checkLevelOver(); ok("loss offers retry", outcome === "lost" && restartEl.textContent === "Try again" && statusEl.textContent === "Defeated on level 1"); localStorage.clear();

  // tutorial
  localStorage.clear(); records = loadRecords(); settings = loadSettings(); pending = []; Math.random = REAL;
  const E$ = (i) => document.getElementById(i), look = (id) => { tileElement(position[id]).focus({ focusVisible: true }); renderPreviews(); };
  showHome(); ok("newcomers are pointed to the tutorial", !E$("start-tutorial").classList.contains("quiet") && E$("start").classList.contains("quiet"));
  startRun(); ok("a run has no tutorial", tutorialEl.hidden && !statusEl.hidden); clickAt(9, 3); if (canPlayerAct()) endTurnEl.click(); mine();
  const savedRun = localStorage.getItem(RUN_KEY), savedRecords = localStorage.getItem(PROGRESS_KEY), untouched = () => localStorage.getItem(RUN_KEY) === savedRun && localStorage.getItem(PROGRESS_KEY) === savedRecords;
  showHome(); E$("start-tutorial").click();
  ok("tutorial starts its own fight", isTutorial && hint === "move" && !tutorialEl.hidden && statusEl.hidden && health.ogre1 === 33 && rocks.length === 5 && progressEl.textContent === "Tutorial 1/2" && fighters.ogre1.attack === 10);
  const flush = () => { let n = 0; while (pending.length && n++ < 60) pending.shift()(); }, pop = (id) => { flush(); const good = popupEl.open && hint === id && E$("popup-title").textContent === HINTS[id].title && tutorialTextEl.textContent === HINTS[id].task && canPlayerAct() !== (id === "upgrade"); E$("close-popup").click(); return good; };
  ok("pop-up 1 move", pop("move") && !popupEl.open); look("ogre1"); ok("looking early changes nothing", !isLooking); render(); flush(); ok("each pop-up shows once", !popupEl.open);
  rnd(0.1); clickAt(7, 4); ok("pop-up 2 attack", pop("attack")); btn("quick").click(); mine(); ok("pop-up 3 look", pop("threat") && !hasLooked);
  look("ogre1"); ok("time to look first", isLooking && !hasLooked && !popupEl.open); ok("pop-up 4 heavy blow", pop("heavy"));
  btn("heavy").click(); until(() => turn === "over"); ok("pop-up 5 upgrade", pop("upgrade") && upgradesEl.children.length === 3 && upgradeChoices.join() === "boots,longShot,leap");
  upgradesEl.children[2].click(); ok("pop-up 6 archer, with the upgrade", pop("archer") && levelIndex === 1 && !!btn("leap") && rocks.length === 5);
  const orange = threatenedTiles("archer1"); const rk = rocks; rocks = []; const openOrange = threatenedTiles("archer1"); rocks = rk;
  ok("rocks shield the start", !includesTile(orange, position.player) && includesTile(openOrange, position.player));
  look("archer1"); ok("pop-up 7 end turn", pop("endTurn")); endTurnEl.click(); mine(); const hpT = health.player; flush(); ok("the archer could not shoot, next: " + hint, hpT === 100 && ["goblin", "wait"].includes(hint) && popupEl.open); E$("close-popup").click();
  if (hint === "wait") { endTurnEl.click(); mine(); flush(); E$("close-popup").click(); } ok("goblin is in range by turn 3", hint === "goblin"); selectTarget("goblin1"); btn("quick").click(); mine(); ok("pop-up for the archer", pop("chase"));
  health.archer1 = 0; checkLevelOver(); render(); ok("tutorial complete", outcome === "won" && tutorialEl.hidden && statusEl.textContent.includes("complete") && (flush(), popupEl.open) && E$("popup-title").textContent.includes("complete") && E$("close-popup").textContent === "Back to start page" && restartEl.hidden && !leaveEl.hidden && !leaveEl.classList.contains("quiet") && summaryEl.hidden && records.dragonsDefeated === 0);
  ok("tutorial leaves the run and records alone", untouched()); popupEl.close(); popupEl.dispatchEvent(new Event("close")); ok("closing the last pop-up goes to the start page", !E$("home").hidden && !isTutorial && !continueEl.hidden); continueEl.click(); ok("the real run continues", !isTutorial && tutorialEl.hidden && fighters.ogre1.maxHealth === 54 && leaveEl.hidden);
  showHome(); startTutorial(); health.player = 0; checkLevelOver(); ok("losing the tutorial", statusEl.textContent.includes("practice") && !restartEl.hidden && untouched()); restartEl.click(); ok("try again restarts the tutorial", isTutorial && levelIndex === 0 && canPlayerAct());
  endTurnEl.click(); E$("restart-run").click(); ok("menu restarts the tutorial", isTutorial && round === 1); E$("leave-tutorial").click(); ok("leave tutorial", !isTutorial && !E$("home").hidden && !continueEl.hidden);
  clearSavedRun(); showHome(); ok("afterwards a new run stands out", !E$("start").classList.contains("quiet") && E$("start-tutorial").classList.contains("quiet")); settings = loadSettings(); records = loadRecords(); Math.random = REAL;

  // summary
  pending = []; Math.random = REAL; startRun(); rocks = []; position.player = P(9, 0); position.ogre1 = P(9, 1); updateTarget(); render(); rnd(0.1); btn("quick").click(); mine();
  ok("no summary mid-run", summaryEl.hidden && runStats.damageDealt === 9 && runStats.damageTaken === 15 && runStats.turns === 2);
  health.player = 5; endTurnEl.click(); until(() => turn === "over"); const sum = summaryEl.textContent;
  ok("summary after a loss", !summaryEl.hidden && sum.includes("Level reached1 (Ogre)") && sum.includes("Dragons defeated0") && sum.includes("Ogre's Club Smash") && sum.includes("9 dealt, 20 taken") && sum.includes("None") && !restartEl.hidden);
  put([["dragon", 0, 9]], [9, 3]); health.player = 5; scorched = [P(9, 3)]; endTurnEl.click(); until(() => turn === "over"); ok("scorched ground named as cause", runStats.defeatedBy === "Scorched ground");
  put([["dragon", 0, 9]], [9, 3]); health.player = 5; fire = { ownerId: "dragon1", tiles: [P(9, 3)] }; endTurnEl.click(); until(() => turn === "over"); ok("fire named as cause", runStats.defeatedBy === "Dragon's Fire Blast");
  Math.random = REAL; pending = []; startRun(); ok("new run resets stats", runStats.turns === 1 && runStats.damageTaken === 0 && runStats.kills === 0 && summaryEl.hidden);
  ok("target card describes the target", targetCardEl.textContent.includes("Ogre") && targetCardEl.querySelectorAll(".detail").length === 1 && tileElement(position.ogre1).classList.contains("has-health"));
  localStorage.clear();

  // saving
  const snap = () => JSON.stringify([hero, ownedUpgrades, levelIndex, fighters, health, position, rocks, fire, scorched, cooldowns, round, turn, outcome, upgradeChoices, buildChoices, wasHurt, targetId, runStats]);
  const forget = () => { hero = fighters = health = position = rocks = fire = scorched = cooldowns = round = turn = outcome = upgradeChoices = buildChoices = wasHurt = targetId = runStats = ownedUpgrades = levelIndex = undefined; pending = []; };
  Math.random = REAL; startRun(); ["leap", "blade", "steady"].forEach((u) => ownedUpgrades.push(u)); buildHero(); startLevel(5); pending = []; clickAt(9, 3); if (canPlayerAct()) endTurnEl.click(); mine();
  let was = snap(); forget(); ok("resumes mid-fight exactly", resumeRun() && snap() === was && fire !== null && canPlayerAct() && !!btn("leap"));
  const hp0 = health.player; endTurnEl.click(); mine(); ok("resumed fight plays on", turn === "player" || outcome === "lost");
  startRun(); rocks = []; health.ogre1 = 1; position.ogre1 = P(9, 6); updateTarget(); render(); rnd(0.1); btn("quick").click(); step();
  was = snap(); forget(); ok("resumes at the upgrade choice", resumeRun() && snap() === was && outcome === "cleared" && upgradesEl.children.length === 3); Math.random = REAL; upgradesEl.children[0].click(); ok("and continues from it", levelIndex === 1 && turn === "player");
  health.player = 0; checkLevelOver(); ok("a lost run is not resumed", !resumeRun());
  startRun(); const good = readSaved(RUN_KEY); for (const [name, value] of [["older version", { ...good, version: 0 }], ["changed level", { ...good, health: { player: 5, wolf1: 3 } }], ["missing parts", { version: RUN_VERSION }], ["unknown upgrade", { ...good, ownedUpgrades: ["nope"] }]]) { writeSaved(RUN_KEY, value); ok(`bad save ignored: ${name}`, resumeRun() === false); }
  localStorage.setItem(RUN_KEY, "{junk"); ok("bad save ignored: junk", resumeRun() === false);

  // healing and settings
  startRun(); writeSaved(RUN_KEY, { ...readSaved(RUN_KEY), difficulty: "hard" }); ok("a run saved with a difficulty continues", resumeRun() && fighters.ogre1.attack === 10);
  writeSaved(SETTINGS_KEY, { sound: true, fastEnemies: false, difficulty: "hard" }); ok("old settings load", JSON.stringify(loadSettings()) === '{"sound":true,"fastEnemies":false}'); localStorage.removeItem(SETTINGS_KEY);
  health.player = 20; enemyIds().forEach((e) => (health[e] = 0)); checkLevelOver(); ok("heals 30%", health.player === 50);
  startRun(); settings.fastEnemies = true; const mineMs = paced(100); turn = "ogre1"; ok("only enemy turns are sped up", mineMs === 100 && Math.round(paced(100)) === 35); settings.fastEnemies = false; ok("normal pace", paced(100) === 100);
  let played = []; const ps = playSound; playSound = (n) => played.push(n); put([["ogre", 9, 1]], [9, 0]); rnd(0.1); btn("quick").click(); step(); ok("silent by default", played.length === 0 && loadSettings().sound === false);
  settings.sound = true; mine(); ok("sounds when on", played.join() === "hurt"); settings.sound = false; playSound = ps; for (const n of Object.keys(SOUNDS)) playSound(n); ok("every sound can be made", true);
  localStorage.clear(); records = loadRecords(); settings = loadSettings();

  // start page, restart and quit
  const el = (i) => document.getElementById(i), drain = () => { let n = 0; while (pending.length && n++ < 500) pending.shift()(); };
  localStorage.clear(); records = loadRecords(); settings = loadSettings(); pending = []; Math.random = REAL; showHome();
  ok("start page without a run", !el("home").hidden && el("game").hidden && continueEl.hidden && el("replace-note").hidden);
  el("start").click(); ok("start page starts a run", !el("game").hidden && el("home").hidden && levelIndex === 0 && canPlayerAct());
  clickAt(9, 3); if (canPlayerAct()) endTurnEl.click(); mine(); was = snap(); el("quit-run").click();
  ok("quit keeps the run", el("game").hidden && !continueEl.hidden && el("continue-details").textContent.startsWith("Level 1, "));
  continueEl.click(); ok("continue brings it back", snap() === was && !el("game").hidden && canPlayerAct()); el("restart-run").click(); ok("restart starts over", round === 1 && levelIndex === 0 && runStats.turns === 1);
  for (const [name, act] of [["restart", () => el("restart-run").click()], ["quit", () => el("quit-run").click()]]) for (let k = 0; k < 12; k++) {
    pending = []; startRun(); startLevel(k % 6); endTurnEl.click(); for (let i = 0; i < k && pending.length && turn !== "player"; i++) pending.shift()();
    act(); const before = snap(); drain(); if (snap() !== before || !canPlayerAct() || movingIds.length) { ok(`${name} during an enemy turn, case ${k}`, false); } }
  ok("restart and quit during enemy turns leave nothing behind", true);
  startRun(); health.player = 0; checkLevelOver(); ok("after a loss both buttons show", !leaveEl.hidden && !restartEl.hidden && el("quit-note").hidden); leaveEl.click(); ok("nothing to continue after a loss", continueEl.hidden && !el("home").hidden);
  const boxes = [...document.querySelectorAll("[data-setting=fastEnemies]")]; boxes[0].click(); ok("settings match in both places", boxes.length === 2 && boxes[1].checked && loadSettings().fastEnemies); boxes[1].click(); ok("and back", !boxes[0].checked && !settings.fastEnemies);
  localStorage.clear(); records = loadRecords(); settings = loadSettings();

  // enemy pop-ups
  introduceEnemies = realIntro; const shut = () => { popupEl.close(); popupEl.dispatchEvent(new Event("close")); }, names = () => [...document.querySelectorAll("#popup-body dt")].map((d) => d.textContent).join();
  localStorage.clear(); records = loadRecords(); settings = loadSettings(); pending = []; Math.random = REAL;
  startTutorial(); ok("no pop-ups in the tutorial", !popupEl.open); startRun(); ok("pop-up for the ogre", popupEl.open && names() === "👹Ogre" && document.getElementById("popup-body").textContent.includes(ENEMY_TYPES.ogre.about)); document.getElementById("close-popup").click(); shut();
  const shown = []; for (let i = 0; i < 6; i++) { startLevel(i); shown.push(popupEl.open ? names() : "-"); if (popupEl.open) shut(); } ok(`one pop-up per new enemy: ${shown}`, shown.join() === "-,🧝Archer,👺Goblin,-,-,🐲Dragon");
  startRun(); ok("only once per browser", !popupEl.open && readSaved(MET_KEY).length === 4); writeSaved(MET_KEY, "junk"); startRun(); ok("bad list ignored", popupEl.open && names() === "👹Ogre"); popupEl.close();
  localStorage.removeItem(MET_KEY); showHome(); continueEl.click(); ok("unread pop-up returns on continue", popupEl.open); shut(); ok("every enemy type is described", Object.values(ENEMY_TYPES).every((t) => t.about)); introduceEnemies = () => {};
  localStorage.clear(); records = loadRecords(); settings = loadSettings();

  // upgrade levels
  const own = (...ids) => { ownedUpgrades = ids; buildHero(); return hero; };
  ok("vampire levels", own("vampire").healOnKill === 5 && own("vampire", "vampire").healOnKill === 10 && own("vampire", "vampire", "vampire").healOnKill === 15);
  ok("leap levels", own("leap").attacks.leap.range === 4 && own("leap", "leap").attacks.leap.range === 6 && own("leap", "leap").attacks.leap.cooldown === 3 && own("leap", "leap", "leap").attacks.leap.cooldown === 2 && own("leap", "leap").attacks.leap.multiplier === 2 && own("leap", "leap", "leap").attacks.leap.multiplier === 2.5);
  ok("cleave, steady and vitality levels", own("cleave", "cleave").attacks.heavy.range === 2 && own("steady", "steady").attacks.heavy.hitChance === 1 && own("vitality", "vitality").maxHealth === 130);
  ok("every upgrade level has a text", Object.keys(UPGRADES).every((id) => { for (let l = 1; l <= Math.min(maxUpgradeLevel(id), 5); l++) if (!upgradeText(id, l)) return false; return true; }));
  put([["ogre", 9, 1]], [9, 2], ["knockback", "knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("level 2 slam", health.ogre1 === 12);
  put([["ogre", 8, 1], ["ogre", 9, 3]], [9, 2], ["cleave", "cleave"]); rnd(0.1); btn("heavy").click(); step(); ok("level 2 cleave reaches 2 tiles", health.ogre1 === 30 && health.ogre2 === 30); Math.random = REAL;
  const maxed = Object.keys(UPGRADES).flatMap((id) => Array(maxUpgradeLevel(id) === Infinity ? 0 : maxUpgradeLevel(id)).fill(id)); own(...maxed); ok("maxed upgrades are not offered", pickUpgradeChoices().sort().join() === "blade,vitality");
  put([["ogre", 9, 1]], [9, 0], ["vampire"]); health.player = 50; outcome = "cleared"; upgradeChoices = ["vampire", "vitality", "blade"]; render(); ok("shows the next level", upgradesEl.children[0].textContent.includes("Vampire 2") && upgradesEl.children[0].textContent.includes("Heal 10"));
  chooseUpgrade("vitality"); ok("vitality adds health at once", health.player === 65 && hero.maxHealth === 115 && document.getElementById("player-card").textContent.includes("🧛"));

  // ambush
  put([["ogre", 9, 1]], [9, 0], ["ambush"]); ok("ambush is ready while unhurt", btn("heavy").textContent.includes("36") && btn("heavy").textContent.includes("Ambush ready") && !btn("quick").textContent.includes("Ambush")); rnd(0.1); btn("heavy").click(); step(); ok("and does 50% more", health.ogre1 === 18);
  mine(); ok("being hurt spoils it", health.player === 85 && wasHurt && btn("heavy").textContent.includes("24") && !btn("heavy").textContent.includes("Ambush")); was = snap(); forget(); ok("which is saved", resumeRun() && snap() === was && wasHurt);
  position.ogre1 = P(0, 9); endTurnEl.click(); mine(); ok("a turn without damage brings it back", !wasHurt);
  put([["ogre", 9, 1], ["ogre", 8, 0]], [9, 0], ["ambush", "ambush", "cleave"]); rnd(0.1); btn("heavy").click(); step(); ok("level 2 doubles it, for every enemy hit", health.ogre1 === 6 && health.ogre2 === 6);

  // slip away
  put([["goblin", 9, 5], ["ogre", 0, 0]], [9, 4], ["slipAway"]); clickAt(9, 3); position.ogre1 = P(0, 9); rnd(0.1); clickAt(9, 5); btn("quick").click(); step(); ok("slip away after a kill, even after moving", turn === "player" && isSlipping && reachableTiles("player").every((t) => t.steps <= 3) && btn("quick").disabled && btn("heavy").disabled && !endTurnEl.disabled && statusEl.textContent.includes("Slip away") && at(9, 0).classList.contains("reachable") && !at(5, 3).classList.contains("reachable"));
  clickAt(9, 1); ok("then the turn ends", sameTile(position.player, P(9, 1)) && turn === "ogre1" && !isSlipping); mine(); ok("and the next one is normal", !hasMoved && reachableTiles("player").some((t) => t.steps === 3));
  put([["goblin", 9, 5], ["ogre", 0, 0]], [9, 4], ["slipAway", "slipAway"]); rnd(0.1); clickAt(9, 5); btn("quick").click(); step(); ok("level 2 goes further", reachableTiles("player").some((t) => t.steps === 5)); endTurnEl.click(); ok("you can also stay", turn === "ogre1" && sameTile(position.player, P(9, 4)));
  put([["ogre", 9, 5]], [9, 4], ["slipAway"]); rnd(0.1); btn("quick").click(); step(); ok("not without a kill", turn === "ogre1");
  put([["goblin", 9, 5], ["ogre", 0, 0]], [9, 4]); rnd(0.1); clickAt(9, 5); btn("quick").click(); step(); ok("nor without the upgrade", turn === "ogre1");
  put([["goblin", 9, 5]], [9, 4], ["slipAway"]); rnd(0.1); btn("quick").click(); step(); ok("the last kill just clears the level", outcome === "cleared" && !isSlipping); Math.random = REAL;

  // chain lightning
  const hp = () => enemyIds().map((id) => fighters[id].maxHealth - health[id]).join();
  put([["ogre", 9, 4], ["ogre", 9, 6], ["ogre", 9, 8], ["ogre", 0, 0]], [9, 0], ["chain"]); clickAt(9, 4); ok("shows where lightning jumps", at(9, 6).classList.contains("chained") && !at(9, 8).classList.contains("chained") && !at(9, 4).classList.contains("chained")); rnd(0.1); btn("quick").click(); step(); ok("lightning jumps to one more", hp() === "9,9,0,0");
  put([["ogre", 9, 4], ["ogre", 9, 6], ["ogre", 9, 9], ["ogre", 0, 0]], [9, 0], ["chain", "chain"]); clickAt(9, 4); rnd(0.1); btn("quick").click(); step(); ok("level 2: twice, and further", hp() === "9,9,9,0");
  put([["ogre", 6, 4], ["ogre", 6, 6], ["ogre", 9, 9]], [9, 4], ["chain"]); rocks = [P(6, 5)]; clickAt(6, 4); rnd(0.1); btn("quick").click(); step(); ok("rocks stop it", hp() === "9,0,0");
  put([["ogre", 9, 1], ["ogre", 9, 3]], [9, 0], ["chain"]); clickAt(9, 1); rnd(0.1); btn("heavy").click(); step(); ok("only Quick Strike jumps", hp() === "24,0"); Math.random = REAL;

  // making levels
  localStorage.clear(); records = loadRecords(); settings = loadSettings(); pending = []; let oddLevels = [], kinds = new Set(), most = 0; startRun();
  for (let k = 0; k < 600; k++) { const i = k % 60; own(...Array(Math.floor(i / 3)).fill("blade"), ...Array(Math.floor(i / 3)).fill("vitality")); health = { player: 50 }; pending = []; startLevel(i);
    const foes = enemyIds(), types = level.enemies.map((e) => e.type); most = Math.max(most, foes.length); types.forEach((t) => kinds.add(t));
    const isBad = foes.length < 1 || foes.length > 10 || new Set(Object.values(position).map(key2)).size !== foes.length + 1 || rocks.length !== (level.river ? 5 : 8) || walkableTiles(P(9, 4)).length !== 100 - rocks.length - (level.river?.water.length ?? 0) || !level.river !== !(i >= 6 && (i < 12 || level.river)) || types.every((t) => t === "healer") || types.includes("dragon") !== ((i + 1) % 6 === 0) || Object.values(position).some((p) => rocks.some((r) => distance(r, p) <= 1)) || types.some((t) => i + 1 < (RUN.enemies[t]?.from ?? 0)) || (foes.length > 1 && estimateToll(level.enemies) > RUN.maxToll * hero.maxHealth) || Object.values(fighters).some((f) => ![f.maxHealth, f.attack].every(Number.isInteger));
    if (isBad) oddLevels.push(i + 1 + ":" + level.name); }
  ok(`600 levels are valid, up to ${most} enemies ${oddLevels.slice(0, 3)}`, oddLevels.length === 0 && kinds.size === 6 && most >= 7);
  let noDebut = 0; for (let k = 0; k < 200; k++) for (const [type, { from }] of Object.entries(RUN.enemies)) { own(); health = { player: 100 }; startLevel(from - 1); if (!fighters[`${type}1`]) noDebut++; } ok("each enemy appears on its first level", noDebut === 0);
  own(); startLevel(5); ok("no growth in the first chapter", enemyIds().every((id) => fighters[id].maxHealth === ENEMY_TYPES[id.replace(/\d/, "")].maxHealth));
  own("leap", "leap", "vitality"); pending = []; startLevel(12); ok("later enemies are stronger", enemyIds().every((id) => fighters[id].maxHealth === Math.round(ENEMY_TYPES[id.replace(/\d/, "")].maxHealth * (1 + 7 * RUN.healthGrowth))));
  was = snap(); const lvl = JSON.stringify(level); forget(); showHome(); ok("start page shows the run", document.getElementById("continue-details").textContent.startsWith("Level 13, ") && snap() === was && JSON.stringify(level) === lvl);
  continueEl.click(); enemyIds().forEach((e) => (health[e] = 0)); checkLevelOver(); ok("an ordinary level has no chapter pop-up", outcome === "cleared" && !pending.length && upgradesEl.children.length === 3); upgradesEl.children[0].click(); ok("to the next level", levelIndex === 13 && canPlayerAct() && records.bestLevel === 60);
  health.player = 0; checkLevelOver(); ok("summary later on", summaryEl.textContent.includes("Level reached14 (") && summaryEl.textContent.includes("Dragons defeated2") && /🦘×[23]/u.test(summaryEl.textContent) && !resumeRun());
  const load = (old) => { writeSaved(PROGRESS_KEY, old); return JSON.stringify(loadRecords()); };
  ok("old records carry over", load({ bestLevel: 6, runsWon: 2 }) === '{"bestLevel":6,"dragonsDefeated":2}' && load({ bestLevel: 4, runsWon: 0, bestEndless: 17 }) === '{"bestLevel":17,"dragonsDefeated":0}' && load({ bestLevel: "x" }) === '{"bestLevel":1,"dragonsDefeated":0}' && load("junk") === '{"bestLevel":1,"dragonsDefeated":0}');
  localStorage.clear(); records = loadRecords(); settings = loadSettings();

  // checkpoints
  const chapters = () => [...chapterEl.options].map((o) => o.value).join();
  pending = []; Math.random = REAL; showHome(); ok("no chapters to choose at first", el("chapter-row").hidden && chapterEl.value === "1" && el("start-details").textContent.includes("How many"));
  records.bestLevel = 6; showHome(); ok("reaching the dragon unlocks nothing", el("chapter-row").hidden);
  startRun(); startLevel(5); enemyIds().forEach((e) => (health[e] = 0)); checkLevelOver(); pending = []; showHome(); ok("beating it unlocks chapter 2 at once", !el("chapter-row").hidden && chapters() === "1,2" && chapterEl.value === "2" && el("start-details").textContent === "Level 7, with a build of 6 upgrades");
  records.bestLevel = 13; showHome(); ok("older records unlock chapters", chapters() === "1,2,3" && chapterEl.value === "3");
  chapterEl.value = "2"; chapterEl.dispatchEvent(new Event("change")); el("start").click();
  ok("chapter 2 starts with a choice of builds", outcome === "drafting" && turn === "over" && ownedUpgrades.length === 0 && upgradesEl.children.length === 3 && !upgradesEl.hidden && boardEl.parentElement.hidden && attacksEl.hidden && restartEl.hidden && endTurnEl.hidden && targetCardEl.hidden && summaryEl.hidden && statusEl.textContent === "Choose a build to start level 7" && progressEl.textContent.startsWith("Chapter 2 ") && !pending.length);
  was = snap(); forget(); startIndex = 0; showHome(); ok("that choice can be continued", snap() === was && startIndex === 6 && el("continue-details").textContent === "Choosing a build for chapter 2"); continueEl.click(); ok("back at the builds", outcome === "drafting" && upgradesEl.children.length === 3);
  const oldDraft = readSaved(RUN_KEY); delete oldDraft.buildChoices; Object.assign(oldDraft, { ownedUpgrades: ["blade", "leap"], levelIndex: 2, upgradeChoices: ["boots"] }); writeSaved(RUN_KEY, oldDraft); ok("a draft saved the old way offers builds", resumeRun() && outcome === "drafting" && buildChoices.length === 3 && ownedUpgrades.length === 0 && startIndex === 6 && upgradeChoices.length === 0);
  const olderDraft = readSaved(RUN_KEY); olderDraft.buildChoices = [["leap", "blade"]]; writeSaved(RUN_KEY, olderDraft); ok("and so does one from before builds had names", resumeRun() && buildChoices.length === 3 && buildChoices.every(({ id }) => BUILDS[id]));
  buildChoices[1] = { id: "skyHunter", upgrades: ["leap", "leap", "leap", "vitality", "blade", "vampire"] }; render(); ok("a build says what is in it", ["Sky Hunter", "Pounce", "Leap ×3", "Vampire"].every((text) => upgradesEl.children[1].textContent.includes(text))); upgradesEl.children[1].click();
  ok("one click begins the chapter", levelIndex === 6 && canPlayerAct() && !boardEl.parentElement.hidden && enemyIds().length > 0 && ownedUpgrades.length === 6 && health.player === 115 && hero.maxHealth === 115 && runStats.turns === 1 && records.bestLevel === 13 && !!btn("leap"));
  ok("restart note", el("restart-note").textContent.includes("level 7")); was = snap(); forget(); startIndex = 0; ok("start is saved", resumeRun() && snap() === was && startIndex === 6);
  el("restart-run").click(); ok("restart goes back to the builds", outcome === "drafting" && levelIndex === 5 && ownedUpgrades.length === 0 && startIndex === 6); upgradesEl.children[0].click(); ok("and starts again", levelIndex === 6 && ownedUpgrades.length === 6);
  let oddBuilds = 0; for (const size of [6, 12, 18, 60]) for (let k = 0; k < 60; k++) { const builds = makeBuilds(size); if (builds.length !== 3 || new Set(builds.map(({ id }) => id)).size !== 3 || builds.some(({ id, upgrades: b }) => b.length !== size || !BUILDS[id].core.every((u) => b.includes(u)) || b.some((u) => upgradeLevel(u, b) > maxUpgradeLevel(u)))) oddBuilds++; } ok("builds are valid, different and have their core", oddBuilds === 0);
  startLevel(12); health.player = 0; checkLevelOver(); ok("summary counts only this run's dragons", summaryEl.textContent.includes("Started fromChapter 2") && summaryEl.textContent.includes("Dragons defeated1") && restartEl.textContent === "Retry chapter 3");
  restartEl.click(); ok("retry starts from the chapter reached", outcome === "drafting" && startIndex === 12 && statusEl.textContent === "Choose a build to start level 13"); ok("no enemies to click meanwhile", (at(5, 5).click(), endTurnEl.click(), !pending.length));
  startRun(); const oldRun = readSaved(RUN_KEY); delete oldRun.startIndex; oldRun.health.ogre1 = 60; writeSaved(RUN_KEY, oldRun); startIndex = 6; ok("runs from before checkpoints continue", resumeRun() && startIndex === 0 && health.ogre1 === 54);
  startRun(2); showHome(); startTutorial(); ok("the tutorial ignores checkpoints", startIndex === 0 && canPlayerAct() && hint === "move"); health.player = 0; checkLevelOver(); ok("and retries itself", restartEl.textContent === "Try again"); showHome();
  localStorage.clear(); records = loadRecords(); settings = loadSettings();

  // rivers: a straight one along row 5, with bridges at columns 2 and 7
  const straight = { bridges: [P(5, 2), P(5, 7)], water: Array.from({ length: 10 }, (_, c) => P(5, c)).filter((t) => ![2, 7].includes(t.col)) };
  const wet = (enemies, player, ups) => { put(enemies, player, ups); rocks = []; level.river = straight; updateTarget(); render(); };
  const canReach = (id, r, c) => includesTile(reachableTiles(id), P(r, c));
  wet([["ogre", 4, 4]], [6, 4]); ok("the hero can't walk on water or through it", !canReach("player", 5, 4) && !canReach("player", 4, 3) && at(5, 4).classList.contains("water") && at(5, 4).disabled); ok("attacks cross water", !btn("quick").disabled);
  wet([["ogre", 0, 0]], [6, 2]); ok("but bridges can be crossed", canReach("player", 5, 2) && canReach("player", 4, 2) && at(5, 2).classList.contains("bridge"));
  wet(["ogre", "archer", "goblin", "healer", "crocodile", "dragon"].map((type, i) => [type, 4, [4, 5, 6, 8, 9, 3][i]]), [9, 9]); ok("only healers, crocodiles and dragons cross water", enemyIds().filter((id) => canReach(id, 5, position[id].col)).join() === "healer1,crocodile1,dragon1");
  wet([["ogre", 4, 5]], [6, 5]); rnd(0.1); endTurnEl.click(); mine(); ok("an ogre heads for a bridge", health.player === 100 && !isWater(position.ogre1) && distance(position.ogre1, P(5, 7)) <= 1);
  wet([["crocodile", 3, 5]], [6, 5]); ok("preview shows a bite from the water", includesTile(threatenedTiles("crocodile1"), P(6, 5))); rnd(0.1); endTurnEl.click(); mine(); ok("a crocodile bites from the water", sameTile(position.crocodile1, P(5, 5)) && health.player === 89);
  wet([["ogre", 6, 4], ["archer", 0, 0]], [7, 4], ["knockback", "vampire"]); health.player = 50; clickAt(6, 4); rnd(0.1); btn("heavy").click(); step(); ok("knocked into the river: swept away, feeds vampire", !isAlive("ogre1") && health.player === 55 && runStats.kills === 1 && runStats.damageDealt === 54);
  wet([["ogre", 6, 4]], [7, 4], ["knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("sweeping away the last enemy clears the level", outcome === "cleared");
  wet([["crocodile", 6, 4]], [7, 4], ["knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("swimmers are only pushed", sameTile(position.crocodile1, P(3, 4)) && health.crocodile1 === 12);
  wet([["ogre", 6, 2]], [7, 2], ["knockback"]); rnd(0.1); btn("heavy").click(); step(); ok("pushed along a bridge", sameTile(position.ogre1, P(3, 2)) && health.ogre1 === 30);
  wet([["ogre", 6, 4], ["crocodile", 5, 4]], [7, 4], ["knockback"]); clickAt(6, 4); rnd(0.1); btn("heavy").click(); step(); ok("slams into a swimmer instead", sameTile(position.ogre1, P(6, 4)) && health.ogre1 === 18);
  wet([["ogre", 4, 4]], [7, 4], ["leap"]); ok("leap crosses water, and does not land in it", !btn("leap").disabled && !isWater(landingTile("ogre1")) && landingTile("ogre1").row < 5);
  wet([["dragon", 0, 9]], [7, 4]); endTurnEl.click(); mine(); ok("water does not burn", fire.tiles.length > 0 && !fire.tiles.some(isWater)); fire = null; scorched = [P(6, 4)]; turn = "dragon1"; round = 1; position.player = P(9, 9); markTilesToBurn(); turn = "player"; round = 30; let spreads = false; for (let k = 0; k < 40; k++) { turn = "dragon1"; markTilesToBurn(); spreads ||= includesTile(fire.tiles, P(4, 4)); turn = "player"; } ok("and stops the fire", !spreads);
  let gaps = 0; for (let k = 0; k < 400; k++) { pending = []; own(); health = { player: 100 }; startLevel(6); const { water, bridges } = level.river; rocks = []; level.river = { water: [...water, ...bridges], bridges: [] }; if (bridges.length !== 2 || Math.abs(bridges[0].col - bridges[1].col) < 4 || walkableTiles(P(9, 4)).some((t) => t.row < 3) || water.some((t) => t.row < 3 || t.row > 6)) gaps++; } ok("rivers have two bridges and no gaps", gaps === 0);
  levelIndex = 4; own(); let early = 0, late = 0; for (let k = 0; k < 200; k++) { levelIndex = 4; if (pickUpgradeChoices().includes("knockback")) early++; levelIndex = 5; if (pickUpgradeChoices().includes("knockback")) late++; } ok("knockback comes with the rivers", early === 0 && late > 50);
  introduceEnemies = realIntro; localStorage.clear(); writeSaved(MET_KEY, ["ogre", "archer", "goblin", "dragon"]); pending = []; startRun(); const chapter2 = []; for (let i = 6; i < 9; i++) { startLevel(i); chapter2.push(popupEl.open ? E$("popup-title").textContent + ":" + names() : "-"); if (popupEl.open) shut(); } ok(`chapter 2 brings one new thing at a time: ${chapter2}`, chapter2.join() === "New terrain:🌊River,New enemy:🐊Crocodile,New enemy:🧚Healer"); introduceEnemies = () => {};
  was = snap(); const riverWas = JSON.stringify(level); forget(); level = undefined; ok("the river is saved", resumeRun() && snap() === was && JSON.stringify(level) === riverWas && level.river.bridges.length === 2);
  localStorage.clear(); records = loadRecords(); settings = loadSettings();

  // previews never miss a real threat, for every enemy type
  let missed = 0, checked = 0;
  for (let k = 0; k < 40; k++) for (const type of Object.keys(ENEMY_TYPES)) { put([[type, 0, 9], ["ogre", 0, 5]], [9, 4], [], false); pending = [];
    const free = shuffled(allTiles().filter((t) => !isRock(t))); position.player = free[0]; enemyIds().forEach((e, i) => (position[e] = free[i + 1]));
    const e = `${type}1`, real = reachableTiles(e).some((t) => attacksReaching(e, t, position.player).length); if (real) { checked++; if (!includesTile(threatenedTiles(e), position.player)) missed++; } }
  ok(`threat preview never misses (${checked} checked)`, missed === 0 && checked > 40);
} catch (e) { ok("exception " + e.stack, false); }
document.body.innerHTML = "<pre>RESULT\n" + out.join("\n") + "\nEND</pre>";
