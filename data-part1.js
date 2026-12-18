// ============================================================================
// data-part1.js - Core Constants, Tiers, Might System, Rebuild Rally & Economy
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
  { level: 1, name: "Brass Spyglass", range: 1100, zoomMin: 0.52 },
  { level: 2, name: "Watchtower Lens", range: 1800, zoomMin: 0.40 },
  { level: 3, name: "Surveyor Refractor", range: 2600, zoomMin: 0.30 },
  { level: 4, name: "Astronomer Scope", range: 3600, zoomMin: 0.22 },
  { level: 5, name: "Deep-Realm Observatory", range: 5000, zoomMin: 0.16 }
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
    peakMight: 0,
    currentHordeMight: 0,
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

function getWallTierInfo(idx) {
  const i = Math.max(0, Number(idx) || 0);
  if (i < WALL_TIERS.length) return WALL_TIERS[i];
  const extra = i - (WALL_TIERS.length - 1);
  const base = WALL_TIERS[WALL_TIERS.length - 1];
  return {
    tier: `Aegis +${extra}`,
    name: `Aegis Energy Barrier +${extra}`,
    maxHp: Math.round(base.maxHp * Math.pow(1.65, extra)),
    cost: {
      diamond: Math.round(90 * Math.pow(1.4, extra)),
      uranium: Math.round(60 * Math.pow(1.45, extra)),
      plutonium: Math.round(25 * Math.pow(1.45, extra))
    }
  };
}

function getArmorTierInfo(idx) {
  const i = Math.max(0, Number(idx) || 0);
  if (i < ARMOR_TIERS.length) return ARMOR_TIERS[i];
  const extra = i - (ARMOR_TIERS.length - 1);
  const base = ARMOR_TIERS[ARMOR_TIERS.length - 1];
  return {
    name: `Isotope Exosuit +${extra}`,
    dmg: Math.round(base.dmg * Math.pow(1.45, extra)),
    hp: Math.round(base.hp * Math.pow(1.45, extra)),
    cost: {
      diamond: Math.round(45 * Math.pow(1.4, extra)),
      uranium: Math.round(25 * Math.pow(1.45, extra)),
      plutonium: Math.round(12 * Math.pow(1.45, extra))
    }
  };
}

function getSoldierStats() {
  const armor = getArmorTierInfo(game ? game.armorIndex || 0 : 0);
  const smithLv = game && game.levels ? (game.levels.smith || 1) : 1;
  const smithWorkers = game && game.workers ? (game.workers.smith || 0) : 0;
  const mult = 1 + (smithLv - 1) * 0.15 + smithWorkers * 0.05;
  const baseDps = armor.dps || armor.dmg || 8;
  return {
    hp: armor.hp,
    dmg: Number((baseDps * mult).toFixed(1))
  };
}

function getTelescopeTierInfo(level) {
  const lv = Math.max(1, Number(level) || (game ? game.telescopeLevel || 1 : 1));
  const preset = TELESCOPE_TIERS[lv - 1];
  const name = preset ? preset.name : `Aetherial Array Lv.${lv}`;
  const range = preset ? preset.range : 5000 + (lv - 5) * 1600;
  const zoomMin = preset ? preset.zoomMin : Math.max(0.08, 0.16 * Math.pow(0.88, lv - 5));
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

// ============================================================================
// MIGHT & REBUILD RALLY SYSTEM
// ============================================================================

function getMightBreakdown() {
  if (!game) {
    return {
      total: 0,
      soldiers: 0,
      armor: 0,
      walls: 0,
      towers: 0,
      boosts: 0,
      boostMult: 1
    };
  }

  const soldiers = Math.max(0, Number(game.soldiers) || 0);
  const armorIdx = Math.max(0, Number(game.armorIndex) || 0);
  const sStats = getSoldierStats();

  // Soldiers + Soldier Damage contribution
  const soldierPower = soldiers * (sStats.dmg * 8 + sStats.hp * 0.6);

  // Armor tier & Blacksmith forge bonus
  const smithLv = (game.levels && game.levels.smith) || 1;
  const armorPower = armorIdx * 120 + (game.smithBuilt ? smithLv * 45 : 0);

  // Walls (tier + full structural HP ratio so wall damage directly lowers Might)
  const wallIdx = Math.max(0, Number(game.wallIndex) || 0);
  const wallInfo = getWallTierInfo(wallIdx);
  const wallHpRatio = Math.max(0, Math.min(1, (game.wallHp || 0) / Math.max(1, wallInfo.maxHp)));
  const wallPower = (wallInfo.maxHp * 0.45 * wallHpRatio) + (wallIdx * 150 * wallHpRatio);

  // Watchtowers (scaled with day damage & turret relic)
  const towers = Math.max(0, Number(game.towers) || 0);
  const turretRelicMult = game.relics && game.relics.turretCore ? 1.5 : 1.0;
  const towerPower = towers * (140 + (game.day || 1) * 18) * turretRelicMult;

  // Active Kingdom Boosts (Shrines, Nuclear Reactor, Relics, Efficiency)
  const shrines = Math.max(0, Number(game.shrines) || 0);
  const reactorActive = (game.reactorFuelTimer || 0) > 0;
  const relicCount = game.relics ? Object.keys(game.relics).filter((k) => game.relics[k]).length : 0;
  const baseSubTotal = soldierPower + armorPower + wallPower + towerPower;

  let boostMult = 1 + shrines * 0.06 + relicCount * 0.12 + (reactorActive ? 0.35 : 0);
  const flatBoosts = shrines * 65 + (reactorActive ? 350 : 0) + relicCount * 180;
  const boostPower = baseSubTotal * (boostMult - 1) + flatBoosts;

  const total = Math.max(0, Math.round(baseSubTotal + boostPower));

  if (total > (game.peakMight || 0)) {
    game.peakMight = total;
  }

  return {
    total,
    soldiers: Math.round(soldierPower),
    armor: Math.round(armorPower),
    walls: Math.round(wallPower),
    towers: Math.round(towerPower),
    boosts: Math.round(boostPower),
    boostMult: Number(boostMult.toFixed(2))
  };
}

function calculateKingdomMight() {
  return getMightBreakdown().total;
}

function isRebuildRallyActive() {
  if (!game || game.isNight) return false;
  const current = calculateKingdomMight();
  const peak = game.peakMight || 0;
  return peak > 0 && current < peak;
}

function getRebuildRallyMult() {
  if (!isRebuildRallyActive()) {
    return { active: false, gather: 1, train: 1, repair: 1, birth: 1 };
  }
  return {
    active: true,
    gather: 1.35,  // +35% resource gathering & cooking
    train: 2.0,    // 2x faster Soldier training
    repair: 2.0,   // 2x faster Blacksmith wall repairs
    birth: 2.0     // 2x faster villager births & child growth
  };
}

function getEfficiencyMult() {
  if (!game) return 1;
  const happyMult = 0.75 + (calculateHappiness() / 100) * 0.4;
  const relicMult = game.relics && game.relics.goldenSickle ? 1.25 : 1.0;
  const reactorMult = (game.reactorFuelTimer || 0) > 0 ? 1.35 : 1.0;
  const rallyMult = getRebuildRallyMult().gather;
  return Number((happyMult * relicMult * reactorMult * rallyMult).toFixed(2));
}

function getMineRatesPerSec(w, lv, eff) {
  const workers = Math.max(0, Number(w) || 0);
  const level = Math.max(1, Number(lv) || 1);
  const over = Math.max(0, level - 6);
  const commonMult = Math.pow(0.84, over);
  const rareMult = 1 + over * 0.35;

  return {
    stone: workers * 0.18 * eff * commonMult,
    coal: workers * 0.20 * eff * commonMult,
    iron: level >= 2 ? workers * 0.11 * eff * (1 + over * 0.08) : 0,
    copper: level >= 3 ? workers * 0.09 * eff * (1 + over * 0.12) : 0,
    diamond: level >= 4 ? workers * 0.05 * eff * rareMult : 0,
    uranium: level >= 5 ? workers * 0.025 * eff * rareMult : 0,
    plutonium: level >= 6 ? workers * 0.014 * eff * rareMult : 0
  };
}

function getBuildingRateSummary(key) {
  if (!game) return "";
  const w = (game.workers && game.workers[key]) || 0;
  const lv = (game.levels && game.levels[key]) || 1;
  const eff = getEfficiencyMult();
  const rally = getRebuildRallyMult();

  if (key === "lumberjack") {
    const rate = (w * 0.25 * (1 + (lv - 1) * 0.25) * eff).toFixed(2);
    return `+${rate} Wood/s (Cap: ∞)`;
  }
  if (key === "mine") {
    const m = getMineRatesPerSec(w, lv, eff);
    const parts = [
      `+${m.stone.toFixed(2)} Stone/s`,
      `+${m.coal.toFixed(2)} Coal/s`
    ];
    if (lv >= 2) parts.push(`+${m.iron.toFixed(2)} Iron/s`);
    if (lv >= 3) parts.push(`+${m.copper.toFixed(2)} Copper/s`);
    if (lv >= 4) parts.push(`+${m.diamond.toFixed(2)} Diamond/s`);
    if (lv >= 5) parts.push(`+${m.uranium.toFixed(3)} Uranium/s`);
    if (lv >= 6) parts.push(`+${m.plutonium.toFixed(3)} Plutonium/s`);
    return parts.join(", ");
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
    const speedTag = rally.active ? " [2x Rebuild Surge]" : "";
    return w > 0 ? `Auto-training Soldiers (15 Meals + 5 Iron)${speedTag}` : `Assign workers to auto-train Soldiers`;
  }
  if (key === "smith") {
    const rep = (w * (0.6 + lv * 0.25) * rally.repair).toFixed(2);
    return `Repairs +${rep} Wall HP/s${rally.active ? " (2x Surge)" : ""}`;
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
      coal: Math.round(25 * Math.pow(1.45, lv - 1)),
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
