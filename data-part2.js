// data-part2.js - Supabase leaderboard sync, offline earnings (÷100), camp generator & save state

// =========================================================
// REAL-PLAYER LEADERBOARD & SUPABASE REST SYNC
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

function recalcLeaderboardBests(lb) {
  if (!lb || !Array.isArray(lb.runs)) return lb;
  lb.bestDays = lb.runs.reduce((m, r) => Math.max(m, r.days || 0), lb.bestDays || 0);
  lb.bestEnemies = lb.runs.reduce((m, r) => Math.max(m, r.enemies || 0), lb.bestEnemies || 0);
  lb.bestBosses = lb.runs.reduce((m, r) => Math.max(m, r.bosses || 0), lb.bestBosses || 0);
  lb.bestPop = lb.runs.reduce((m, r) => Math.max(m, r.pop || 0), lb.bestPop || 0);
  lb.totalEnemies = lb.runs.reduce((sum, r) => sum + (r.enemies || 0), 0);
  lb.totalBosses = lb.runs.reduce((sum, r) => sum + (r.bosses || 0), 0);
  return lb;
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
    recalcLeaderboardBests(merged);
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

async function syncLeaderboardToCloud() {
  const lb = recalcLeaderboardBests(loadLeaderboardData());
  saveLeaderboardData(lb);

  const cleanName = (lb.playerName || "").trim();
  if (!cleanName || !lb.nameClaimed) return;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/leaderboard?on_conflict=username_key`, {
      method: "POST",
      headers: sbHeaders({ Prefer: "resolution=merge-duplicates,return=minimal" }),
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
      const errText = await res.text();
      console.warn("Supabase sync failed:", res.status, errText);
    }
  } catch (e) {
    console.warn("Supabase sync network error:", e);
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

  const lb = recalcLeaderboardBests(loadLeaderboardData());
  const key = clean.toLowerCase();

  try {
    const checkRes = await fetch(
      `${SUPABASE_URL}/rest/v1/leaderboard?username_key=eq.${encodeURIComponent(key)}&select=player_id`,
      { method: "GET", headers: sbHeaders() }
    );

    if (!checkRes.ok) {
      const errBody = await checkRes.text();
      console.error("Supabase username check error:", checkRes.status, errBody);
      return { ok: false, error: `Database error (${checkRes.status}). Check console.` };
    }

    const rows = await checkRes.json();
    if (Array.isArray(rows) && rows.length > 0 && rows[0].player_id !== lb.playerId) {
      return { ok: false, error: `"${clean}" is already taken! Choose another name.` };
    }

    lb.playerName = clean;
    lb.nameClaimed = true;
    saveLeaderboardData(lb);
    await syncLeaderboardToCloud();
    return { ok: true };
  } catch (e) {
    console.error("Supabase connection error:", e);
    return { ok: false, error: "Connection error. Check your internet and try again." };
  }
}

async function fetchGlobalLeaderboard() {
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/leaderboard?select=player_id,name,days,enemies,bosses,pop&limit=100`,
      { method: "GET", headers: sbHeaders() }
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
  const alreadyFallen = existingIdx >= 0 && lb.runs[existingIdx].status === "Fallen";
  const entry = {
    runId: game.runId,
    date: new Date().toLocaleDateString(),
    days: Math.max(days, existingIdx >= 0 ? (lb.runs[existingIdx].days || 0) : 0),
    enemies: Math.max(enemies, existingIdx >= 0 ? (lb.runs[existingIdx].enemies || 0) : 0),
    bosses: Math.max(bosses, existingIdx >= 0 ? (lb.runs[existingIdx].bosses || 0) : 0),
    pop: Math.max(pop, existingIdx >= 0 ? (lb.runs[existingIdx].pop || 0) : 0),
    status: (isFinal || alreadyFallen) ? "Fallen" : "Active"
  };

  if (existingIdx >= 0) lb.runs[existingIdx] = entry;
  else lb.runs.unshift(entry);
  lb.runs = lb.runs.slice(0, 25);

  recalcLeaderboardBests(lb);

  if (isFinal) game.runRecorded = true;
  saveLeaderboardData(lb);
}

// =========================================================
// OFFLINE EARNINGS CALCULATOR (EARNINGS DIVIDED BY 100)
// =========================================================
function computeAndApplyOfflineEarnings(state) {
  if (!state || !state.lastSavedAt) return null;
  const now = Date.now();
  const elapsedSec = Math.floor((now - state.lastSavedAt) / 1000);
  state.lastSavedAt = now;

  // Require at least 60 seconds away; cap at 24 hours (86400s)
  if (elapsedSec < 60) return null;
  const cappedSec = Math.min(86400, elapsedSec);

  // Offline rate is 1/100th (0.01x) of normal daylight rate
  const effSec = cappedSec * 0.01;
  const w = state.workers || {};
  const lv = state.levels || {};
  const gains = {};

  const addGain = (key, amt) => {
    const whole = Math.floor(amt);
    if (whole > 0) {
      state.resources[key] = (state.resources[key] || 0) + whole;
      gains[key] = (gains[key] || 0) + whole;
    }
  };

  if ((w.lumberjack || 0) > 0) {
    addGain("wood", w.lumberjack * 0.25 * (1 + ((lv.lumberjack || 1) - 1) * 0.25) * effSec);
  }
  if ((w.mine || 0) > 0) {
    addGain("stone", w.mine * 0.18 * effSec);
    addGain("coal", w.mine * 0.20 * effSec);
    const mL = lv.mine || 1;
    if (mL >= 2) addGain("iron", w.mine * 0.45 * 0.22 * effSec);
    if (mL >= 3) addGain("copper", w.mine * 0.35 * 0.22 * effSec);
    if (mL >= 4) addGain("diamond", w.mine * 0.25 * 0.22 * effSec);
    if (mL >= 5) addGain("uranium", w.mine * 0.15 * 0.22 * effSec);
    if (mL >= 6) addGain("plutonium", w.mine * 0.10 * 0.22 * effSec);
  }
  if ((w.butcher || 0) > 0) {
    addGain("rawMeat", w.butcher * 0.22 * (1 + ((lv.butcher || 1) - 1) * 0.25) * effSec);
  }

  // Soldiers patrol while away and gather scraps (divided by 100)
  const soldiers = state.soldiers || 0;
  if (soldiers > 0) {
    const armor = ARMOR_TIERS[Math.min(ARMOR_TIERS.length - 1, state.armorIndex || 0)];
    const patrolPower = soldiers * (armor ? armor.dps : 1.4);
    addGain("wood", patrolPower * 0.20 * effSec);
    addGain("stone", patrolPower * 0.15 * effSec);
    addGain("coal", patrolPower * 0.08 * effSec);
    if ((state.day || 1) >= 2) addGain("iron", patrolPower * 0.05 * effSec);
    if ((state.day || 1) >= 4) addGain("copper", patrolPower * 0.03 * effSec);
  }

  if (Object.keys(gains).length === 0) return null;
  return { elapsedSec: cappedSec, gains };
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
    const dist = 0.36 + tier * 0.032 + Math.random() * 0.025;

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
      lastSavedAt: p.lastSavedAt || Date.now(),
      babyGrowList: Array.isArray(p.babyGrowList) ? p.babyGrowList : [],
      abandonedCamps: Array.isArray(p.abandonedCamps) ? p.abandonedCamps : [],
      activeRaid: p.activeRaid || null,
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
    game.lastSavedAt = Date.now();
    recordRunToLeaderboard(false);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)); } catch (e) {}
  }
}
