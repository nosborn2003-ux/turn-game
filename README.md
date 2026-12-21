# Turn Game

A simple turn-based battle in the browser: you against an ogre on a 10 x 10 grid. Open `index.html` to play; there is nothing to install or build.

You go first. On your turn you can move once, by clicking a blue tile, and then attack if the ogre is in range. Attacking ends your turn.

Rocks block movement and attacks: you can't walk through them, or attack when one is in a straight line between you and the ogre.

| Stat | Meaning |
| --- | --- |
| Health | A fighter at 0 health loses |
| Attack | Base damage |
| Move range | How many tiles the fighter can move per turn |

Tiles are counted horizontally and vertically, so a diagonal neighbour is 2 tiles away.

| Attack | Damage | Chance to hit | Range |
| --- | --- | --- | --- |
| Hero: Quick Strike | 0.75x attack | 100% | 5 tiles |
| Hero: Heavy Blow | 2x attack | 60% | 1 tile |
| Ogre: Quick Strike | 1x attack | 100% | 1 tile |
| Ogre: Heavy Blow | 2x attack | 60% | 1 tile |

The ogre walks towards you until it is in range, then picks an attack at random.

Fighter stats, attacks and rock positions are at the top of `game.js`.
