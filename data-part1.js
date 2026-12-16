// data-part1.js - Core constants, tiers, economy helpers & state defaults
const SETTINGS_KEY = "kotd_settings_v1";
const SAVE_KEY = "kotd_kingdom_save_v6";
const MUSIC_STATE_KEY = "kotd_music_state_v1";
const LEADERBOARD_KEY = "kotd_leaderboard_v1";

const DAY_DURATION = 600;
const NIGHT_DURATION = 300;
const IN_GAME_SONGS = [
  "song1.mp3", "song2.mp3", "song3.mp3", "song4.mp3", "song5.mp3",
  "song6.mp3", "song7.mp3", "song8.mp3", "song9.mp3", "song10.mp3"
];

let settings = {
  musicVolume: 0.7,
  musicMuted: false,
  sfxVolume: 0.8,
  sfxMuted: false,
  showFps: true,
  screenShake: true
};

let game = null;
let isPaused = false;
let gameSpeed = 1;

const MINE_TIERS = [
  { level: 1, name: "Stone & Coal Pit",  desc: "Mines Stone (0.18/s) & Coal (0.20/s) for cooking & smithing.", cost: null },
  { level: 2, name: "Iron Vein",         desc: "Adds 45% chance per tick for Iron.", cost: { wood: 55, stone: 45, coal: 20 } },
  { level: 3, name: "Copper Lode",       desc: "Adds 35% chance per tick for Copper.", cost: { wood: 95, stone: 85, iron: 20 } },
  { level: 4, name: "Diamond Deep",      desc: "Adds 25% chance per tick for Diamond.", cost: { stone: 160, iron: 45, copper: 30 } },
  { level: 5, name: "Uranium Core",      desc: "Adds 15% chance per tick for Uranium.", cost: { iron: 90, copper: 65, diamond: 18 } },
  { level: 6, name: "Plutonium Reactor", desc: "MAX: Adds 10% chance per tick for Plutonium.", cost: { iron: 160, diamond: 40, uranium: 15 } }
];

const WALL_TIERS = [
  { tier: "Wood",      maxHp: 100,  desc: "Survives 100 zombie hits.", cost: null },
  { tier: "Stone",     maxHp: 500,  desc: "Survives 500 zombie hits. Expands courtyard space.", cost: { wood: 60, stone: 50 } },
  { tier: "Iron",      maxHp: 1000, desc: "Survives 1,000 zombie hits. Expands courtyard space.", cost: { stone: 120, iron: 35 } },
  { tier: "Diamond",   maxHp: 2500, desc: "Survives 2,500 zombie hits. Expands courtyard space.", cost: { iron: 80, copper: 50, diamond: 20 } },
  { tier: "Plutonium", maxHp: 5000, desc: "MAX WALL: Survives 5,000 zombie hits & massive courtyard.", cost: { diamond: 45, uranium: 20, plutonium: 10 } }
];

const ARMOR_TIERS = [
  { name: "Cloth Tunic",    hp: 40,  dps: 1.4, desc: "Basic guard gear (40 HP, 1.4 DPS).", cost: null },
  { name: "Leather & Wood", hp: 75,  dps: 2.2, desc: "Reinforced shields (75 HP, 2.2 DPS).", cost: { wood: 50, stone: 30 } },
  { name: "Iron Plate",     hp: 130, dps: 3.5, desc: "Forged iron armor (130 HP, 3.5 DPS).", cost: { iron: 35, coal: 25 } },
  { name: "Diamond Mail",   hp: 220, dps: 5.5, desc: "Crystal-edged blades (220 HP, 5.5 DPS).", cost: { iron: 60, copper: 40, diamond: 15 } },
  { name: "Plutonium Exo",  hp: 400, dps: 9.0, desc: "MAX ARMOR: Irradiated suit (400 HP, 9.0 DPS).", cost: { diamond: 35, uranium: 15, plutonium: 8 } }
];

const TELESCOPE_TIERS = [
  { level: 1, name: "Brass Spyglass",     zoom: 0.78, range: 1, desc: "Zooms out map & spots nearby Tier 1 Abandoned Camps.", cost: { wood: 50, stone: 35, copper: 8 } },
  { level: 2, name: "Iron Observatory",   zoom: 0.64, range: 2, desc: "Wider zoom & spots Tier 2 Abandoned Camps with rare ores.", cost: { stone: 95, iron: 28, copper: 16 } },
  { level: 3, name: "Crystal Lens Tower", zoom: 0.52, range: 3, desc: "Deep wilderness view & spots Tier 3 Camps with more survivors.", cost: { iron: 65, copper: 35, diamond: 12 } },
  { level: 4, name: "Arcane Star-Scope",  zoom: 0.42, range: 4, desc: "MAX RANGE: Reveals the entire valley & Tier 4 High-Loot Ruins.", cost: { diamond: 28, uranium: 12, plutonium: 4 } }
];

const BUILDING_DEFS = {
  lumberjack: {
    name: "Lumberjack",
    desc: "Chops wood during daylight (+25%/lv).",
    upgradeCost: (l) => ({ wood: 35 * l, stone: 20 * l })
  },
  mine: {
    name: "Mine",
    desc: "Mines Stone & Coal at Tier 1. Higher tiers add % chances for Iron, Copper, Diamond, Uranium & Plutonium.",
    upgradeCost: (l) => (l < MINE_TIERS.length ? MINE_TIERS[l].cost : null)
  },
  butcher: {
    name: "Butcher",
    desc: "Hunts Raw Meat during daylight (+25%/lv). Raw Meat spoils quickly if not cooked!",
    upgradeCost: (l) => ({ wood: 30 * l, stone: 25 * l })
  },
  kitchen: {
    name: "Kitchen",
    desc: "Cooks 1 Raw Meat + 1 Coal into 1 Meal during daylight. Meals spoil much slower than Raw Meat.",
    upgradeCost: (l) => ({ wood: 40 * l, stone: 30 * l, coal: 15 * l })
  },
  camp: {
    name: "Training Camp",
    desc: "Trains Adult civilians into Soldiers who guard outside & raid Abandoned Camps.",
    upgradeCost: (l) => ({ wood: 50 * l, stone: 40 * l, iron: l >= 2 ? 15 * (l - 1) : 0 })
  },
  smith: {
    name: "Blacksmith",
    desc: "Forges Armor (+15% Soldier DPS/lv). Workers add +5% Soldier DPS each & slowly repair Wall HP during daylight.",
    upgradeCost: (l) => ({ wood: 55 * l, stone: 45 * l, coal: 20 * l, iron: l >= 2 ? 15 * (l - 1) : 0 })
  }
};

const MERCHANT_TRADES = [
  { id: "copper_for_iron", title: "Smelt Trade: 12 Iron", desc: "Exchange 15 Copper ingots for 12 refined Iron.", cost: { copper: 15 }, give: { res: { iron: 12 } } },
  { id: "copper_for_meals", title: "Caravan Rations: 14 Meals", desc: "Trade 10 Copper for 14 preserved traveler meals.", cost: { copper: 10 }, give: { res: { meals: 14 } } },
  { id: "diamond_for_uranium", title: "Isotope Exchange: 6 Uranium", desc: "Trade 8 Diamonds for 6 enriched Uranium rods.", cost: { diamond: 8 }, give: { res: { uranium: 6 } } },
  { id: "uranium_for_plutonium", title: "Core Synthesis: 4 Plutonium", desc: "Trade 8 Uranium + 10 Copper for 4 Plutonium.", cost: { uranium: 8, copper: 10 }, give: { res: { plutonium: 4 } } },
  { id: "hire_mercenary", title: "Hire Mercenary Soldier (+1)", desc: "Recruit a seasoned mercenary directly to your guard.", cost: { copper: 12, meals: 10 }, give: { soldiers: 1 } },
  { id: "hire_elite_squad", title: "Elite Guard Squad (+2 Soldiers)", desc: "Hire 2 battle-hardened guards for Diamond & Meals.", cost: { diamond: 6, meals: 15 }, give: { soldiers: 2 } },
  { id: "relic_turret_core", title: "Relic: Arcane Turret Core", desc: "PERMANENT: Watchtowers deal +50% damage every night.", cost: { diamond: 12, uranium: 4 }, give: { relic: "turretCore" }, oneTime: true },
  { id: "relic_morale_banner", title: "Relic: Ancient Morale Banner", desc: "PERMANENT: Boosts Kingdom Happiness & Efficiency by +10%.", cost: { copper: 20, diamond: 6 }, give: { relic: "moraleBanner" }, oneTime: true }
];

function generateAbandonedCamps(maxTier, existingCamps = []) {
  const camps = existingCamps.filter((c) => !c.cleared);
  const targetCount = Math.min(8, 2 + maxTier * 2);
  const campNames = [
    "Collapsed Logging Outpost",
    "Overgrown Roadside Camp",
    "Abandoned Miner's Shack",
    "Ruined Watchpost",
    "Shattered Caravan",
    "Forgotten Bunker",
    "Old Quarry Encampment",
    "Cursed Border Ruins"
  ];

  let attempts = 0;
  while (camps.length < targetCount && attempts < 50) {
    attempts++;
    const tier = Math.min(maxTier, 1 + Math.floor(Math.random() * maxTier));
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.36 + tier * 0.03 + Math.random() * 0.025;

    if (camps.some((c) => Math.abs(c.angle - angle) < 0.45 && Math.abs(c.dist - dist) < 0.08)) continue;

    const zHp = 35 + tier * 40 + Math.floor(Math.random() * 25);
    const zCount = 2 + tier * 2;
    const survivors = Math.random() < (0.45 + tier * 0.1) ? (tier >= 3 && Math.random() < 0.4 ? 2 : 1) : 0;

    const loot = {
      wood: 25 * tier + Math.floor(Math.random() * 20),
      stone: 20 * tier + Math.floor(Math.random() * 15),
      meals: 4 + tier * 3
    };
    if (tier >= 2) loot.iron = 8 * tier + Math.floor(Math.random() * 8);
    if (tier >= 2) loot.copper = 6 * tier + Math.floor(Math.random() * 6);
    if (tier >= 3) loot.diamond = 3 + tier * 2;
    if (tier >= 4) loot.uranium = 2 + Math.floor(Math.random() * 3);

    camps.push({
      id: `camp_${Date.now()}_${Math.floor(Math.random() * 99999)}`,
      name: campNames[Math.floor(Math.random() * campNames.length)],
      tier,
      angle,
      dist,
      enemyHp: zHp,
      enemyMaxHp: zHp,
      enemies: zCount,
      survivors,
      loot,
      cleared: false
    });
  }
  return camps;
}

function defaultGameState() {
  return {
    runId: `run_${Date.now()}_${Math.floor(Math.random() * 99999)}`,
    lastSavedAt: Date.now(),
    day: 1,
    isNight: false,
    phaseTimer: DAY_DURATION,
    civilians: 5,
    babies: 0,
    babyGrowList: [],
    soldiers: 0,
    soldierHpPool: 0,
    trainProgress: 0,
    homes: 2,
    shrines: 0,
    towers: 0,
    telescopeLevel: 0,
    abandonedCamps: [],
    activeRaid: null,
    hospitalBuilt: false,
    hospitalLevel: 1,
    reproProgress: 0,
    reactorBuilt: false,
    reactorFuelTimer: 0,
    campBuilt: false,
    smithBuilt: false,
    armorIndex: 0,
    happiness: 80,
    relics: { turretCore: false, moraleBanner: false },
    merchantHere: true,
    merchantTrades: [],
    resources: {
      wood: 45, stone: 25, coal: 12, iron: 0, copper: 0,
      diamond: 0, uranium: 0, plutonium: 0, rawMeat: 10, meals: 10
    },
    wallIndex: 0,
    wallHp: 100,
    workers: { lumberjack: 0, mine: 0, butcher: 0, kitchen: 0, camp: 0, smith: 0 },
    levels: { lumberjack: 1, mine: 1, butcher: 1, kitchen: 1, camp: 1, smith: 1 },
    nightZombieHp: 0,
    nightZombieMaxHp: 0,
    isBossNight: false,
    bossHp: 0,
    bossMaxHp: 0,
    infectionTimer: 0,
    enemiesDefeated: 0,
    bossesDefeated: 0,
    peakPop: 5,
    runRecorded: false,
    lastLog: "Outpost founded! Build a Telescope Tower to scout Abandoned Camps in the wilderness."
  };
}
