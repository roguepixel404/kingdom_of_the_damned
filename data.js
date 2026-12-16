// data.js - Core constants, tiers, economy helpers, save state & real-player Supabase leaderboard
const SETTINGS_KEY = "kotd_settings_v1";
const SAVE_KEY = "kotd_kingdom_save_v6";
const MUSIC_STATE_KEY = "kotd_music_state_v1";
const LEADERBOARD_KEY = "kotd_leaderboard_v1";

// =========================================================
// SUPABASE REST API (USES NEW PUBLISHABLE KEY DIRECTLY)
// =========================================================
const SUPABASE_URL = "https://ykqysczfjdgmknmtpajw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hhWfM0PSWiahVeAG8EtWmg_l3UGgiyP";

function getSupabaseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_PUBLISHABLE_KEY,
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
  { tier: "Stone",     maxHp: 500,  desc: "Survives 500 zombie hits.", cost: { wood: 60, stone: 50 } },
  { tier: "Iron",      maxHp: 1000, desc: "Survives 1,000 zombie hits.", cost: { stone: 120, iron: 35 } },
  { tier: "Diamond",   maxHp: 2500, desc: "Survives 2,500 zombie hits.", cost: { iron: 80, copper: 50, diamond: 20 } },
  { tier: "Plutonium", maxHp: 5000, desc: "MAX WALL: Survives 5,000 zombie hits.", cost: { diamond: 45, uranium: 20, plutonium: 10 } }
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
    desc: "Hunts Raw Meat during daylight (+25%/lv).",
    upgradeCost: (l) => ({ wood: 30 * l, stone: 25 * l })
  },
  kitchen: {
    name: "Kitchen",
    desc: "Cooks 1 Raw Meat + 1 Coal into 1 Meal during daylight.",
    upgradeCost: (l) => ({ wood: 40 * l, stone: 30 * l, coal: 15 * l })
  },
  camp: {
    name: "Training Camp",
    desc: "Trains Adult civilians into Soldiers who guard outside & raid Abandoned Camps.",
    upgradeCost: (l) => ({ wood: 50 * l, stone: 40 * l, iron: l >= 2 ? 15 * (l - 1) : 0 })
  },
  smith: {
    name: "Blacksmith",
    desc: "Forges & maintains Soldier Armor (+15% Soldier DPS/lv).",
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

// =========================================================
// REAL-PLAYER LEADERBOARD & SUPABASE SYNC
// =========================================================
function getDefaultLeaderboardData() {
  return {
    playerId: `player_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    playerName: "",
    nameClaimed: false,
    bestDays: 0,
    bestEnemies: 0,
    bestBosses: 0,
    bestPop: 0,
    totalEnemies: 0,
    totalBosses: 0,
    runs: []
  };
}

function loadLeaderboardData() {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) {
      const fresh = getDefaultLeaderboardData();
      saveLeaderboardData(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    const merged = {
      ...getDefaultLeaderboardData(),
      ...parsed,
      runs: Array.isArray(parsed.runs) ? parsed.runs : []
    };
    if (!merged.nameClaimed || merged.playerName === "Ashen Throne") {
      merged.playerName = "";
      merged.nameClaimed = false;
      saveLeaderboardData(merged);
    } else if (!parsed.playerId) {
      saveLeaderboardData(merged);
    }
    return merged;
  } catch (e) {
    return getDefaultLeaderboardData();
  }
}

function saveLeaderboardData(lb) {
  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(lb));
  } catch (e) {}
}

function recalculateLeaderboardBests(lb) {
  const runs = Array.isArray(lb.runs) ? lb.runs : [];
  lb.bestDays = runs.reduce((m, r) => Math.max(m, r.days || 0), lb.bestDays || 0);
  lb.bestEnemies = runs.reduce((m, r) => Math.max(m, r.enemies || 0), lb.bestEnemies || 0);
  lb.bestBosses = runs.reduce((m, r) => Math.max(m, r.bosses || 0), lb.bestBosses || 0);
  lb.bestPop = runs.reduce((m, r) => Math.max(m, r.pop || 0), lb.bestPop || 0);
  lb.totalEnemies = runs.reduce((sum, r) => sum + (r.enemies || 0), 0);
  lb.totalBosses = runs.reduce((sum, r) => sum + (r.bosses || 0), 0);
}

// Upserts player's best stats to Supabase using the new sb_publishable_ key (no Bearer JWT header)
async function syncLeaderboardToCloud() {
  if (game) {
    recordRunToLeaderboard(Boolean(game.runRecorded));
  }
  const lb = loadLeaderboardData();
  recalculateLeaderboardBests(lb);
  saveLeaderboardData(lb);

  const cleanName = (lb.playerName || "").trim();
  if (!cleanName || !lb.nameClaimed) return;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/leaderboard?on_conflict=username_key`, {
      method: "POST",
      headers: getSupabaseHeaders({
        Prefer: "resolution=merge-duplicates,return=minimal"
      }),
      body: JSON.stringify({
        username_key: cleanName.toLowerCase(),
        player_id: lb.playerId,
        name: cleanName,
        days: lb.bestDays || 0,
        enemies: lb.bestEnemies || 0,
        bosses: lb.bestBosses || 0,
        pop: lb.bestPop || 0,
        updated_at: Date.now()
      })
    });

    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      console.warn("Supabase sync HTTP", res.status, errTxt);
    }
  } catch (e) {
    console.warn("Supabase sync failed:", e);
  }
}

// Checks if username is taken via Supabase REST API with sb_publishable_ key
async function claimUniqueUsername(rawName) {
  const clean = rawName.trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 18) {
    return { ok: false, error: "Username must be 2 to 18 characters." };
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(clean)) {
    return { ok: false, error: "Use only letters, numbers, spaces, - or _." };
  }
  if (clean.toLowerCase() === "ashen throne") {
    return { ok: false, error: "Please choose your own unique username." };
  }

  const lb = loadLeaderboardData();
  const key = encodeURIComponent(clean.toLowerCase());

  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/leaderboard?select=player_id&username_key=eq.${key}&limit=1`,
      {
        method: "GET",
        headers: getSupabaseHeaders()
      }
    );

    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      console.warn("Supabase username check HTTP", res.status, errTxt);
      return { ok: false, error: `Database error (${res.status}). Check table/policies in Supabase.` };
    }

    const rows = await res.json();
    if (Array.isArray(rows) && rows.length > 0 && rows[0].player_id !== lb.playerId) {
      return { ok: false, error: `"${clean}" is already taken! Choose another name.` };
    }

    lb.playerName = clean;
    lb.nameClaimed = true;
    saveLeaderboardData(lb);
    await syncLeaderboardToCloud();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: "Connection error. Check your internet and try again." };
  }
}

async function fetchGlobalLeaderboard() {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/leaderboard?select=player_id,name,days,enemies,bosses,pop&limit=100`,
      {
        method: "GET",
        headers: getSupabaseHeaders()
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

function estimateKillsForOlderSave(state) {
  if (!state) return { enemies: 0, bosses: 0 };
  if (typeof state.enemiesDefeated === "number" && state.enemiesDefeated > 0) {
    return {
      enemies: Math.floor(state.enemiesDefeated),
      bosses: Math.floor(state.bossesDefeated || 0)
    };
  }
  const completedNights = Math.max(0, (state.day || 1) - 1);
  let estEnemies = 0;
  for (let d = 1; d <= completedNights; d++) {
    estEnemies += Math.ceil((60 + d * 45) / 15);
    if (d % 5 === 0) estEnemies += 1;
  }
  const estBosses = Math.floor(completedNights / 5);
  return { enemies: estEnemies, bosses: estBosses };
}

function recordRunToLeaderboard(isFinal = false) {
  if (!game) return;
  const lb = loadLeaderboardData();
  if (!game.runId) game.runId = `run_${Date.now()}_${Math.floor(Math.random() * 99999)}`;

  const days = Math.max(1, Math.floor(game.day || 1));
  const enemies = Math.max(0, Math.floor(game.enemiesDefeated || 0));
  const bosses = Math.max(0, Math.floor(game.bossesDefeated || 0));
  const currentPop = (game.civilians || 0) + (game.babies || 0) + (game.soldiers || 0);
  const pop = Math.max(currentPop, Math.floor(game.peakPop || 0));

  const existingIdx = lb.runs.findIndex((r) => r.runId === game.runId);
  const wasAlreadyFallen = existingIdx >= 0 && lb.runs[existingIdx].status === "Fallen";
  const finalStatus = (isFinal || wasAlreadyFallen || game.runRecorded) ? "Fallen" : "Active";

  const entry = {
    runId: game.runId,
    date: new Date().toLocaleDateString(),
    days,
    enemies,
    bosses,
    pop,
    status: finalStatus
  };

  if (existingIdx >= 0) lb.runs[existingIdx] = entry;
  else lb.runs.unshift(entry);
  lb.runs = lb.runs.slice(0, 25);

  recalculateLeaderboardBests(lb);

  if (finalStatus === "Fallen") game.runRecorded = true;
  saveLeaderboardData(lb);
}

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
    const dist = 0.34 + tier * 0.032 + Math.random() * 0.025;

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
    activeRaidCampId: null,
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

function loadSettings() {
  try {
    const r = localStorage.getItem(SETTINGS_KEY);
    if (r) settings = { ...settings, ...JSON.parse(r) };
  } catch (e) {}
}
function persistSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
}

function loadSaveGame() {
  try {
    const r = localStorage.getItem(SAVE_KEY);
    if (!r) return null;
    const p = JSON.parse(r);
    const b = defaultGameState();
    const merged = {
      ...b,
      ...p,
      runId: p.runId || `legacy_${p.day || 1}`,
      babyGrowList: Array.isArray(p.babyGrowList) ? p.babyGrowList : [],
      abandonedCamps: Array.isArray(p.abandonedCamps) ? p.abandonedCamps : [],
      relics: { ...b.relics, ...(p.relics || {}) },
      resources: { ...b.resources, ...(p.resources || {}) },
      workers: { ...b.workers, ...(p.workers || {}) },
      levels: { ...b.levels, ...(p.levels || {}) }
    };
    const est = estimateKillsForOlderSave(merged);
    merged.enemiesDefeated = est.enemies;
    merged.bossesDefeated = est.bosses;
    const curPop = (merged.civilians || 0) + (merged.babies || 0) + (merged.soldiers || 0);
    merged.peakPop = Math.max(curPop, merged.peakPop || 0);
    return merged;
  } catch (e) {
    return null;
  }
}

function persistSaveGame() {
  if (game) {
    recordRunToLeaderboard(false);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)); } catch (e) {}
  }
}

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
    plutonium: "Plutonium", meals: "Meals"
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
  if (key === "butcher") return `${(0.22 * m).toFixed(2)} Raw Meat/s per worker`;
  if (key === "kitchen") return `1 Meat + 1 Coal → 1 Meal (${(0.24 * m).toFixed(2)}/s)`;
  if (key === "camp") return `Trains Soldier every ${Math.max(8, Math.round((22 - (l - 1) * 3) / Math.max(0.2, getEfficiencyMult())))}s`;
  if (key === "smith") return `Armor Forge (+${(l - 1) * 15}% Soldier DPS)`;
  return "";
}
