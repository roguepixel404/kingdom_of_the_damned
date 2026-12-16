// data-part2.js - Supabase REST Leaderboard, Offline Earnings (÷ 100), Camps, Save State & Economy Helpers

const SUPABASE_URL = "https://ykqysczfjdgmknmtpajw.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_hhWfM0PSWiahVeAG8EtWmg_l3UGgiyP";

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
    }
    recalculateLeaderboardStats(merged);
    saveLeaderboardData(merged);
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

function recalculateLeaderboardStats(lb) {
  if (!lb || !Array.isArray(lb.runs)) return;
  lb.bestDays = lb.runs.reduce((m, r) => Math.max(m, r.days || 0), lb.bestDays || 0);
  lb.bestEnemies = lb.runs.reduce((m, r) => Math.max(m, r.enemies || 0), lb.bestEnemies || 0);
  lb.bestBosses = lb.runs.reduce((m, r) => Math.max(m, r.bosses || 0), lb.bestBosses || 0);
  lb.bestPop = lb.runs.reduce((m, r) => Math.max(m, r.pop || 0), lb.bestPop || 0);
  lb.totalEnemies = lb.runs.reduce((sum, r) => sum + (r.enemies || 0), 0);
  lb.totalBosses = lb.runs.reduce((sum, r) => sum + (r.bosses || 0), 0);
}

async function syncLeaderboardToCloud() {
  if (!SUPABASE_URL.startsWith("http") || !SUPABASE_ANON_KEY) return;
  const lb = loadLeaderboardData();
  recalculateLeaderboardStats(lb);
  saveLeaderboardData(lb);

  const cleanName = (lb.playerName || "").trim();
  if (!cleanName || !lb.nameClaimed) return;

  try {
    await fetch(`${SUPABASE_URL}/rest/v1/leaderboard?on_conflict=username_key`, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates"
      },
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
  } catch (e) {
    console.warn("Supabase sync failed:", e);
  }
}

async function claimUniqueUsername(rawName) {
  const clean = rawName.trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 18) {
    return { ok: false, error: "Username must be 2 to 18 characters." };
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(clean)) {
    return { ok: false, error: "Use only letters, numbers, spaces, - or _." };
  }

  const lb = loadLeaderboardData();
  const key = clean.toLowerCase();

  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/leaderboard?select=player_id&username_key=eq.${encodeURIComponent(key)}`,
      {
        method: "GET",
        headers: {
          "apikey": SUPABASE_ANON_KEY,
          "Accept": "application/json"
        }
      }
    );

    if (!res.ok) {
      return { ok: false, error: "Database error checking name. Try again." };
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
        headers: {
          "apikey": SUPABASE_ANON_KEY,
          "Accept": "application/json"
        }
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

  const entry = {
    runId: game.runId,
    date: new Date().toLocaleDateString(),
    days,
    enemies,
    bosses,
    pop,
    status: isFinal || wasAlreadyFallen ? "Fallen" : "Active"
  };

  if (existingIdx >= 0) lb.runs[existingIdx] = entry;
  else lb.runs.unshift(entry);
  lb.runs = lb.runs.slice(0, 25);

  recalculateLeaderboardStats(lb);
  if (isFinal) game.runRecorded = true;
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
      lastSavedAt: typeof p.lastSavedAt === "number" ? p.lastSavedAt : Date.now(),
      babyGrowList: Array.isArray(p.babyGrowList) ? p.babyGrowList : [],
      abandonedCamps: Array.isArray(p.abandonedCamps) ? p.abandonedCamps : [],
      activeRaid: null,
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

function computeAndApplyOfflineEarnings(state) {
  if (!state || typeof state.lastSavedAt !== "number") return null;
  const rawElapsedSec = (Date.now() - state.lastSavedAt) / 1000;
  state.lastSavedAt = Date.now();
  if (rawElapsedSec < 60) return null;

  const cappedSec = Math.min(86400, rawElapsedSec);
  const offlineSimSec = cappedSec / 100; // Earnings divided by 100 while away

  const happyMult = Math.max(0.25, (state.happiness || 80) / 100);
  const gains = {};
  const addGain = (k, amt) => {
    if (amt > 0) {
      state.resources[k] = (state.resources[k] || 0) + amt;
      gains[k] = (gains[k] || 0) + amt;
    }
  };

  const w = state.workers || {};
  const l = state.levels || {};

  if ((w.lumberjack || 0) > 0) {
    addGain("wood", w.lumberjack * 0.25 * (1 + ((l.lumberjack || 1) - 1) * 0.25) * happyMult * offlineSimSec);
  }
  if ((w.mine || 0) > 0) {
    const mL = l.mine || 1;
    addGain("stone", w.mine * 0.18 * happyMult * offlineSimSec);
    addGain("coal", w.mine * 0.20 * happyMult * offlineSimSec);
    const ticks = w.mine * happyMult * offlineSimSec;
    if (mL >= 2) addGain("iron", ticks * 0.45 * 0.22);
    if (mL >= 3) addGain("copper", ticks * 0.35 * 0.22);
    if (mL >= 4) addGain("diamond", ticks * 0.25 * 0.22);
    if (mL >= 5) addGain("uranium", ticks * 0.15 * 0.22);
    if (mL >= 6) addGain("plutonium", ticks * 0.10 * 0.22);
  }
  if ((w.butcher || 0) > 0) {
    addGain("rawMeat", w.butcher * 0.22 * (1 + ((l.butcher || 1) - 1) * 0.25) * happyMult * offlineSimSec);
  }
  if ((w.kitchen || 0) > 0 && (state.resources.rawMeat || 0) > 0 && (state.resources.coal || 0) > 0) {
    const cookCap = w.kitchen * 0.24 * (1 + ((l.kitchen || 1) - 1) * 0.25) * happyMult * offlineSimSec;
    const cooked = Math.min(state.resources.rawMeat, state.resources.coal, cookCap);
    if (cooked > 0) {
      state.resources.rawMeat -= cooked;
      state.resources.coal -= cooked;
      addGain("meals", cooked);
    }
  }

  // Patrolling soldiers scavenge small amounts of wood, stone, iron & meals at 1/100th speed
  if ((state.soldiers || 0) > 0) {
    const patrolPower = state.soldiers * (1 + (state.armorIndex || 0) * 0.4) * offlineSimSec;
    addGain("wood", patrolPower * 0.14);
    addGain("stone", patrolPower * 0.10);
    addGain("meals", patrolPower * 0.08);
    if ((state.day || 1) >= 2) addGain("iron", patrolPower * 0.05);
    if ((state.day || 1) >= 4) addGain("copper", patrolPower * 0.03);
  }

  const roundedGains = {};
  let hasAny = false;
  Object.entries(gains).forEach(([k, v]) => {
    const whole = Math.floor(v);
    if (whole > 0) {
      roundedGains[k] = whole;
      hasAny = true;
    }
  });

  if (!hasAny) return null;
  return { elapsedSec: Math.floor(cappedSec), gains: roundedGains };
}

function persistSaveGame() {
  if (game) {
    game.lastSavedAt = Date.now();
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
  if (key === "butcher") return `${(0.22 * m).toFixed(2)} Raw Meat/s per worker`;
  if (key === "kitchen") return `1 Meat + 1 Coal → 1 Meal (${(0.24 * m).toFixed(2)}/s)`;
  if (key === "camp") return `Trains Soldier every ${Math.max(8, Math.round((22 - (l - 1) * 3) / Math.max(0.2, getEfficiencyMult())))}s`;
  if (key === "smith") return `Armor Forge (+${(l - 1) * 15}% Soldier DPS & Wall Repair)`;
  return "";
}
