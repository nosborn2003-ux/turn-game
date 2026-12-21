# Turn Game

A simple turn-based battle in the browser: you against an ogre and an archer on a 10 x 10 grid. Open `index.html` to play; there is nothing to install or build.

## How to play

You go first, then each living enemy takes a turn. Defeat both enemies to win.

On your turn:

1. Move once by clicking a blue tile (optional). Point at a blue tile to see in red what you could attack from there. Every attack reaches the brighter red tiles; only Quick Strike reaches the darker ones.
   Point at an enemy, or its card, to see in orange where it could attack on its next turn.
2. Attack. Your target has a red outline; click another enemy to switch. Attacking ends your turn.

Rocks block movement and attacks: nobody can walk through them, or attack when one is in a straight line between attacker and target. They are placed at random each game.

Tiles are counted horizontally and vertically, so a diagonal neighbour is 2 tiles away.

Your win streak and best streak are saved in the browser. Losing resets the current streak.

## Stats

In the game, stats are shown as emojis; the **Key** button at the top explains them.

| Fighter | Health | Attack | Move range |
| --- | --- | --- | --- |
| Hero | 100 | 12 | 3 |
| Ogre | 80 | 12 | 3 |
| Archer | 18 | 6 | 3 |

| Attack | Damage | Chance to hit | Range |
| --- | --- | --- | --- |
| Hero: Quick Strike | 0.75x attack | 100% | 5 tiles |
| Hero: Heavy Blow | 2x attack | 60% | 1 tile |
| Ogre: Quick Strike | 1x attack | 100% | 1 tile |
| Ogre: Heavy Blow | 2x attack | 60% | 1 tile |
| Archer: Arrow | 1x attack | 80% | 6 tiles |

The ogre walks towards you and picks an attack at random. The archer shoots from as far away as it can.

Fighters, attacks and the number of rocks are at the top of `game.js`.
