// Everything you might want to tweak: fighters, levels and upgrades.
//
// Ranges are counted in tiles, horizontally and vertically (a diagonal
// neighbour is 2 tiles away). An attack deals the fighter's attack stat times
// the attack's multiplier, rounded.

const HERO = {
  name: "Hero",
  sprite: "🧙",
  color: "#7fb2ff", // marks its turns in the battle log
  maxHealth: 100,
  attack: 12,
  moveRange: 3,
  healOnKill: 0,
  slipAway: 0, // tiles it can move after defeating an enemy
  start: { row: 9, col: 4 },
  attacks: {
    quick: { name: "Quick Strike", multiplier: 0.75, hitChance: 1, range: 5, color: "#7fd4ff", size: 12 },
    heavy: { name: "Heavy Blow", multiplier: 2, hitChance: 0.75, range: 1, color: "#ffd56e", size: 22 },
  },
};

// `about` is shown the first time the player meets each type in a run. Those that
// swim or fly can cross water.
const ENEMY_TYPES = {
  ogre: {
    name: "Ogre",
    about: "Walks up to you and swings a club. It hits hard but can miss, and only reaches the tile next to it. Wear it down from a distance.",
    sprite: "👹",
    color: "#ff8a5c",
    maxHealth: 54,
    attack: 10,
    moveRange: 4,
    attacks: {
      smash: { name: "Club Smash", multiplier: 1.5, hitChance: 0.7, range: 1, color: "#ff8a5c", size: 20 },
    },
  },
  archer: {
    name: "Archer",
    about: "Shoots from as far away as it can. Rocks block its arrows, so use them as cover until you can get close.",
    sprite: "🧝",
    color: "#b6f09c",
    maxHealth: 18,
    attack: 8,
    moveRange: 3,
    keepsDistance: true, // attacks from as far away as it can
    attacks: {
      arrow: { name: "Arrow", multiplier: 1, hitChance: 0.8, range: 6, color: "#b6f09c", size: 10 },
    },
  },
  goblin: {
    name: "Goblin",
    about: "Very fast, but it has little health. Don't let several of them surround you.",
    sprite: "👺",
    color: "#ff9ec4",
    maxHealth: 9,
    attack: 8,
    moveRange: 5,
    attacks: {
      stab: { name: "Stab", multiplier: 1, hitChance: 0.8, range: 1, color: "#ff9ec4", size: 10 },
    },
  },
  healer: {
    name: "Healer",
    about: "Heals hurt allies, and attacks when there are none in reach. It flies over water. Defeat it first, or it will undo your work.",
    sprite: "🧚",
    color: "#7ff0d0",
    maxHealth: 24,
    attack: 4,
    moveRange: 3,
    flies: true,
    keepsDistance: true,
    // Used instead of attacking whenever a hurt ally is in range.
    heal: { name: "Mend", amount: 6, range: 3, color: "#7ff0d0", size: 14 },
    attacks: {
      spark: { name: "Spark", multiplier: 1, hitChance: 0.8, range: 4, color: "#7ff0d0", size: 10 },
    },
  },
  crocodile: {
    name: "Crocodile",
    about: "Swims as fast as it walks, so the river won't keep you safe from it. It only bites what's next to it, but it can do that from the water.",
    sprite: "🐊",
    color: "#a5c95a",
    maxHealth: 36,
    attack: 11,
    moveRange: 4,
    swims: true,
    attacks: {
      bite: { name: "Snap", multiplier: 1, hitChance: 0.8, range: 1, color: "#a5c95a", size: 16 },
    },
  },
  dragon: {
    name: "Dragon",
    about: "Sets the ground around you on fire. Get off the 🔥 tiles before its next turn. Burned ground ♨️ keeps hurting you and spreads faster and faster, so win before you run out of safe tiles.",
    sprite: "🐲",
    color: "#ffb03b",
    isBoss: true,
    flies: true,
    maxHealth: 100,
    attack: 15,
    moveRange: 2,
    // Each turn it marks the ground around the hero, plus `spread` tiles next to
    // scorched ground, and `spreadGrowth` more each round. They burn at the start
    // of its next turn and stay scorched, so the hero can always dodge at first
    // but runs out of room in a long fight.
    fire: { name: "Fire Blast", damage: 30, scorchDamage: 20, radius: 2, spread: 4, spreadGrowth: 2 },
    attacks: {
      bite: { name: "Bite", multiplier: 1, hitChance: 0.8, range: 1, color: "#ffb03b", size: 18 },
    },
  },
};

// Shown with the new enemies, the first time there is a river.
const RIVER = {
  name: "River",
  about: "It blocks walking but not attacks, so shoot across it or use the bridges. Some enemies can swim or fly over it. The others are swept away if you knock them in!",
  sprite: "🌊",
};

// The practice run. Its rocks and upgrade choices are fixed, so that they fit the
// hints in game.js. Enemies can override their type's stats, such as `maxHealth`.
const TUTORIAL_LEVELS = [
  {
    name: "Practice Ogre",
    hint: "It only hits what's next to it.",
    enemies: [{ type: "ogre", maxHealth: 33, start: { row: 2, col: 4 } }],
    rocks: [
      { row: 3, col: 1 },
      { row: 3, col: 7 },
      { row: 5, col: 2 },
      { row: 6, col: 7 },
      { row: 7, col: 1 },
    ],
    upgrades: ["boots", "longShot", "leap"],
  },
  {
    name: "Practice Ambush",
    hint: "Use the rocks as cover from the Archer.",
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
  },
  // Every level of the second chapter has a river, and some of the later ones.
  // It winds across the board between these rows, and leaves room for fewer rocks.
  river: { from: 7, alwaysUntil: 12, chance: 0.5, topRow: 3, bottomRow: 6, bridges: 2, rocks: 5 },
  // Its fire already makes long fights hard, so it grows more slowly.
  boss: { type: "dragon", cost: 7, growthShare: 0.3 },
  steadyLevels: 6, // before enemies start to grow
  healthGrowth: 0.1, // per level, as a share of their usual health
  attackGrowth: 0.07,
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

// Runs that start from a later chapter begin by choosing one of a few builds: the
// upgrades for the levels skipped, all at once. This share of them comes from the
// build's `core`, taken in turn, and the others are random.
const BUILD_CHOICES = 3;
const BUILD_CORE_SHARE = 2 / 3;
const BUILDS = {
  shadow: {
    icon: "🌑",
    name: "Shadow",
    text: "Strike from cover, then vanish",
    core: ["ambush", "slipAway", "boots"],
  },
  battleMage: {
    icon: "🩸",
    name: "Battle Mage",
    text: "Wade into the crowd and feed on it",
    core: ["cleave", "vampire", "vitality"],
  },
  stormCaller: {
    icon: "🌩️",
    name: "Storm Caller",
    text: "Herd them together, then strike them all from afar",
    core: ["chain", "longShot", "blade"],
  },
  windWarden: {
    icon: "🌪️",
    name: "Wind Warden",
    text: "Hurl enemies into rocks and rivers",
    core: ["knockback", "steady", "boots"],
  },
  skyHunter: {
    icon: "🦅",
    name: "Sky Hunter",
    text: "Pounce from afar, and be gone again",
    core: ["leap", "slipAway", "blade"],
  },
  duelist: {
    icon: "🗡️",
    name: "Duelist",
    text: "Wait for the moment, then land one perfect blow",
    core: ["ambush", "steady", "blade"],
  },
};

// After each level the player picks one of a few random upgrades. `special` ones
// change how you play; at least one is offered while there are any left.
//
// Those with a list of `levels` can be picked once per level, and the others any
// number of times. `apply` changes the hero for the rest of the run, and is
// called once for each level owned, from 1 up. Those with `from` are offered from
// just before that level on.
const UPGRADES = {
  blade: {
    icon: "⚔️",
    name: "Sharper Blade",
    text: "+3 attack",
    apply: (hero) => (hero.attack += 3),
  },
  vitality: {
    icon: "❤️",
    name: "Vitality",
    text: "+15 health",
    apply: (hero) => (hero.maxHealth += 15),
  },
  boots: {
    icon: "👟",
    name: "Swift Boots",
    levels: ["+1 move range", "+1 move range", "+1 move range"],
    apply: (hero) => (hero.moveRange += 1),
  },
  longShot: {
    icon: "🏹",
    name: "Long Shot",
    levels: ["Quick Strike: +1 range", "Quick Strike: +1 range", "Quick Strike: +1 range"],
    apply: (hero) => (hero.attacks.quick.range += 1),
  },
  steady: {
    icon: "🎯",
    name: "Steady Hands",
    levels: ["Heavy Blow: 90% accuracy", "Heavy Blow never misses"],
    apply: (hero, level) => (hero.attacks.heavy.hitChance = [0.9, 1][level - 1]),
  },
  vampire: {
    icon: "🧛",
    name: "Vampire",
    levels: [
      "Heal 5 when you kill an adjacent enemy",
      "Heal 10 when you kill an adjacent enemy",
      "Heal 15 when you kill an adjacent enemy",
    ],
    special: true,
    apply: (hero, level) => (hero.healOnKill = 5 * level),
  },
  ambush: {
    icon: "🌿",
    name: "Ambush",
    levels: [
      "Heavy Blow does 50% more damage if you weren't hurt since your last turn",
      "Heavy Blow does twice the damage if you weren't hurt since your last turn",
    ],
    special: true,
    apply: (hero, level) => (hero.attacks.heavy.ambush = 0.5 * level),
  },
  slipAway: {
    icon: "👣",
    name: "Slip Away",
    levels: ["After defeating an enemy, move up to 3 tiles", "After defeating an enemy, move up to 5 tiles"],
    special: true,
    apply: (hero, level) => (hero.slipAway = 1 + 2 * level),
  },
  chain: {
    icon: "⚡",
    name: "Chain Lightning",
    levels: [
      "Quick Strike jumps on to another enemy within 2 tiles",
      "Quick Strike jumps on twice, up to 3 tiles each time",
    ],
    special: true,
    apply: (hero, level) => (hero.attacks.quick.chain = { jumps: level, range: 1 + level }),
  },
  knockback: {
    icon: "💨",
    name: "Knockback",
    levels: [
      "Heavy Blow pushes 3 tiles; hitting something does your ⚔️ in damage",
      "Pushes 4 tiles; hitting something does 1.5 times your ⚔️",
      "Pushes 5 tiles; hitting something does twice your ⚔️",
    ],
    special: true,
    from: 7, // when there are rivers to push enemies into
    apply: (hero, level) => (hero.attacks.heavy.push = { tiles: 2 + level, slamMultiplier: 0.5 + level / 2 }),
  },
  cleave: {
    icon: "🌀",
    name: "Cleave",
    levels: ["Heavy Blow strikes every enemy in range", "Heavy Blow: range 2"],
    special: true,
    apply: (hero, level) => {
      hero.attacks.heavy.hitsAll = true;
      hero.attacks.heavy.range = level;
    },
  },
  leap: {
    icon: "🦘",
    name: "Leap",
    levels: ["New attack: jump next to an enemy and strike", "Leap: range 6", "Leap: more damage, and ready every second turn"],
    special: true,
    apply: (hero, level) => {
      hero.attacks.leap = {
        name: "Leap",
        multiplier: level >= 3 ? 2.5 : 2,
        hitChance: 1,
        range: level >= 2 ? 6 : 4,
        cooldown: level >= 3 ? 2 : 3, // 3 means usable every third turn
        isLeap: true, // jumps over rocks and lands next to the target
        color: "#c9a6ff",
        size: 18,
      };
    },
  },
};

// The emoji shown for each stat, and its explanation in the key.
const STATS = {
  health: { icon: "❤️", name: "Health", meaning: "At 0, the fighter is defeated" },
  attack: { icon: "⚔️", name: "Attack", meaning: "Strength; next to an attack's name, the damage it deals" },
  moveRange: { icon: "👟", name: "Move range", meaning: "Tiles a fighter can move per turn" },
  accuracy: { icon: "🎯", name: "Accuracy", meaning: "Chance that an attack hits" },
  attackRange: { icon: "🏹", name: "Attack range", meaning: "Tiles away an attack can reach" },
  healing: { icon: "💚", name: "Healing", meaning: "Health given to a hurt ally instead of attacking" },
  fire: { icon: "🔥", name: "Fire", meaning: "Marked tiles burn at the start of the dragon's next turn" },
  scorched: { icon: "♨️", name: "Scorched ground", meaning: "Burns you on each dragon turn you're standing on it" },
};
