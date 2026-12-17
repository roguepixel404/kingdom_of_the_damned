// data-part1.js - Core constants, infinite telescope tiers, economy helpers & state defaults
const SETTINGS_KEY = "kotd_settings_v1";
const SAVE_KEY = "kotd_kingdom_save_v6";
const MUSIC_STATE_KEY = "kotd_music_state_v1";
const LEADERBOARD_KEY = "kotd_leaderboard_v1";

const SUPABASE_URL = "https://ykqysczfjdgmknmtpajw.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_hhWfM0PSWiahVeAG8EtWmg_l3UGgiyP";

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
let onlineNeighbors = [];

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

const BASE_TELESCOPE_TIERS = [
  { level: 1, name: "Brass Spyglass",     zoom: 0.78, range: 1, desc: "Zooms out map & spots nearby Tier 1 Abandoned Camps + nearby Neighbor Kingdoms.", cost: { wood: 50, stone: 35, copper: 8 } },
  { level: 2, name: "Iron Observatory",   zoom: 0.64, range: 2, desc: "Wider zoom & spots Tier 2 Abandoned Camps + distant Neighbor Kingdoms.", cost: { stone: 95, iron: 28, copper: 16 } },
  { level: 3, name: "Crystal Lens Tower", zoom: 0.52, range: 3, desc: "Deep wilderness view & spots Tier 3 Camps with more survivors.", cost: { iron: 65, copper: 35, diamond: 12 } },
  { level: 4, name: "Arcane Star-Scope",  zoom: 0.42, range: 4, desc: "Reveals Tier 4 High-Loot Ruins & distant realms (upgradeable infinitely!).", cost: { diamond: 28, uranium: 12, plutonium: 4 } }
];

function getTelescopeTierInfo(lvl) {
  if (lvl <= 0) return null;
  if (lvl <= BASE_TELESCOPE_TIERS.length) return BASE_TELESCOPE_TIERS[lvl - 1];
  const extra = lvl - BASE_TELESCOPE_TIERS.length;
  const zoom = Math.max(0.18, Number((0.42 * Math.pow(0.88, extra)).toFixed(3)));
  return {
    level: lvl,
    name: `Astral Void-Scope Lv.${lvl}`,
    zoom,
    range: lvl,
    desc: `Infinite Scope Lv.${lvl}: Zooms out to ${(zoom * 100).toFixed(0)}% & reveals Tier ${lvl} High-Loot Ruins + far neighbor realms.`,
    cost: {
      diamond: 28 + extra * 14,
      uranium: 12 + extra * 6,
      plutonium: 4 + extra * 3
    }
  };
}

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

// ============================================================================
// CORE STATE DEFAULTS, ECONOMY HELPERS & COST GETTERS
// ============================================================================

function defaultGameState() {
  return {
    started: false,
    gameOver: false,
    day: 1,
    isNight: false,
    phaseTimer: DAY_DURATION,
    time: 0,
    wallIndex: 0,
    wallHp: WALL_TIERS[0].maxHp,
    homes: 2,
    towers: 0,
    shrines: 0,
    telescopeLevel: 0,
    armorIndex: 0,
    campBuilt: false,
    smithBuilt: false,
    hospitalBuilt: false,
    hospitalLevel: 1,
    reactorBuilt: false,
    reactorFuelTimer: 0,
    civilians: 5,
    babies: 0,
    soldiers: 0,
    peakPop: 5,
    happiness: 80,
    enemiesDefeated: 0,
    bossesDefeated: 0,
    trainTimer: 0,
    reproTimer: 0,
    campSpawnTimer: 15,
    merchantActive: false,
    merchantLastDay: 0,
    merchantOfferedIds: [],
    resources: {
      wood: 60,
      stone: 40,
      coal: 25,
      iron: 0,
      copper: 0,
      diamond: 0,
      uranium: 0,
      plutonium: 0,
      rawMeat: 15,
      meals: 10
    },
    workers: {
      lumberjack: 0,
      mine: 0,
      butcher: 0,
      kitchen: 0,
      camp: 0,
      smith: 0
    },
    levels: {
      lumberjack: 1,
      mine: 1,
      butcher: 1,
      kitchen: 1,
      camp: 1,
      smith: 1
    },
    relics: {
      turretCore: false,
      moraleBanner: false
    },
    babyGrowList: [],
    abandonedCamps: [],
    enemies: [],
    activeRaid: null,
    savedAt: Date.now()
  };
}

function getTotalPop() {
  if (!game) return 5;
  return (game.civilians || 0) + (game.babies || 0) + (game.soldiers || 0);
}

function canAfford(cost) {
  if (!cost || !game || !game.resources) return false;
  for (const [res, amt] of Object.entries(cost)) {
    if ((amt || 0) > 0 && Math.floor(game.resources[res] || 0) < amt) {
      return false;
    }
  }
  return true;
}

function spendCost(cost) {
  if (!cost || !game || !game.resources) return;
  for (const [res, amt] of Object.entries(cost)) {
    if ((amt || 0) > 0) {
      game.resources[res] = Math.max(0, (game.resources[res] || 0) - amt);
    }
  }
}

function formatCost(cost) {
  if (!cost) return "MAX";
  const icons = {
    wood: "🪵", stone: "🪨", coal: "⚫", iron: "⚙️",
    copper: "🟠", diamond: "💎", uranium: "☢️", plutonium: "⚛️",
    rawMeat: "🥩", meals: "🍲"
  };
  return Object.entries(cost)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${icons[k] || k} ${Math.floor(v)}`)
    .join("  ");
}

function calculateHappiness() {
  if (!game) return 80;
  let happy = 70;
  happy += (game.homes || 2) * 2;
  happy += (game.shrines || 0) * 6;
  if (game.hospitalBuilt) happy += 5 + (game.hospitalLevel || 1) * 2;
  if (game.relics && game.relics.moraleBanner) happy += 10;

  const totalFood = (game.resources ? (game.resources.meals || 0) + (game.resources.rawMeat || 0) : 0);
  if (totalFood <= 0) happy -= 25;
  else if (totalFood >= getTotalPop() * 2) happy += 5;

  const maxPop = (game.homes || 2) * 4;
  if (getTotalPop() > maxPop) happy -= 15;

  return Math.max(10, Math.min(100, Math.round(happy)));
}

function getEfficiencyMult() {
  if (!game) return 1.0;
  const happy = calculateHappiness();
  let mult = 0.6 + (happy / 100) * 0.5;
  mult += (game.shrines || 0) * 0.03;
  if (game.reactorBuilt && (game.reactorFuelTimer || 0) > 0) mult += 0.30;
  if (game.relics && game.relics.moraleBanner) mult += 0.10;
  return Number(mult.toFixed(2));
}

function getBuildingRateSummary(key) {
  if (!game) return "";
  const w = (game.workers && game.workers[key]) || 0;
  const lv = (game.levels && game.levels[key]) || 1;
  const eff = getEfficiencyMult();
  if (key === "lumberjack") {
    const rate = (w * 0.25 * (1 + (lv - 1) * 0.25) * eff).toFixed(2);
    return `Output: +${rate} Wood/s`;
  }
  if (key === "mine") {
    const tierInfo = MINE_TIERS[Math.min(MINE_TIERS.length - 1, lv - 1)];
    const stone = (w * 0.18 * eff).toFixed(2);
    const coal = (w * 0.20 * eff).toFixed(2);
    return `${tierInfo.name}: +${stone} Stone/s, +${coal} Coal/s`;
  }
  if (key === "butcher") {
    const rate = (w * 0.22 * (1 + (lv - 1) * 0.25) * eff).toFixed(2);
    return `Output: +${rate} Raw Meat/s`;
  }
  if (key === "kitchen") {
    const rate = (w * 0.24 * (1 + (lv - 1) * 0.25) * eff).toFixed(2);
    return `Cooks: up to ${rate} Meals/s`;
  }
  if (key === "camp") {
    if (!game.campBuilt) return "Build Training Camp to unlock";
    return w > 0 ? `Training Soldier (${w} trainer${w > 1 ? "s" : ""})` : "Assign trainers to recruit Soldiers";
  }
  if (key === "smith") {
    if (!game.smithBuilt) return "Build Blacksmith to unlock";
    const rep = (w * (0.6 + lv * 0.25)).toFixed(1);
    return `Repairs +${rep} Wall HP/s & +${(lv - 1) * 15 + w * 5}% DPS`;
  }
  return "";
}

function getHomeCost() {
  const n = game ? (game.homes || 2) : 2;
  const extra = Math.max(0, n - 2);
  return { wood: 35 + extra * 20, stone: 20 + extra * 15 };
}

function getWallRepairCost() {
  if (!game) return { wood: 10, stone: 10 };
  const wallTier = WALL_TIERS[game.wallIndex] || WALL_TIERS[0];
  const missing = Math.max(0, wallTier.maxHp - Math.ceil(game.wallHp));
  if (missing <= 0) return null;
  const scale = Math.max(1, Math.ceil(missing / 50));
  return { wood: 8 * scale, stone: 6 * scale };
}

function getTowerCost() {
  const n = game ? (game.towers || 0) : 0;
  return { wood: 45 + n * 25, stone: 35 + n * 20, iron: n >= 2 ? 10 * (n - 1) : 0 };
}

function getShrineCost() {
  const n = game ? (game.shrines || 0) : 0;
  return { stone: 40 + n * 25, copper: 10 + n * 8 };
}

function getCampBuildCost() {
  return { wood: 65, stone: 50, coal: 15 };
}

function getSmithBuildCost() {
  return { wood: 75, stone: 60, coal: 25 };
}

function getHospitalCost() {
  if (!game || !game.hospitalBuilt) {
    return { wood: 80, stone: 65, meals: 15 };
  }
  const lv = game.hospitalLevel || 1;
  return { wood: 60 * lv, stone: 50 * lv, iron: 15 * lv };
}

function getReactorBuildCost() {
  return { stone: 200, iron: 90, copper: 60, diamond: 20, uranium: 10 };
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      settings = { ...settings, ...JSON.parse(raw) };
    }
  } catch (e) {}
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {}
}
