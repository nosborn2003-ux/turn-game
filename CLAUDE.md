# Watch Your Step, Wizard

A turn-based tactics game for the browser: one hero on a 10 x 10 grid, and one endless run of random levels in chapters of six, each ending with a dragon. Plain HTML and JavaScript with no build step and no dependencies. GitHub Pages serves the repo's root on `main`, so whatever is pushed is live. `README.md` describes the rules for players.

## Files

- `config.js`: every number and most of the text: hero, enemies, how levels are made (`RUN`), the tutorial's levels, healing, upgrades. Balance changes belong here.
- `game.js`: rules, enemy behaviour, saving, tutorial and page.
- `index.html`: the page and all of its CSS.
- `tests/`: see below.

The scripts are classic ones, loaded in the order `config.js`, `game.js`, and share top-level names. Don't turn them into modules: the game must also work by opening `index.html` as a file.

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
bash tests/run.sh "run:mid:300:random:RUN.healthGrowth=0.14"   # try a change without editing files
bash tests/run.sh run:mid:300:cleave run:mid:300:vampire   # compare upgrades, each taken first
```

`tests/run.sh` explains the options. Up to four jobs run at once, and each stops within a minute.

- Compare against the unchanged game in the same way, not from memory. With 300 games, differences under about 8 points can be chance. Later levels and dragons are reached by fewer games, so they vary more.
- Strong players get so far that time runs out before all the games are played. The output says how many were.
- The numbers compare versions of the game. They don't predict how often a person wins, so the user's own playtesting outranks them.
- If a simulation shows something is too strong, say so and fix it. Vampire once shipped like that, and playtesting found the same problem.

Baselines from 29 December 2026, with the forest, owl, poisonous spider, Ambush and Chain Fireball, as the share of games that beat each dragon:

| Player | 1st | 2nd | 3rd |
| --- | --- | --- | --- |
| careful | about 77% | 59% | 33% |
| mid | about 83% | 51% | 29% |
| bold | about 65% | 32% | 14% |
| careful, smart picks | about 96% | 72% | 16% |

Ordinary levels should be won 95 to 100% of the time in the first chapter, easing to between 80 and 95%. Dragons are the peaks. Look out for sudden walls, for a point where it becomes trivial, and for levels that can't be won even from full health (nearly none, see the end of the output).

## Design decisions

The user made these choices. Keep to them unless asked.

- **One mode:** the run is endless, and beating a dragon is the moment to celebrate. There used to be a separate six-level run; the user chose to remove it.
- **Checkpoints:** none for now. Starting a run from a later chapter was removed at the user's request (it is in the git history), so every run starts at level 1.
- **Chapters:** each adds a map feature, an enemy and upgrades that work together, one new thing per level. Chapter 2 has the river, crocodile, healer and Knockback. Chapter 3 is a forest with bushes, the owl (which sees into them), the spider (which poisons) and Ambush. It can have a river now and then, but the user wants the bushes to be the main focus, in a few big clumps. Cliffs with one-way drops are an idea for a later one.
- **River:** it blocks walking but not attacks, and stops fire from spreading. Crocodiles swim, healers, owls and dragons fly, and Knockback sweeps away everything else. It is part of `level` (`level.river`), so it is saved with it. A new enemy that crosses water needs `swims` or `flies`.
- **Bushes:** the user's rules, the same for the hero and enemies. Nobody inside can be seen or targeted from more than 2 tiles away. Attacking gives away where you are but doesn't remove the protection. Bushes burn down for good. They are `level.bushes`; `canSee` holds the rule, and `heroSeenAt` is where the enemies think the hero is, so enemy behaviour should aim at that and not at `position.player`. Owls ignore bushes, with `seesIntoBushes`.
- **Dragon:** it should trap you gradually. Fire is always avoidable at first, but it keeps burning and spreads, so the fight rewards careful play and killing it fast. It shouldn't be trivially avoidable or an instant kill. In the simulation, "no safe tile" should start near 0% and climb with each turn. There is one kind of 🔥 tile, not separate marked and scorched ones. Stalling should lose: what matters most for that is the fire's `damage`, as faster spread alone changed little.
- **Upgrades:** they needn't be equal. A weaker one like Cleave is fine. They are introduced a few at a time, with `from`. The user approved the rarities (common 60%, rare 30%, epic 10%, and only rare or epic after a dragon) and wants them shown by the background color of the buttons. The user removed Leap, and limited Swift Boots and Long Shot to two levels.
- **Difficulty:** hard but doable, without feeling grindy. There is one balance for everyone. Easy, Normal and Hard were removed, because an endless run already gets harder until it beats you.
- **Tutorial:** a separate practice run that never touches the saved run or records. Each step is a pop-up, the player tries it, and that brings up the next one.
- **New enemies:** each is explained in a pop-up the first time it appears in a real run, once per browser.
- **Ogre:** a simple melee enemy that introduces the game, with one attack, not two. It shouldn't be scarier than the dragon.
- **Interface:** stats are emojis. Movement is blue, what you could attack is red, and what an enemy could attack is orange. The user removed the help page, sound effects, turn log and faster enemy turns.

## Things that are easy to break

- **Delays:** use `later()` in game code, never `setTimeout`. It cancels what was due when a run is restarted or left. Without it, an old enemy turn carries on into the new run.
- **Saved runs:** a run is saved at the start of each player turn and after each level. If a change makes old saves wrong, raise `RUN_VERSION`. When adding state that must survive a reload, add it to both `saveRun` and `resumeRun`.
- **Cached files:** phones keep old files for a while, and a new page with an old `game.js` crashes at startup (dead buttons, and a "Continue run" with no run). After changing `config.js` or `game.js`, raise both `?v=` numbers in `index.html`.
- **Startup order:** saved data is read while `game.js` loads, so the constants it uses must be defined above that. `readSaved` catches errors, so a mistake here silently loses data. Only a real reload shows it.
- **Upgrades:** `buildHero` rebuilds the hero from `ownedUpgrades`, so all of an upgrade's effects belong in `apply`, which is called once per level owned.
- **New enemy types:** give them an `about` text, and an entry in `RUN.enemies` with their cost and first level.
- **Touch:** there is no hover. The first tap on a tile previews it and the second moves there.

## Working here

- The user edits files and makes the commits. Check `git status` and `git diff` before changing anything, and never overwrite their edits. Only commit or push when asked.
- Update `README.md` when the rules or numbers it mentions change.
- Everything in the repo is public.
