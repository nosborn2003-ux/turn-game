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
  start: { row: 9, col: 4 },
  attacks: {
    quick: { name: "Quick Strike", multiplier: 0.75, hitChance: 1, range: 5, color: "#7fd4ff", size: 12 },
    heavy: { name: "Heavy Blow", multiplier: 2, hitChance: 0.75, range: 1, color: "#ffd56e", size: 22 },
  },
};

// `about` is shown the first time the player meets each type in a run.
const ENEMY_TYPES = {
  ogre: {
    name: "Ogre",
    about: "Walks up to you and swings a club. It hits hard but can miss, and only reaches the tile next to it. Wear it down from a distance.",
    sprite: "👹",
    color: "#ff8a5c",
    maxHealth: 60,
    attack: 12,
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
    about: "Very fast, but one Quick Strike defeats it. Don't let several of them surround you.",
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
    about: "Heals hurt allies instead of attacking. Defeat it first, or it will undo your work.",
    sprite: "🧚",
    color: "#7ff0d0",
    maxHealth: 24,
    attack: 4,
    moveRange: 3,
    keepsDistance: true,
    // Used instead of attacking whenever a hurt ally is in range.
    heal: { name: "Mend", amount: 6, range: 3, color: "#7ff0d0", size: 14 },
    attacks: {
      spark: { name: "Spark", multiplier: 1, hitChance: 0.8, range: 4, color: "#7ff0d0", size: 10 },
    },
  },
  dragon: {
    name: "Dragon",
    about: "Sets the ground around you on fire. Get off the 🔥 tiles before its next turn. Burned ground ♨️ keeps hurting you, so win before you run out of safe tiles.",
    sprite: "🐲",
    color: "#ffb03b",
    isBoss: true,
    maxHealth: 100,
    attack: 15,
    moveRange: 2,
    // Each turn it marks the ground around the hero, plus `spread` tiles next to
    // scorched ground. They burn at the start of its next turn and stay scorched,
    // so the hero can always dodge at first but runs out of room in a long fight.
    fire: { name: "Fire Blast", damage: 30, scorchDamage: 10, radius: 2, spread: 4 },
    attacks: {
      bite: { name: "Bite", multiplier: 1, hitChance: 0.8, range: 1, color: "#ffb03b", size: 18 },
    },
  },
};

// Each enemy can override its type's stats, such as `maxHealth`.
const LEVELS = [
  {
    name: "Lone Ogre",
    hint: "It only hits what's next to it.",
    enemies: [{ type: "ogre", maxHealth: 40, start: { row: 1, col: 5 } }],
  },
  {
    name: "Crossfire",
    hint: "Use the rocks as cover and chase the archers down.",
    enemies: [
      { type: "archer", start: { row: 1, col: 1 } },
      { type: "archer", start: { row: 0, col: 5 } },
      { type: "archer", start: { row: 1, col: 8 } },
    ],
  },
  {
    name: "Sword and Bow",
    hint: "Can you deal with one before the other gets to you?",
    enemies: [
      { type: "ogre", start: { row: 1, col: 4 } },
      { type: "archer", start: { row: 0, col: 8 } },
    ],
  },
  {
    name: "Goblin Swarm",
    hint: "Weak and fast. Don't get surrounded.",
    enemies: [
      { type: "goblin", start: { row: 1, col: 1 } },
      { type: "goblin", start: { row: 0, col: 3 } },
      { type: "goblin", start: { row: 1, col: 4 } },
      { type: "goblin", start: { row: 1, col: 5 } },
      { type: "goblin", start: { row: 0, col: 6 } },
      { type: "goblin", start: { row: 1, col: 8 } },
    ],
  },
  {
    name: "Field Medic",
    hint: "The healer undoes your work. Get to it first.",
    enemies: [
      { type: "ogre", start: { row: 2, col: 4 } },
      { type: "healer", start: { row: 0, col: 5 } },
    ],
  },
  {
    name: "The Dragon",
    hint: "Dodge the fire, and win before you run out of ground.",
    enemies: [
      { type: "dragon", start: { row: 1, col: 5 } },
      { type: "goblin", start: { row: 1, col: 2 } },
      { type: "goblin", start: { row: 1, col: 8 } },
    ],
  },
];

// The practice run. Its rocks and upgrade choices are fixed, so that they fit the
// hints in game.js.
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

// Rocks block both movement and attacks. They are placed at random each level.
const ROCK_COUNT = 8;

// `healing` is how much health the hero gets back after each level, and enemies
// do `enemyDamage` times their usual damage.
const DIFFICULTIES = {
  easy: { name: "Easy", text: "Weaker enemies, more healing", healing: 40, enemyDamage: 0.85 },
  normal: { name: "Normal", text: "The intended challenge", healing: 30, enemyDamage: 1 },
  hard: { name: "Hard", text: "Enemies hit harder", healing: 30, enemyDamage: 1.15 },
};

const UPGRADE_CHOICES = 3;

// After each level the player picks one of a few random upgrades. `apply`
// changes the hero for the rest of the run. `special` ones change how you play;
// at least one is always offered while there are any left.
const UPGRADES = {
  blade: {
    icon: "⚔️",
    name: "Sharper Blade",
    text: "+3 attack",
    apply: (hero) => (hero.attack += 3),
  },
  boots: {
    icon: "👟",
    name: "Swift Boots",
    text: "+1 move range",
    apply: (hero) => (hero.moveRange += 1),
  },
  longShot: {
    icon: "🏹",
    name: "Long Shot",
    text: "Quick Strike: +1 range",
    apply: (hero) => (hero.attacks.quick.range += 1),
  },
  steady: {
    icon: "🎯",
    name: "Steady Hands",
    text: "Heavy Blow: +15% accuracy",
    isAvailable: (hero) => hero.attacks.heavy.hitChance < 0.85,
    apply: (hero) => (hero.attacks.heavy.hitChance += 0.15),
  },
  vampire: {
    icon: "🧛",
    name: "Vampire",
    text: "Heal 5 when you kill an adjacent enemy",
    special: true,
    isAvailable: (hero) => hero.healOnKill === 0,
    apply: (hero) => (hero.healOnKill = 5),
  },
  knockback: {
    icon: "💨",
    name: "Knockback",
    text: "Heavy Blow pushes 3 tiles; 12 damage if they hit something",
    special: true,
    isAvailable: (hero) => !hero.attacks.heavy.push,
    apply: (hero) => (hero.attacks.heavy.push = { tiles: 3, slamDamage: 12 }),
  },
  cleave: {
    icon: "🌀",
    name: "Cleave",
    text: "Heavy Blow strikes every enemy in range",
    special: true,
    isAvailable: (hero) => !hero.attacks.heavy.hitsAll,
    apply: (hero) => (hero.attacks.heavy.hitsAll = true),
  },
  leap: {
    icon: "🦘",
    name: "Leap",
    text: "New attack: jump next to an enemy and strike",
    special: true,
    isAvailable: (hero) => !hero.attacks.leap,
    apply: (hero) => {
      hero.attacks.leap = {
        name: "Leap",
        multiplier: 1.5,
        hitChance: 1,
        range: 4,
        cooldown: 3, // usable every third turn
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
