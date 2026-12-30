# Watch Your Step, Wizard

A turn-based tactics game in the browser: fight through random levels on a 10 x 10 grid, getting stronger after each one, and see how many dragons you can defeat. Play it at https://nosborn2003-ux.github.io/turn-game/, or open `index.html`; there is nothing to install or build.

## How to play

You go first, then each living enemy takes a turn. Defeat every enemy to clear the level.

On your turn:

1. Move once by clicking a blue tile (optional). Point at a blue tile to see in red what you could attack from there; every attack that is ready reaches the brighter red tiles. Point at an enemy to see in orange where it could attack on its next turn (a dragon's fire is marked 🔥 instead).
2. Attack. Your target has a red outline; click another enemy to switch. Attacking ends your turn, and so does moving to a tile with nothing in reach.

On a touch screen, tap a blue tile once to preview it and again to move there. Tap an enemy to target it and see where it could attack.

Rocks block movement and attacks, and are placed at random each level. Tiles are counted horizontally and vertically, so a diagonal neighbour is 2 tiles away.

From the second chapter on, some levels have a river. Water blocks movement but not attacks, so cross it at the two bridges, which are one or two tiles wide. Crocodiles swim, and healers, owls and dragons fly over it. Knock any other enemy into the water and it is swept away. Water doesn't burn, so a river also holds back a dragon's fire.

The third chapter is a forest with a few big groups of bushes, and sometimes a river. Some later levels have bushes too. Nobody inside a bush can be seen or targeted, you or an enemy, except from 2 tiles away or closer. Attacking from a bush shows where you are, but you stay protected: they still have to come close. Enemies that lose sight of you search the bushes near where they last saw you. Bushes burn down in a dragon's fire.

Stats are shown as emojis: ❤️ health, ⚔️ attack, 👟 move range, 🎯 accuracy and 🏹 attack range. **Play tutorial** on the start page is a short practice run: two fights with step-by-step pop-ups, and an upgrade to choose in between. It does not affect your saved run or records.

## A run

Every level is made at random, and a run goes on until you are defeated. The first levels bring in the enemies one at a time: ogres, then archers and goblins. The second chapter adds rivers, then crocodiles, then healers. The third brings bushes, then owls, then spiders. Groups get bigger as you go.

Every sixth level is a dragon, which ends the chapter. Defeating it restores all of your health, and the upgrades you choose from are all rare or epic, while you have levels of those left to get. From the second chapter on, enemies gain 12% health and 9% attack per level (dragons grow more slowly).

Any level that looks far too hard for your upgrades has enemies removed until it is fair. The numbers are under `RUN` in `config.js`.

The first time you meet each kind of enemy, a pop-up explains what it does.

- **Ogre:** walks up to you and hits hard, but can miss.
- **Archer:** shoots from as far away as it can.
- **Goblin:** fast, but falls to a single hit at first.
- **Crocodile:** swims as fast as it walks, and bites from the water.
- **Owl:** screeches from afar, sees you even in a bush, and flies.
- **Spider:** a weak bite that poisons you for 3 turns. You move 1 tile less, and lose a little health at the end of each turn.
- **Healer:** mends hurt allies, and attacks when there are none in reach.
- **Dragon:** bites, and breathes fire every turn. The 🔥 tiles keep burning for the rest of the fight, and do 20 damage on each dragon turn you are standing on one. The fire also spreads, faster every round, so you can dodge at first but run out of room if you take too long.

Your health carries over between levels. After each one you heal 30% and choose one of three upgrades: better stats, or something that changes how you play, such as Cleave or Vampire. The color shows how rare an upgrade is:

- **Common** (gray, 60%): Sharper Blade, Vitality, Long Shot
- **Rare** (blue, 30%): Swift Boots, Steady Hands, Cleave, Ambush
- **Epic** (purple, 10%): Vampire, Knockback, Even Sharper Blade, Chain Fireball

Upgrades are introduced a few at a time: Long Shot is first offered after level 2, Steady Hands after level 3, Chain Fireball (it bounces from each enemy it hits to another within 2 tiles) after level 4, Knockback once you have defeated the first dragon, and Ambush (more damage when you attack from a bush) once you have defeated the second. Most upgrades have two or three levels, and Sharper Blade, Even Sharper Blade and Vitality can be picked any number of times.

A run ends with a summary of how far you got, what defeated you, and your upgrades.

## Saving

Your progress is saved in the browser you play in: the current run, the highest level you have reached, and the number of dragons you have defeated (🐲). If you quit or close the page during a run, **Continue run** on the start page takes you back to the start of your last turn. Clearing the browser's site data erases it all.

## Start page

Start a new run from the start page, or continue the one in progress. During a run, the ⚙️ button lets you restart it from level 1 or quit to the start page.

To play it like an app on a phone, open the online version and choose **Add to Home Screen** from the browser's menu.

## Code

- `config.js`: fighters, how levels are made, the tutorial's levels, upgrades and healing. Change these to rebalance the game or add your own.
- `game.js`: the rules, enemy behaviour and page.
- `manifest.webmanifest` and `icons/`: the name and icon used on a phone's home screen.
- `tests/`: rules tests, simulated games for balancing, and a check of the real page. `CLAUDE.md` explains how to run them.
