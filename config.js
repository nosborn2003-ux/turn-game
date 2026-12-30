// Everything you might want to tweak: fighters, levels and upgrades.
//
// Ranges are counted in tiles, horizontally and vertically (a diagonal
// neighbour is 2 tiles away). An attack deals the fighter's attack stat times
// the attack's multiplier, rounded. Its `effect` is how it looks: a "lunge" at the
// victim, or a "fireball", "arrow", "screech" or "spark" that flies there.

const HERO = {
  name: "Hero",
  sprite: "🧙",
  maxHealth: 100,
  attack: 12,
  moveRange: 3,
  healOnKill: 0,
  start: { row: 9, col: 4 },
  attacks: {
    fireball: { name: "Fireball", multiplier: 0.75, hitChance: 1, range: 5, effect: "fireball" },
    whack: { name: "Staff Whack", multiplier: 2, hitChance: 0.75, range: 1, effect: "lunge" },
  },
};

// `about` is shown the first time the player meets each type in a run. Those that
// swim or fly can cross water.
const ENEMY_TYPES = {
  ogre: {
    name: "Ogre",
    about: "Hits hard, but only right next to it. Wear it down from a distance.",
    sprite: "👹",
    maxHealth: 54,
    attack: 10,
    moveRange: 4,
    attacks: {
      smash: { name: "Hit", multiplier: 1.5, hitChance: 0.7, range: 1, effect: "lunge" },
    },
  },
  archer: {
    name: "Archer",
    about: "Shoots from far away. Hide behind rocks.",
    sprite: "🧝",
    maxHealth: 18,
    attack: 8,
    moveRange: 3,
    keepsDistance: true, // attacks from as far away as it can
    attacks: {
      arrow: { name: "Arrow", multiplier: 1, hitChance: 0.8, range: 6, effect: "arrow" },
    },
  },
  goblin: {
    name: "Goblin",
    about: "Fast but fragile. Don't let them surround you.",
    sprite: "👺",
    maxHealth: 9,
    attack: 8,
    moveRange: 5,
    attacks: {
      stab: { name: "Stab", multiplier: 1, hitChance: 0.8, range: 1, effect: "lunge" },
    },
  },
  healer: {
    name: "Healer",
    about: "Heals its allies. Defeat it first.",
    sprite: "🧚",
    maxHealth: 24,
    attack: 4,
    moveRange: 3,
    flies: true,
    keepsDistance: true,
    // Used instead of attacking whenever a hurt ally is in range.
    heal: { name: "Mend", amount: 6, range: 3, effect: "spark" },
    attacks: {
      spark: { name: "Spark", multiplier: 1, hitChance: 0.8, range: 4, effect: "spark" },
    },
  },
  crocodile: {
    name: "Crocodile",
    about: "Swims, and can bite you from the water.",
    sprite: "🐊",
    maxHealth: 36,
    attack: 11,
    moveRange: 4,
    swims: true,
    attacks: {
      bite: { name: "Snap", multiplier: 1, hitChance: 0.8, range: 1, effect: "lunge" },
    },
  },
  owl: {
    name: "Owl",
    about: "Screeches from far away, and can see you in bushes. Hide behind rocks instead.",
    sprite: "🦉",
    maxHealth: 18,
    attack: 8,
    moveRange: 3,
    flies: true,
    keepsDistance: true,
    seesIntoBushes: true,
    attacks: {
      screech: { name: "Screech", multiplier: 1, hitChance: 0.8, range: 6, effect: "screech" },
    },
  },
  spider: {
    name: "Spider",
    about: "A weak bite, but it poisons you for 3 turns: you move 1 tile less, and lose a little health at the end of each turn.",
    sprite: "🕷️",
    maxHealth: 14,
    attack: 5,
    moveRange: 4,
    attacks: {
      // The poison's damage is a share of the spider's attack. Another bite starts it
      // again, but doesn't make it worse.
      bite: { name: "Venom", multiplier: 1, hitChance: 0.8, range: 1, effect: "lunge", poison: { turns: 3, multiplier: 0.6, slow: 1 } },
    },
  },
  dragon: {
    name: "Dragon",
    about: "Sets the ground on fire, and it spreads. Get off the 🔥 tiles before its next turn.",
    sprite: "🐲",
    isBoss: true,
    flies: true,
    maxHealth: 100,
    attack: 15,
    moveRange: 2,
    // Each turn it sets fire to the ground around the hero, plus `spread` tiles
    // next to the fire, and `spreadGrowth` more each round. The fire never goes
    // out, and hurts a hero still on it at the start of the dragon's next turn. So
    // the hero can always dodge at first, but runs out of room in a long fight.
    fire: { name: "Fire", damage: 20, radius: 2, spread: 4, spreadGrowth: 2 },
    attacks: {
      bite: { name: "Bite", multiplier: 1, hitChance: 0.8, range: 1, effect: "lunge" },
    },
  },
};

// Shown with the new enemies, the first time there is a river or a bush.
const RIVER = {
  name: "River",
  about: "Blocks walking, but not attacks. Knock enemies in to sweep them away.",
  sprite: "🌊",
};

const BUSHES = {
  name: "Bushes",
  about: "Hide anyone inside from everyone more than 2 tiles away. Attacking shows where you are, but they still have to come close to hit you.",
  sprite: "🌿",
};

// From how many tiles away you can see into a bush.
const BUSH_SIGHT = 2;

// The practice run. Its rocks and upgrade choices are fixed, so that they fit the
// hints in game.js. Enemies can override their type's stats, such as `maxHealth`.
const TUTORIAL_LEVELS = [
  {
    enemies: [{ type: "ogre", maxHealth: 33, start: { row: 2, col: 4 } }],
    rocks: [
      { row: 3, col: 1 },
      { row: 3, col: 7 },
      { row: 5, col: 2 },
      { row: 6, col: 7 },
      { row: 7, col: 1 },
    ],
    upgrades: ["boots", "longShot", "cleave"],
  },
  {
    enemies: [
      { type: "archer", start: { row: 2, col: 4 } },
      { type: "goblin", start: { row: 4, col: 0 } },
    ],
    // The first three shield the hero's starting tile from the Archer.
    rocks: [
      { row: 7, col: 3 },
      { row: 7, col: 4 },
      { row: 7, col: 5 },
      { row: 4, col: 8 },
      { row: 3, col: 1 },
    ],
  },
];

// How the levels of a run are made. Each has a budget to spend on enemies, which
// grows with every level, and later so do the enemies' health and attack. Every
// chapter ends with the boss.
const RUN = {
  chapterLength: 6,
  firstBudget: 8,
  budgetPerLevel: 0.4,
  maxBudget: 30,
  maxEnemies: 10,
  enemies: {
    // `from` is the first level with that enemy, which always has at least one.
    ogre: { cost: 5, max: 2, from: 1 },
    archer: { cost: 3, max: 4, from: 2 },
    goblin: { cost: 2, max: 6, from: 3 },
    crocodile: { cost: 4, max: 2, from: 8 },
    healer: { cost: 3, max: 1, from: 9 },
    owl: { cost: 3, max: 1, from: 14 },
    spider: { cost: 2, max: 2, from: 15 },
  },
  // Every level of the second chapter has a river, and some of the later ones.
  // It winds across the board between these rows, and leaves room for fewer rocks.
  river: { from: 7, alwaysUntil: 12, chance: 0.5, topRow: 3, bottomRow: 6, bridges: 2, wideBridgeChance: 0.4, rocks: 5 },
  // The third chapter is a forest: a few big groups of bushes, and now and then a
  // river too. Later levels can have either, or both.
  forest: { from: 13, alwaysUntil: 18, chance: 0.5, riverChance: 0.3, groups: 3, groupSize: 8, rocks: 5 },
  // Its fire already makes long fights hard, so it grows more slowly.
  boss: { type: "dragon", cost: 7, growthShare: 0.3 },
  steadyLevels: 6, // before enemies start to grow
  healthGrowth: 0.12, // per level, as a share of their usual health
  attackGrowth: 0.09,
  // Enemies are left out of a level if they would do more damage than this many
  // times the hero's full health, when fought head-on.
  maxToll: 6,
};

// Rocks block both movement and attacks. They are placed at random each level.
const ROCK_COUNT = 8;

// The percentage of its health the hero gets back after each level. Defeating a
// dragon restores all of it.
const HEALING = 30;

const UPGRADE_CHOICES = 3;

// How often each rarity is offered, out of 100. After a dragon, common upgrades
// are left out.
const RARITIES = { common: 60, rare: 30, epic: 10 };

// After each level the player picks one of a few random upgrades.
//
// Those with a list of `levels` can be picked once per level, and the others any
// number of times. `apply` changes the hero for the rest of the run, and is
// called once for each level owned, from 1 up. Those with `from` are offered from
// just before that level on, so that there is something new to find as you go.
const UPGRADES = {
  blade: {
    icon: "⚔️",
    name: "Sharper Blade",
    rarity: "common",
    text: "+3 attack",
    apply: (hero) => (hero.attack += 3),
  },
  epicBlade: {
    icon: "🗡️",
    name: "Even Sharper Blade",
    rarity: "epic",
    text: "+6 attack",
    apply: (hero) => (hero.attack += 6),
  },
  vitality: {
    icon: "❤️",
    name: "Vitality",
    rarity: "common",
    text: "+15 health",
    apply: (hero) => (hero.maxHealth += 15),
  },
  boots: {
    icon: "👟",
    name: "Swift Boots",
    rarity: "rare",
    levels: ["+1 move range", "+1 move range"],
    apply: (hero) => (hero.moveRange += 1),
  },
  longShot: {
    icon: "🏹",
    name: "Long Shot",
    rarity: "common",
    from: 3,
    levels: ["Fireball: +1 range", "Fireball: +1 range"],
    apply: (hero) => (hero.attacks.fireball.range += 1),
  },
  steady: {
    icon: "🎯",
    name: "Steady Hands",
    rarity: "rare",
    from: 4,
    levels: ["Staff Whack: 90% accuracy", "Staff Whack never misses"],
    apply: (hero, level) => (hero.attacks.whack.hitChance = [0.9, 1][level - 1]),
  },
  vampire: {
    icon: "🧛",
    name: "Vampire",
    rarity: "epic",
    levels: [
      "Heal 5 when you kill an adjacent enemy",
      "Heal 10 when you kill an adjacent enemy",
      "Heal 15 when you kill an adjacent enemy",
    ],
    apply: (hero, level) => (hero.healOnKill = 5 * level),
  },
  knockback: {
    icon: "💨",
    name: "Knockback",
    rarity: "epic",
    levels: [
      "Staff Whack pushes 3 tiles; hitting something does your ⚔️ in damage",
      "Pushes 4 tiles; hitting something does 1.5 times your ⚔️",
      "Pushes 5 tiles; hitting something does twice your ⚔️",
    ],
    from: 7, // when there are rivers to push enemies into
    apply: (hero, level) => (hero.attacks.whack.push = { tiles: 2 + level, slamMultiplier: 0.5 + level / 2 }),
  },
  ambush: {
    icon: "🌿",
    name: "Ambush",
    rarity: "rare",
    levels: ["1.5 times the damage when you attack from a bush", "Twice the damage when you attack from a bush"],
    from: 13, // when there are bushes
    apply: (hero, level) => (hero.bushMultiplier = [1.5, 2][level - 1]),
  },
  chain: {
    icon: "⛓️",
    name: "Chain Fireball",
    rarity: "epic",
    levels: ["Fireball bounces from each enemy it hits to another within 2 tiles"],
    from: 5,
    apply: (hero) => (hero.attacks.fireball.bounce = 2),
  },
  cleave: {
    icon: "🌀",
    name: "Cleave",
    rarity: "rare",
    levels: ["Staff Whack strikes every enemy in range", "Staff Whack: range 2"],
    apply: (hero, level) => {
      hero.attacks.whack.hitsAll = true;
      hero.attacks.whack.range = level;
    },
  },
};

// The emoji shown for each stat.
const STATS = {
  health: { icon: "❤️", name: "Health" },
  attack: { icon: "⚔️", name: "Attack" },
  moveRange: { icon: "👟", name: "Move range" },
  accuracy: { icon: "🎯", name: "Accuracy" },
  attackRange: { icon: "🏹", name: "Attack range" },
  healing: { icon: "💚", name: "Healing" },
  poison: { icon: "☠️", name: "Poison damage each turn" },
  fire: { icon: "🔥", name: "Fire" },
};
