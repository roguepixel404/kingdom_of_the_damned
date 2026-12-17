// ============================================================================
// data-part2.js - Save/Load, Offline Earnings, & Live Supabase Leaderboard + Join Broadcasts
// ============================================================================

window.SUPABASE_URL = window.SUPABASE_URL || (typeof SUPABASE_URL !== "undefined" ? SUPABASE_URL : "https://ykqysczfjdgmknmtpajw.supabase.co");
window.SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || (typeof SUPABASE_ANON_KEY !== "undefined" ? SUPABASE_ANON_KEY : "sb_publishable_hhWfM0PSWiahVeAG8EtWmg_l3UGgiyP");
window.SAVE_KEY = window.SAVE_KEY || (typeof SAVE_KEY !== "undefined" ? SAVE_KEY : "kotd_kingdom_save_v6");
window.LB_LOCAL_KEY = window.LB_LOCAL_KEY || "kotd_leaderboard_v6";

window.onlineNeighbors = window.onlineNeighbors || [];
window.knownOnlinePlayerIds = window.knownOnlinePlayerIds || new Set();
window.hasInitialNeighborScan = Boolean(window.hasInitialNeighborScan);

function getOrCreatePlayerId() {
  try {
    let pid = localStorage.getItem("kotd_player_uuid");
    if (!pid) {
      pid = "plr_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now().toString(36);
      localStorage.setItem("kotd_player_uuid", pid);
    }
    return pid;
  } catch (e) {
    return "plr_guest_" + Date.now();
  }
}

function loadLeaderboardData() {
  const fallback = {
    playerId: getOrCreatePlayerId(),
    playerName: "",
    nameClaimed: false,
    bestDays: 1,
    bestEnemies: 0,
    bestBosses: 0,
    bestPop: 5
  };
  try {
    const raw = localStorage.getItem(window.LB_LOCAL_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return { ...fallback, ...parsed, playerId: parsed.playerId || fallback.playerId };
  } catch (e) {
    return fallback;
  }
}

function saveLeaderboardData(data) {
  try {
    localStorage.setItem(window.LB_LOCAL_KEY, JSON.stringify(data));
  } catch (e) {}
}

function persistSaveGame() {
  if (!game || game.gameOver) return;
  try {
    const snapshot = {
      ...game,
      savedAt: Date.now()
    };
    localStorage.setItem(window.SAVE_KEY, JSON.stringify(snapshot));
  } catch (e) {}
}

function loadSaveGame() {
  try {
    const raw = localStorage.getItem(window.SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const base = typeof defaultGameState === "function" ? defaultGameState() : {};
    return {
      ...base,
      ...parsed,
      resources: { ...(base.resources || {}), ...(parsed.resources || {}) },
      workers: { ...(base.workers || {}), ...(parsed.workers || {}) },
      levels: { ...(base.levels || {}), ...(parsed.levels || {}) },
      relics: { ...(base.relics || {}), ...(parsed.relics || {}) },
      babyGrowList: Array.isArray(parsed.babyGrowList) ? parsed.babyGrowList : [],
      abandonedCamps: Array.isArray(parsed.abandonedCamps) ? parsed.abandonedCamps : [],
      enemies: Array.isArray(parsed.enemies) ? parsed.enemies : [],
      activeRaid: null
    };
  } catch (e) {
    return null;
  }
}

function computeAndApplyOfflineEarnings(state) {
  if (!state || !state.savedAt || state.isNight) return null;
  const elapsedSec = Math.floor((Date.now() - state.savedAt) / 1000);
  if (elapsedSec < 30) return null;

  const cappedSec = Math.min(elapsedSec, 4 * 3600);
  const w = state.workers || {};
  const lv = state.levels || {};
  const eff = 0.75;

  const gains = {
    wood: Math.floor((w.lumberjack || 0) * 0.25 * (1 + ((lv.lumberjack || 1) - 1) * 0.25) * eff * cappedSec),
    stone: Math.floor((w.mine || 0) * 0.18 * eff * cappedSec),
    coal: Math.floor((w.mine || 0) * 0.20 * eff * cappedSec),
    meals: Math.floor(Math.min((w.butcher || 0) * 0.20, (w.kitchen || 0) * 0.22) * eff * cappedSec)
  };

  let totalGained = 0;
  Object.entries(gains).forEach(([k, v]) => {
    if (v > 0) {
      state.resources[k] = (state.resources[k] || 0) + v;
      totalGained += v;
    }
  });

  state.savedAt = Date.now();
  return totalGained > 0 ? { elapsedSec: cappedSec, gains } : null;
}

async function claimUniqueUsername(rawName) {
  const clean = String(rawName || "").trim();
  if (clean.length < 2 || clean.length > 18) {
    return { ok: false, error: "Username must be 2–18 characters." };
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(clean)) {
    return { ok: false, error: "Use only letters, numbers, spaces, _ or -." };
  }

  const lb = loadLeaderboardData();
  const myId = lb.playerId || getOrCreatePlayerId();

  try {
    const checkRes = await fetch(
      `${window.SUPABASE_URL}/rest/v1/leaderboard?name=ilike.${encodeURIComponent(clean)}&select=player_id,name`,
      {
        headers: {
          apikey: window.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`
        }
      }
    );

    if (checkRes.ok) {
      const existing = await checkRes.json();
      if (Array.isArray(existing) && existing.some((row) => row.player_id !== myId)) {
        return { ok: false, error: "That Ruler name is already claimed!" };
      }
    }

    lb.playerId = myId;
    lb.playerName = clean;
    lb.nameClaimed = true;
    saveLeaderboardData(lb);

    await syncLeaderboardToCloud();
    await syncOnlineKingdomPresence();
    return { ok: true };
  } catch (e) {
    lb.playerId = myId;
    lb.playerName = clean;
    lb.nameClaimed = true;
    saveLeaderboardData(lb);
    return { ok: true };
  }
}

function recordRunToLeaderboard(isGameOver = false) {
  if (!game) return;
  const lb = loadLeaderboardData();
  lb.bestDays = Math.max(lb.bestDays || 1, game.day || 1);
  lb.bestEnemies = Math.max(lb.bestEnemies || 0, game.enemiesDefeated || 0);
  lb.bestBosses = Math.max(lb.bestBosses || 0, game.bossesDefeated || 0);
  lb.bestPop = Math.max(lb.bestPop || 5, game.peakPop || getTotalPop());
  saveLeaderboardData(lb);

  if (isGameOver) {
    syncLeaderboardToCloud();
  }
}

async function syncLeaderboardToCloud() {
  const lb = loadLeaderboardData();
  if (!lb.playerName || !lb.nameClaimed) return;

  const myId = lb.playerId || getOrCreatePlayerId();
  const payload = {
    player_id: myId,
    name: lb.playerName,
    days: Math.max(lb.bestDays || 1, game ? game.day || 1 : 1),
    enemies: Math.max(lb.bestEnemies || 0, game ? game.enemiesDefeated || 0 : 0),
    bosses: Math.max(lb.bestBosses || 0, game ? game.bossesDefeated || 0 : 0),
    pop: Math.max(lb.bestPop || 5, game ? game.peakPop || 5 : 5),
    updated_at: new Date().toISOString()
  };

  try {
    await fetch(`${window.SUPABASE_URL}/rest/v1/leaderboard?on_conflict=player_id`, {
      method: "POST",
      headers: {
        apikey: window.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates"
      },
      body: JSON.stringify(payload)
    });
  } catch (e) {}
}

async function fetchGlobalLeaderboard(orderByCol = "days") {
  const allowedCols = ["days", "enemies", "bosses", "pop"];
  const col = allowedCols.includes(orderByCol) ? orderByCol : "days";
  try {
    const res = await fetch(
      `${window.SUPABASE_URL}/rest/v1/leaderboard?select=*&order=${col}.desc&limit=50`,
      {
        headers: {
          apikey: window.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`
        }
      }
    );
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch (e) {
    return [];
  }
}

async function syncOnlineKingdomPresence() {
  if (!game || !game.started || game.gameOver) return;
  const lb = loadLeaderboardData();
  if (!lb.playerName || !lb.nameClaimed) return;

  const myId = lb.playerId || getOrCreatePlayerId();
  const nowIso = new Date().toISOString();

  const payload = {
    player_id: myId,
    name: lb.playerName,
    day: game.day || 1,
    wall_index: game.wallIndex || 0,
    homes: game.homes || 2,
    towers: game.towers || 0,
    pop: getTotalPop(),
    soldiers: game.soldiers || 0,
    is_night: Boolean(game.isNight),
    updated_at: nowIso
  };

  try {
    await fetch(`${window.SUPABASE_URL}/rest/v1/online_kingdoms?on_conflict=player_id`, {
      method: "POST",
      headers: {
        apikey: window.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates"
      },
      body: JSON.stringify(payload)
    });

    const cutoff = new Date(Date.now() - 45000).toISOString();
    const res = await fetch(
      `${window.SUPABASE_URL}/rest/v1/online_kingdoms?updated_at=gte.${encodeURIComponent(cutoff)}&select=*`,
      {
        headers: {
          apikey: window.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`
        }
      }
    );

    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows)) {
        const others = rows.filter((r) => r.player_id !== myId);
        const currentIds = new Set();

        others.forEach((p) => {
          currentIds.add(p.player_id);
          if (window.hasInitialNeighborScan && !window.knownOnlinePlayerIds.has(p.player_id)) {
            if (typeof addLog === "function") {
              addLog(`🌍 ${p.name || "A fellow Ruler"} joined the realm! (Day ${p.day || 1})`, "good");
            }
          }
        });

        window.knownOnlinePlayerIds = currentIds;
        window.hasInitialNeighborScan = true;
        window.onlineNeighbors = others;
      }
    }
  } catch (e) {}
}
