# Turn Game

A turn-based tactics game in the browser: fight through six levels on a 10 x 10 grid, getting stronger after each one. Play it at https://nosborn2003-ux.github.io/turn-game/, or open `index.html`; there is nothing to install or build.

## How to play

You go first, then each living enemy takes a turn. Defeat every enemy to clear the level.

On your turn:

1. Move once by clicking a blue tile (optional). Point at a blue tile to see in red what you could attack from there; every attack that is ready reaches the brighter red tiles. Point at an enemy, or its card, to see in orange where it could attack on its next turn.
2. Attack. Your target has a red outline; click another enemy to switch. Attacking ends your turn.

On a touch screen, tap a blue tile once to preview it and again to move there. Tap an enemy to target it and see where it could attack.

Rocks block movement and attacks, and are placed at random each level. Tiles are counted horizontally and vertically, so a diagonal neighbour is 2 tiles away.

In the game, stats are shown as emojis; the **Key** button at the top explains them.

## A run

| Level | Enemies |
| --- | --- |
| 1. Lone Ogre | A weakened ogre |
| 2. Crossfire | 3 archers |
| 3. Sword and Bow | Ogre and archer |
| 4. Goblin Swarm | 6 goblins |
| 5. Field Medic | Ogre and healer |
| 6. The Dragon | Dragon and 2 goblins |

- **Ogre:** walks up to you and hits hard.
- **Archer:** shoots from as far away as it can.
- **Goblin:** fast, but falls to a single hit.
- **Healer:** mends hurt allies, and attacks when there are none in reach.
- **Dragon:** bites, and every other turn marks the ground around you with 🔥. Marked tiles burn at the start of its next turn, so get off them.

Your health carries over between levels. After each one you heal 30 and choose one of three upgrades: better stats, or something that changes how you play, such as Cleave or Leap. If you are defeated, you start again from level 1.

The highest level you have reached and the number of runs you have won (🏆) are saved in the browser. A run in progress is not saved.

## Code

- `config.js`: fighters, levels and upgrades. Change these to rebalance the game or add your own.
- `game.js`: the rules, enemy behaviour and page.
