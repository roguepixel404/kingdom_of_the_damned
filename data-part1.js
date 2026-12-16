// data-part1.js - Supabase REST config, core constants, tiers & economy helpers
const SETTINGS_KEY = "kotd_settings_v1";
const SAVE_KEY = "kotd_kingdom_save_v6";
const MUSIC_STATE_KEY = "kotd_music_state_v1";
const LEADERBOARD_KEY = "kotd_leaderboard_v1";

// =========================================================
// SUPABASE CONFIG (NATIVE PUBLISHABLE KEY)
// =========================================================
const SUPABASE_URL = "https://ykqysczfjdgmknmtpajw.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_hhWfM0PSWiahVeAG8EtWmg_l3UGgiyP";

function sbHeaders(extra = {}) {
  return {
    apikey: SUPABASE_ANON_KEY,
    "Content-Type": "application/json",
    ...extra
  };
}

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
  { tier: "Stone",     maxHp: 500,  desc: "Survives 500 zombie hits & expands courtyard space.", cost: { wood: 60, stone: 50 } },
  { tier: "Iron",      maxHp: 1000, desc: "Survives 1,000 zombie hits & expands courtyard space.", cost: { stone: 120, iron: 35 } },
  { tier: "Diamond",   maxHp: 2500, desc: "Survives 2,500 zombie hits & expands courtyard space.", cost: { iron: 80, copper: 50, diamond: 20 } },
  { tier: "Plutonium", maxHp: 5000, desc: "MAX WALL: Survives 5,000 zombie hits & max courtyard space.", cost: { diamond: 45, uranium: 20, plutonium: 10 } }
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
    desc: "Hunts Raw Meat during daylight (+25%/lv). Raw Meat spoils faster if left uncooked!",
    upgradeCost: (l) => ({ wood: 30 * l, stone: 25 * l })
  },
  kitchen: {
    name: "Kitchen",
    desc: "Cooks 1 Raw Meat + 1 Coal into 1 Meal during daylight (Meals spoil much slower than Raw Meat).",
    upgradeCost: (l) => ({ wood: 40 * l, stone: 30 * l, coal: 15 * l })
  },
  camp: {
    name: "Training Camp",
    desc: "Trains Adult civilians into Soldiers who guard outside & raid Abandoned Camps.",
    upgradeCost: (l) => ({ wood: 50 * l, stone: 40 * l, iron: l >= 2 ? 15 * (l - 1) : 0 })
  },
  smith: {
    name: "Blacksmith",
    desc: "Forges & maintains Soldier Armor (+15% Soldier DPS/lv). Workers add +5% DPS (night & raids) and slowly repair the Wall during daylight!",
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

function canAfford(c) {
  return c && game && Object.entries(c).every(([k, v]) => v <= 0 || (game.resources[k] || 0) >= v);
}
function spendCost(c) {
  if (c && game) Object.entries(c).forEach(([k, v]) => { if (v > 0) game.resources[k] -= v; });
}
function formatCost(c) {
  if (!c) return "MAX";
  const names = {
    wood: "Wood", stone: "Stone", coal: "Coal", iron: "Iron",
    copper: "Copper", diamond: "Diamond", uranium: "Uranium",
    plutonium: "Plutonium", rawMeat: "Raw Meat", meals: "Meals"
  };
  return Object.entries(c)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${v} ${names[k] || k}`)
    .join(", ");
}

function rollMerchantTrades() {
  const pool = [...MERCHANT_TRADES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 4).map((t) => t.id);
}

const getAssignedCount = () => (game ? Object.values(game.workers).reduce((a, b) => a + b, 0) : 0);
const getIdleCount = () => (game ? Math.max(0, game.civilians - getAssignedCount()) : 0);
const getTotalPop = () => (game ? game.civilians + game.babies + game.soldiers : 0);
const formatTime = (sec) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

const getHomeCost = () => {
  const x = Math.max(0, (game ? game.homes : 2) - 2);
  return { wood: 45 + x * 25, stone: 25 + x * 15 };
};
const getShrineCost = () => {
  const s = game ? (game.shrines || 0) : 0;
  return { stone: 35 + s * 25, copper: 12 + s * 10 };
};
const getTowerCost = () => {
  const t = game ? game.towers : 0;
  return { wood: 55 + t * 30, stone: 45 + t * 25, iron: t >= 2 ? 15 * (t - 1) : 0 };
};
const getTelescopeCost = () => {
  const lvl = game ? (game.telescopeLevel || 0) : 0;
  if (lvl >= TELESCOPE_TIERS.length) return null;
  return TELESCOPE_TIERS[lvl].cost;
};
const getHospitalCost = () =>
  !game || !game.hospitalBuilt
    ? { wood: 80, stone: 60, coal: 20 }
    : { wood: 70 * game.hospitalLevel, stone: 60 * game.hospitalLevel, iron: 20 * game.hospitalLevel };
const getReactorBuildCost = () => ({ stone: 140, copper: 45, diamond: 12, uranium: 4 });
const getCampBuildCost = () => ({ wood: 65, stone: 45 });
const getSmithBuildCost = () => ({ wood: 70, stone: 55, coal: 25 });

function getWallRepairCost() {
  if (!game) return null;
  const miss = Math.max(0, WALL_TIERS[game.wallIndex].maxHp - game.wallHp);
  if (miss <= 0) return null;
  if (game.wallIndex === 0) return { wood: Math.max(5, Math.ceil(miss * 0.2)) };
  if (game.wallIndex === 1) return { stone: Math.max(5, Math.ceil(miss * 0.1)) };
  return { iron: Math.max(2, Math.ceil(miss * 0.03)) };
}

function calculateHappiness() {
  if (!game) return 80;
  let score = 55;
  const maxPop = game.homes * 4;
  const pop = getTotalPop();
  if (maxPop > pop) score += Math.min(15, (maxPop - pop) * 3);
  if (game.resources.meals >= pop) score += 10;
  else if (game.resources.meals <= 0) score -= 20;

  const wallMax = WALL_TIERS[game.wallIndex].maxHp;
  if (game.wallHp >= wallMax * 0.8) score += 8;
  else if (game.wallHp <= 0) score -= 18;

  if (game.hospitalBuilt) score += 5;
  if (game.soldiers > 0) score += Math.min(8, game.soldiers * 2);
  score += (game.shrines || 0) * 6;
  if (game.relics && game.relics.moraleBanner) score += 10;

  return Math.max(10, Math.min(100, Math.round(score)));
}

function getEfficiencyMult() {
  if (!game) return 1;
  const happyMult = calculateHappiness() / 100;
  const reactorMult = (game.reactorFuelTimer || 0) > 0 ? 1.3 : 1.0;
  return happyMult * reactorMult;
}

function getBuildingRateSummary(key) {
  if (!game) return "";
  if (key === "camp" && !game.campBuilt) return "Locked — Build Training Camp first";
  if (key === "smith" && !game.smithBuilt) return "Locked — Build Blacksmith first";
  const l = game.levels[key];
  const m = (1 + (l - 1) * 0.25) * getEfficiencyMult();
  if (key === "lumberjack") return `${(0.25 * m).toFixed(2)} Wood/s per worker`;
  if (key === "mine") return `${MINE_TIERS[l - 1].name} (${(0.18 * getEfficiencyMult()).toFixed(2)} Stone, ${(0.20 * getEfficiencyMult()).toFixed(2)} Coal/s)`;
  if (key === "butcher") return `${(0.22 * m).toFixed(2)} Raw Meat/s per worker (spoils fast!)`;
  if (key === "kitchen") return `1 Meat + 1 Coal → 1 Meal (${(0.24 * m).toFixed(2)}/s)`;
  if (key === "camp") return `Trains Soldier every ${Math.max(8, Math.round((22 - (l - 1) * 3) / Math.max(0.2, getEfficiencyMult())))}s`;
  if (key === "smith") {
    const w = game.workers.smith || 0;
    const dpsPct = (l - 1) * 15 + w * 5;
    const repRate = (w * 0.6 * getEfficiencyMult()).toFixed(1);
    return `+${dpsPct}% Soldier DPS · Repairs ${repRate} Wall HP/s`;
  }
  return "";
}
