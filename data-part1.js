// ============================================================================
// data-part1.js - Core Constants, Tiers, Merchant & Economy Helpers
// ============================================================================

const SUPABASE_URL = "https://ykqysczfjdgmknmtpajw.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_hhWfM0PSWiahVeAG8EtWmg_l3UGgiyP";
const SAVE_KEY = "kotd_kingdom_save_v6";
const SETTINGS_KEY = "kotd_settings_v6";

const DAY_DURATION = 600;
const NIGHT_DURATION = 300;

const WALL_TIERS = [
  { tier: "Wood", name: "Wooden Palisade", maxHp: 250, cost: { wood: 45, stone: 15 } },
  { tier: "Timber", name: "Reinforced Timber", maxHp: 600, cost: { wood: 110, stone: 60 } },
  { tier: "Stone", name: "Cobblestone Wall", maxHp: 1400, cost: { stone: 220, iron: 30 } },
  { tier: "Iron", name: "Ironclad Rampart", maxHp: 3200, cost: { stone: 420, iron: 120, copper: 40 } },
  { tier: "Steel", name: "Steel Bastion", maxHp: 7500, cost: { iron: 280, copper: 140, diamond: 25 } },
  { tier: "Diamond", name: "Diamond Citadel", maxHp: 18000, cost: { diamond: 90, uranium: 20 } },
  { tier: "Plutonium", name: "Aegis Energy Barrier", maxHp: 45000, cost: { uranium: 60, plutonium: 25 } }
];

const ARMOR_TIERS = [
  { name: "Cloth Tunic", dmg: 8, hp: 40, cost: { wood: 30, rawMeat: 15 } },
  { name: "Leather Jerkin", dmg: 14, hp: 75, cost: { wood: 65, rawMeat: 35, iron: 10 } },
  { name: "Iron Chainmail", dmg: 24, hp: 130, cost: { iron: 45, coal: 30 } },
  { name: "Copper Plate", dmg: 40, hp: 220, cost: { iron: 80, copper: 55 } },
  { name: "Diamond Mail", dmg: 70, hp: 400, cost: { diamond: 35, iron: 140 } },
  { name: "Isotope Exosuit", dmg: 130, hp: 800, cost: { uranium: 25, plutonium: 12 } }
];

const TELESCOPE_TIERS = [
  { level: 1, name: "Brass Spyglass", range: 1100, zoomMin: 0.55 },
  { level: 2, name: "Watchtower Lens", range: 1800, zoomMin: 0.42 },
  { level: 3, name: "Surveyor Refractor", range: 2600, zoomMin: 0.34 },
  { level: 4, name: "Astronomer Scope", range: 3600, zoomMin: 0.28 },
  { level: 5, name: "Deep-Realm Observatory", range: 5000, zoomMin: 0.22 }
];

const MERCHANT_TRADES = [
  { id: "m_wood_bundle", label: "Timber Caravan (+120 Wood)", give: { iron: 12 }, get: { wood: 120 } },
  { id: "m_stone_bundle", label: "Quarry Shipment (+120 Stone)", give: { iron: 12 }, get: { stone: 120 } },
  { id: "m_feast", label: "Royal Banquet (+45 Meals)", give: { wood: 80, stone: 60 }, get: { meals: 45 } },
  { id: "m_iron_ingots", label: "Smelted Iron (+35 Iron)", give: { wood: 140, coal: 40 }, get: { iron: 35 } },
  { id: "m_copper_coils", label: "Copper Spools (+25 Copper)", give: { iron: 30 }, get: { copper: 25 } },
  { id: "m_diamond_gem", label: "Uncut Diamond (+10 Diamond)", give: { iron: 75, copper: 45 }, get: { diamond: 10 } },
  { id: "m_relic_turret", label: "Relic: Turret Overdrive (+50% Tower DPS)", give: { diamond: 18, copper: 40 }, relic: "turretCore" },
  { id: "m_relic_harvest", label: "Relic: Golden Sickle (+25% Gather Rate)", give: { diamond: 15, iron: 60 }, relic: "goldenSickle" }
];

const BUILDING_DEFS = {
  lumberjack: { upgradeCost: () => getStationUpgradeCost("lumberjack") },
  mine: { upgradeCost: () => getStationUpgradeCost("mine") },
  butcher: { upgradeCost: () => getStationUpgradeCost("butcher") },
  kitchen: { upgradeCost: () => getStationUpgradeCost("kitchen") },
  camp: { upgradeCost: () => getStationUpgradeCost("camp") },
  smith: { upgradeCost: () => getStationUpgradeCost("smith") }
};

let game = null;
let isPaused = false;
let gameSpeed = 1;
let settings = {
  musicVolume: 0.35,
  sfxVolume: 0.5,
  muted: false,
  showFloatingText: true
};

function defaultGameState() {
  return {
    started: false,
    gameOver: false,
    day: 1,
    isNight: false,
    phaseTimer: DAY_DURATION,
    time: 0,
    happiness: 85,
    civilians: 5,
    soldiers: 0,
    babies: 0,
    babyGrowList: [],
    peakPop: 5,
    homes: 2,
    wallIndex: 0,
    wallHp: WALL_TIERS[0].maxHp,
    towers: 0,
    shrines: 0,
    telescopeLevel: 1,
    armorIndex: 0,
    campBuilt: false,
    smithBuilt: false,
    hospitalBuilt: false,
    hospitalLevel: 1,
    reactorBuilt: false,
    reactorFuelTimer: 0,
    trainTimer: 0,
    reproTimer: 0,
    campSpawnTimer: 15,
    enemiesDefeated: 0,
    bossesDefeated: 0,
    merchantActive: false,
    merchantLastDay: 0,
    merchantOfferedIds: [],
    relics: {},
    resources: {
      wood: 60,
      stone: 40,
      coal: 20,
      iron: 0,
      copper: 0,
      diamond: 0,
      uranium: 0,
      plutonium: 0,
      rawMeat: 15,
      meals: 25
    },
    workers: {
      lumberjack: 2,
      mine: 1,
      butcher: 1,
      kitchen: 1,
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
    enemies: [],
    abandonedCamps: [],
    activeRaid: null,
    savedAt: Date.now()
  };
}
function getTotalPop() {
  if (!game) return 5;
  return (game.civilians || 0) + (game.soldiers || 0) + (game.babies || 0);
}

function getMaxPop() {
  if (!game) return 8;
  return 2 + (game.homes || 2) * 4;
}

function getAssignedWorkers() {
  if (!game || !game.workers) return 0;
  return Object.values(game.workers).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

function getIdleWorkers() {
  if (!game) return 0;
  return Math.max(0, (game.civilians || 0) - getAssignedWorkers());
}

function getSoldierStats() {
  const idx = game ? game.armorIndex || 0 : 0;
  return ARMOR_TIERS[idx] || ARMOR_TIERS[0];
}

function getTelescopeTierInfo(level) {
  const lv = Math.max(1, Number(level) || (game ? game.telescopeLevel || 1 : 1));
  const preset = TELESCOPE_TIERS[lv - 1];
  const name = preset ? preset.name : `Aetherial Array Lv.${lv}`;
  const range = preset ? preset.range : 5000 + (lv - 5) * 1600;
  const zoomMin = preset ? preset.zoomMin : Math.max(0.08, 0.22 * Math.pow(0.88, lv - 5));
  const nextCost = {
    wood: Math.round(70 * Math.pow(1.5, lv - 1)),
    stone: Math.round(55 * Math.pow(1.5, lv - 1)),
    iron: lv >= 2 ? Math.round(20 * Math.pow(1.45, lv - 2)) : 0,
    copper: lv >= 3 ? Math.round(15 * Math.pow(1.45, lv - 3)) : 0,
    diamond: lv >= 4 ? Math.round(8 * Math.pow(1.4, lv - 4)) : 0
  };
  return {
    level: lv,
    name,
    range,
    zoomMin,
    cost: nextCost,
    nextCost,
    desc: `Reveals camps & online kingdoms up to ${range}m away`
  };
}

function getTelescopeCost() {
  return getTelescopeTierInfo().cost;
}

function calculateHappiness() {
  if (!game) return 80;
  let h = 65;
  h += (game.shrines || 0) * 8;
  if ((game.resources.meals || 0) > 10) h += 12;
  else if ((game.resources.meals || 0) <= 0 && (game.resources.rawMeat || 0) <= 0) h -= 25;
  if (getTotalPop() > getMaxPop()) h -= 15;
  if (game.isNight) h -= 5;
  return Math.max(10, Math.min(100, Math.round(h)));
}

function getEfficiencyMult() {
  if (!game) return 1;
  const happyMult = 0.75 + (calculateHappiness() / 100) * 0.4;
  const relicMult = game.relics && game.relics.goldenSickle ? 1.25 : 1.0;
  const reactorMult = (game.reactorFuelTimer || 0) > 0 ? 1.35 : 1.0;
  return Number((happyMult * relicMult * reactorMult).toFixed(2));
}

function getBuildingRateSummary(key) {
  if (!game) return "";
  const w = (game.workers && game.workers[key]) || 0;
  const lv = (game.levels && game.levels[key]) || 1;
  const eff = getEfficiencyMult();

  if (key === "lumberjack") {
    const rate = (w * 0.25 * (1 + (lv - 1) * 0.25) * eff).toFixed(2);
    return `+${rate} Wood/s (Cap: ∞)`;
  }
  if (key === "mine") {
    const st = (w * 0.18 * eff).toFixed(2);
    const co = (w * 0.20 * eff).toFixed(2);
    return `+${st} Stone/s, +${co} Coal/s`;
  }
  if (key === "butcher") {
    const rate = (w * 0.40 * (1 + (lv - 1) * 0.28) * eff).toFixed(2);
    return `+${rate} Raw Meat/s (Soft cap: 180)`;
  }
  if (key === "kitchen") {
    const rate = (w * 0.44 * 1.45 * (1 + (lv - 1) * 0.28) * eff).toFixed(2);
    return `+${rate} Meals/s (1.45x yield, soft cap: 220)`;
  }
  if (key === "camp") {
    return w > 0 ? `Auto-training Soldiers (15 Meals + 5 Iron)` : `Assign workers to auto-train Soldiers`;
  }
  if (key === "smith") {
    const rep = (w * (0.6 + lv * 0.25)).toFixed(2);
    return `Repairs +${rep} Wall HP/s`;
  }
  return "";
}

function canAfford(cost) {
  if (!game || !game.resources || !cost) return false;
  return Object.entries(cost).every(([resKey, amt]) => (game.resources[resKey] || 0) >= amt);
}

function spendCost(cost) {
  if (!canAfford(cost)) return false;
  Object.entries(cost).forEach(([resKey, amt]) => {
    game.resources[resKey] = Math.max(0, (game.resources[resKey] || 0) - amt);
  });
  return true;
}

function formatCost(cost) {
  if (!cost) return "Free";
  const labels = {
    wood: "Wood",
    stone: "Stone",
    coal: "Coal",
    iron: "Iron",
    copper: "Copper",
    diamond: "Diamond",
    uranium: "Uranium",
    plutonium: "Plutonium",
    rawMeat: "Raw Meat",
    meals: "Meals"
  };
  return Object.entries(cost)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${Math.ceil(v)} ${labels[k] || k}`)
    .join(", ");
}

function formatCostStr(cost) {
  return formatCost(cost);
}

function getHomeCost() {
  const n = game ? game.homes || 2 : 2;
  return { wood: Math.round(35 * Math.pow(1.35, n - 2)), stone: Math.round(15 * Math.pow(1.3, n - 2)) };
}

function getWallRepairCost() {
  return { wood: 15, stone: 10 };
}

function getTowerCost() {
  const n = game ? game.towers || 0 : 0;
  return { wood: Math.round(60 * Math.pow(1.4, n)), stone: Math.round(45 * Math.pow(1.4, n)), iron: n >= 1 ? 10 * n : 0 };
}

function getShrineCost() {
  const n = game ? game.shrines || 0 : 0;
  return { stone: Math.round(80 * Math.pow(1.45, n)), wood: Math.round(50 * Math.pow(1.35, n)) };
}

function getCampBuildCost() {
  return { wood: 90, stone: 60 };
}

function getSmithBuildCost() {
  return { stone: 110, wood: 70, coal: 25 };
}

function getHospitalCost() {
  const lv = game && game.hospitalBuilt ? game.hospitalLevel || 1 : 0;
  return { wood: Math.round(120 * Math.pow(1.5, lv)), stone: Math.round(90 * Math.pow(1.5, lv)), meals: 25 };
}

function getReactorBuildCost() {
  return { iron: 160, copper: 90, diamond: 25, uranium: 10 };
}

function getStationUpgradeCost(key) {
  const lv = (game && game.levels && game.levels[key]) || 1;
  const mult = Math.pow(1.55, lv - 1);

  if (key === "lumberjack") {
    return {
      wood: Math.round(45 * mult),
      stone: Math.round(30 * mult)
    };
  }
  if (key === "mine") {
    return {
      wood: Math.round(40 * mult),
      stone: Math.round(50 * mult),
      coal: lv >= 2 ? Math.round(20 * Math.pow(1.45, lv - 2)) : 0
    };
  }
  if (key === "butcher") {
    return {
      wood: Math.round(35 * mult),
      stone: Math.round(25 * mult),
      iron: lv >= 2 ? Math.round(12 * Math.pow(1.45, lv - 2)) : 0
    };
  }
  if (key === "kitchen") {
    return {
      stone: Math.round(40 * mult),
      coal: Math.round(25 * mult),
      iron: lv >= 2 ? Math.round(15 * Math.pow(1.45, lv - 2)) : 0
    };
  }
  if (key === "camp") {
    return {
      wood: Math.round(50 * mult),
      stone: Math.round(45 * mult),
      iron: Math.round(18 * Math.pow(1.45, lv - 1))
    };
  }
  if (key === "smith") {
    return {
      stone: Math.round(55 * mult),
      coal: Math.round(30 * mult),
      iron: Math.round(22 * Math.pow(1.45, lv - 1))
    };
  }

  return {
    wood: Math.round(45 * mult),
    stone: Math.round(40 * mult),
    iron: lv >= 2 ? Math.round(15 * Math.pow(1.45, lv - 2)) : 0
  };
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
