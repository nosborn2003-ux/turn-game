# Watch Your Step, Wizard

A turn-based tactics game for the browser: one hero on a 10 x 10 grid, and one endless run of random levels in chapters of six, each ending with a dragon. Plain HTML and JavaScript with no build step and no dependencies. GitHub Pages serves the repo's root on `main`, so whatever is pushed is live. `README.md` describes the rules for players.

## Files

- `config.js`: every number and most of the text: hero, enemies, how levels are made (`RUN`), the tutorial's levels, healing, upgrades. Balance changes belong here.
- `game.js`: rules, enemy behaviour, saving, tutorial and page.
- `sound.js`: sound effects, generated in code.
- `index.html`: the page and all of its CSS.
- `tests/`: see below.

The scripts are classic ones, loaded in the order `config.js`, `sound.js`, `game.js`, and share top-level names. Don't turn them into modules: the game must also work by opening `index.html` as a file.

## Testing

This machine is Windows, without node or python. The tests run the real page in headless Edge.

```bash
bash tests/run.sh rules        # the rules, about 10 seconds
powershell -NoProfile -ExecutionPolicy Bypass -File tests/page.ps1   # real clicks and touches, about 15 seconds
```

- After any change to `game.js` or `config.js`, run the rules tests. Add tests for new behaviour to `tests/rules.js`.
- After a change to the page, its layout, saving, or what happens at startup, also run the page check and **look at the screenshots** (it prints where they are). For other screens, write a steps file like `tests/page-steps.ps1` and pass it with `-Steps`.
- Check phones at 360 x 640: nothing wider than the screen, and the attack buttons visible without scrolling.
- In the rules tests, timers go into a `pending` list and only run when a test calls them.
- Upgrades, rocks and enemies are random in the tests too. After adding a test, run `rules` a dozen times in one command (`bash tests/run.sh rules rules rules ...`) to catch one that only fails sometimes.
- When a rules test fails after a balance change, check whether it only expected the old number before changing the game.

## Balance simulations

Run these after changing anything that affects difficulty: stats, attacks, enemy behaviour, upgrades, healing, or levels. A simulated player plays hundreds of games.

```bash
bash tests/run.sh run:careful:300 run:mid:300 run:bold:300 run:careful:300:smart
bash tests/run.sh "run:mid:300:random:RUN.healthGrowth=0.12"   # try a change without editing files
bash tests/run.sh run:mid:300:leap run:mid:300:vampire   # compare upgrades, each taken first
# start every game from chapter 2; with a build's id instead of random, always that build
bash tests/run.sh 'run:mid:300:random:let s=startRun;startRun=()=>{s(2);while(outcome==="drafting")pickUpgrade()}'
```

`tests/run.sh` explains the options. Up to four jobs run at once, and each stops within a minute.

- Compare against the unchanged game in the same way, not from memory. With 300 games, differences under about 8 points can be chance. Later levels and dragons are reached by fewer games, so they vary more.
- Strong players get so far that time runs out before all the games are played. The output says how many were.
- The numbers compare versions of the game. They don't predict how often a person wins, so the user's own playtesting outranks them.
- If a simulation shows something is too strong, say so and fix it. Vampire once shipped like that, and playtesting found the same problem.

Baselines from late December 2026, with the river chapter, as the share of games that beat each dragon:

| Player | 1st | 2nd | 3rd |
| --- | --- | --- | --- |
| careful | about 80% | 45% | 33% |
| mid | about 73% | 37% | 25% |
| bold | about 47% | 20% | 11% |
| careful, smart picks | about 90% | 59% | 45% |

Ordinary levels should be won 95 to 100% of the time in the first chapter, easing to between 80 and 95%. Dragons are the peaks. Look out for sudden walls, for a point where it becomes trivial, and for levels that can't be won even from full health (nearly none, see the end of the output).

## Design decisions

The user made these choices. Keep to them unless asked.

- **One mode:** the run is endless, and beating a dragon is the moment to celebrate. There used to be a separate six-level run; the user chose to remove it.
- **Checkpoints:** beating a dragon unlocks the next chapter. A run started there first offers three named builds from `BUILDS`, each with a style of play, for one click. Two thirds of the upgrades come from the build's core and the others are random. It doesn't restore the old build, which could be too weak to go on with. Choosing the upgrades one at a time was removed as far too tedious. After a defeat, you retry the chapter you got to. Unlocked chapters follow from `records.bestLevel`.
- **Chapters:** each adds a map feature, an enemy and upgrades that work together, one new thing per level. Chapter 2 has the river, crocodile, healer and Knockback. Chapter 3 is planned to have cliffs with one-way drops.
- **River:** it blocks walking but not attacks, and stops fire from spreading. Crocodiles swim, healers and dragons fly, and Knockback sweeps away everything else. It is part of `level` (`level.river`), so it is saved with it. A new enemy that crosses water needs `swims` or `flies`.
- **Dragon:** it should trap you gradually. Fire is always avoidable at first, but scorched ground spreads, so the fight rewards careful play and killing it fast. It shouldn't be trivially avoidable or an instant kill. In the simulation, "no safe tile" should start near 0% and climb with each turn. Stalling should lose: what matters most for that is `scorchDamage`, as faster spread alone changed little.
- **Ambush play:** the user's favourite way to play is to bait enemies in, use rocks and the river as cover, then dart out and destroy them. Ambush and Slip Away support that. Hiding or keeping your distance shouldn't win by itself, so Ambush only counts for Heavy Blow, and the long-range upgrade, Chain Lightning, rewards herding enemies together.
- **Upgrades:** they needn't be equal. A weaker one like Cleave is fine, and Leap may be strong because it needs positioning.
- **Difficulty:** hard but doable, without feeling grindy. There is one balance for everyone. Easy, Normal and Hard were removed, because an endless run already gets harder until it beats you.
- **Tutorial:** a separate practice run that never touches the saved run or records. Each step is a pop-up, the player tries it, and that brings up the next one.
- **New enemies:** each is explained in a pop-up the first time it appears in a real run, once per browser.
- **Ogre:** a simple melee enemy that introduces the game, with one attack, not two. It shouldn't be scarier than the dragon.
- **Interface:** stats are emojis, explained under Help. Movement is blue, what you could attack is red, and what an enemy could attack is orange. Sound is off by default.

## Things that are easy to break

- **Delays:** use `later()` in game code, never `setTimeout`. It cancels what was due when a run is restarted or left. Without it, an old enemy turn carries on into the new run.
- **Saved runs:** a run is saved at the start of each player turn and after each level. If a change makes old saves wrong, raise `RUN_VERSION`. When adding state that must survive a reload, add it to both `saveRun` and `resumeRun`.
- **Startup order:** saved data is read while `game.js` loads, so the constants it uses must be defined above that. `readSaved` catches errors, so a mistake here silently loses data. Only a real reload shows it.
- **Upgrades:** `buildHero` rebuilds the hero from `ownedUpgrades`, so all of an upgrade's effects belong in `apply`, which is called once per level owned.
- **New enemy types:** give them an `about` text, and an entry in `RUN.enemies` with their cost and first level.
- **Touch:** there is no hover. The first tap on a tile previews it and the second moves there.

## Working here

- The user edits files and makes the commits. Check `git status` and `git diff` before changing anything, and never overwrite their edits. Only commit or push when asked.
- Update `README.md` when the rules or numbers it mentions change.
- Everything in the repo is public.
