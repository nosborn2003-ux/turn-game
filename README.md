# Watch Your Step, Wizard

A turn-based tactics game in the browser: fight through random levels on a 10 x 10 grid, getting stronger after each one, and see how many dragons you can defeat. Play it at https://nosborn2003-ux.github.io/turn-game/, or open `index.html`; there is nothing to install or build.

## How to play

You go first, then each living enemy takes a turn. Defeat every enemy to clear the level.

On your turn:

1. Move once by clicking a blue tile (optional). Point at a blue tile to see in red what you could attack from there; every attack that is ready reaches the brighter red tiles. Point at an enemy, or its card, to see in orange where it could attack on its next turn (a dragon's fire is marked 🔥 instead).
2. Attack. Your target has a red outline; click another enemy to switch. Attacking ends your turn, and so does moving to a tile with nothing in reach.

On a touch screen, tap a blue tile once to preview it and again to move there. Tap an enemy to target it and see where it could attack.

Rocks block movement and attacks, and are placed at random each level. Tiles are counted horizontally and vertically, so a diagonal neighbour is 2 tiles away.

From the second chapter on, some levels have a river. Water blocks movement but not attacks, so cross it at the bridges, or Leap over it. Crocodiles swim, and healers and dragons fly over it. Knock any other enemy into the water and it is swept away. Water doesn't burn, so a river also holds back a dragon's fire.

In the game, stats are shown as emojis; the **Help** button at the top explains them. **Play tutorial** on the start page is a short practice run: two fights with step-by-step pop-ups, and an upgrade to choose in between. It does not affect your saved run or records.

## A run

Every level is made at random, and a run goes on until you are defeated. The first levels bring in the enemies one at a time: ogres, then archers and goblins. The second chapter adds rivers, then crocodiles, then healers. Groups get bigger as you go.

Every sixth level is a dragon, which ends the chapter. Defeating it restores all of your health, and the upgrades you choose from are all ones that change how you play (Vampire, Ambush, Slip Away, Chain Lightning, Knockback, Cleave and Leap), while you have levels of them left to get. From the second chapter on, enemies gain 10% health and 7% attack per level (dragons grow more slowly).

Any level that looks far too hard for your upgrades has enemies removed until it is fair. The numbers are under `RUN` in `config.js`.

The first time you meet each kind of enemy, a pop-up explains what it does.

- **Ogre:** walks up to you and hits hard, but can miss.
- **Archer:** shoots from as far away as it can.
- **Goblin:** fast, but falls to a single hit at first.
- **Crocodile:** swims as fast as it walks, and bites from the water.
- **Healer:** mends hurt allies, and attacks when there are none in reach.
- **Dragon:** bites, and breathes fire every turn. Tiles marked 🔥 burn at the start of its next turn (30 damage), then stay scorched ♨️ for the rest of the fight (20 damage on each dragon turn you are standing on one). The fire also spreads, faster every round, so you can dodge at first but run out of room if you take too long.

Your health carries over between levels. After each one you heal 30% and choose one of three upgrades: better stats, or something that changes how you play, such as Cleave or Leap. Ambush makes Heavy Blow stronger while you stay unhurt, and Slip Away lets you move again after defeating an enemy. Chain Lightning makes Quick Strike jump on to enemies close to your target, which have a dashed red outline. Knockback is offered once you have defeated the first dragon. Most upgrades have two or three levels, and Sharper Blade and Vitality can be picked any number of times.

Defeating a dragon also unlocks the next chapter as a checkpoint. A new run can start from any chapter you have unlocked: you choose one of three builds, such as Shadow (strike from cover, then vanish) Battle Mage (wade into the crowd) or Storm Caller (strike from afar). Each has as many upgrades as the levels you skip would have given: most fit its style, and the others are random. Then you begin the chapter with full health. If you are defeated, you can retry the chapter you got to in the same way.

A run ends with a summary of how far you got, what defeated you, and your upgrades.

## Saving

Your progress is saved in the browser you play in: the current run, the highest level you have reached (which decides the chapters you can start from), the number of dragons you have defeated (🐲), and your settings. If you quit or close the page during a run, **Continue run** on the start page takes you back to the start of your last turn. Clearing the browser's site data erases it all.

## Start page and settings

Start a new run from the start page, or continue the one in progress. Once you have defeated a dragon, you can also choose which chapter to start from. During a run, the ⚙️ button lets you restart it from where it began or quit to the start page.

Both places have these settings:

- **Sound effects:** off by default.
- **Faster enemy turns:** shortens the pauses and animations while enemies act.

To play it like an app on a phone, open the online version and choose **Add to Home Screen** from the browser's menu.

## Code

- `config.js`: fighters, how levels are made, the tutorial's levels, upgrades and healing. Change these to rebalance the game or add your own.
- `game.js`: the rules, enemy behaviour and page.
- `sound.js`: the sound effects, generated in code.
- `manifest.webmanifest` and `icons/`: the name and icon used on a phone's home screen.
- `tests/`: rules tests, simulated games for balancing, and a check of the real page. `CLAUDE.md` explains how to run them.
