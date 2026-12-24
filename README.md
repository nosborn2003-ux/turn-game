# Watch Your Step, Wizard

A turn-based tactics game in the browser: fight through six levels on a 10 x 10 grid, getting stronger after each one. Play it at https://nosborn2003-ux.github.io/turn-game/, or open `index.html`; there is nothing to install or build.

## How to play

You go first, then each living enemy takes a turn. Defeat every enemy to clear the level.

On your turn:

1. Move once by clicking a blue tile (optional). Point at a blue tile to see in red what you could attack from there; every attack that is ready reaches the brighter red tiles. Point at an enemy, or its card, to see in orange where it could attack on its next turn.
2. Attack. Your target has a red outline; click another enemy to switch. Attacking ends your turn.

On a touch screen, tap a blue tile once to preview it and again to move there. Tap an enemy to target it and see where it could attack.

Rocks block movement and attacks, and are placed at random each level. Tiles are counted horizontally and vertically, so a diagonal neighbour is 2 tiles away.

In the game, stats are shown as emojis; the **Help** button at the top explains them. **Play tutorial** on the start page is a short practice run: two fights with step-by-step pop-ups, and an upgrade to choose in between. It does not affect your saved run or records.

## A run

| Level | Enemies |
| --- | --- |
| 1. Lone Ogre | A weakened ogre |
| 2. Crossfire | 3 archers |
| 3. Sword and Bow | Ogre and archer |
| 4. Goblin Swarm | 6 goblins |
| 5. Field Medic | Ogre and healer |
| 6. The Dragon | Dragon and 2 goblins |

The first time you meet each kind of enemy, a pop-up explains what it does.

- **Ogre:** walks up to you and hits hard, but can miss.
- **Archer:** shoots from as far away as it can.
- **Goblin:** fast, but falls to a single hit.
- **Healer:** mends hurt allies, and attacks when there are none in reach.
- **Dragon:** bites, and breathes fire every turn. Tiles marked 🔥 burn at the start of its next turn (30 damage), then stay scorched ♨️ for the rest of the fight (10 damage on each dragon turn you are standing on one). The fire also spreads, so you can dodge at first but run out of room if you take too long.

Your health carries over between levels. After each one you heal and choose one of three upgrades: better stats, or something that changes how you play, such as Cleave or Leap. Most upgrades have two or three levels, and Sharper Blade and Vitality can be picked any number of times. If you are defeated, you start again from level 1.

A run ends with a summary of how far you got, what defeated you, and your upgrades.

## Endless mode

Random levels, one after another, until you are defeated. There are more enemies over time, and a dragon every sixth level. From level 4, enemies also gain 8% health and 5% attack per level (dragons grow more slowly). Any level that looks too hard for your upgrades has enemies removed until it is fair.

The numbers are under `ENDLESS` in `config.js`.

## Saving

Your progress is saved in the browser you play in: the current run, the highest level you have reached in each mode, the number of runs you have won (🏆), and your settings. There is one run in progress at a time, whichever the mode. If you quit or close the page during a run, **Continue run** on the start page takes you back to the start of your last turn. Clearing the browser's site data erases it all.

## Start page and settings

Choose a difficulty on the start page and start a new run or endless mode, or continue the one in progress. During a run, the ⚙️ button lets you restart it from level 1 or quit to the start page.

Both places have these settings:

- **Sound effects:** off by default.
- **Faster enemy turns:** shortens the pauses and animations while enemies act.

| Difficulty | Enemy damage | Healing after each level |
| --- | --- | --- |
| Easy | 85% | 40% |
| Normal | 100% | 30% |
| Hard | 115% | 30% |

To play it like an app on a phone, open the online version and choose **Add to Home Screen** from the browser's menu.

## Code

- `config.js`: fighters, levels (including the tutorial's), upgrades and difficulties. Change these to rebalance the game or add your own.
- `game.js`: the rules, enemy behaviour and page.
- `sound.js`: the sound effects, generated in code.
- `manifest.webmanifest` and `icons/`: the name and icon used on a phone's home screen.
- `tests/`: rules tests, simulated games for balancing, and a check of the real page. `CLAUDE.md` explains how to run them.
