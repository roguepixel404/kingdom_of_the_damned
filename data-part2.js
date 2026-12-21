// ============================================================================
// data-part2.js - Save/Load, Offline Earnings, Login/Sign-Up & Peak Might Sync
// ============================================================================

window.SUPABASE_URL = window.SUPABASE_URL || (typeof SUPABASE_URL !== "undefined" ? SUPABASE_URL : "https://ykqysczfjdgmknmtpajw.supabase.co");
window.SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || (typeof SUPABASE_ANON_KEY !== "undefined" ? SUPABASE_ANON_KEY : "sb_publishable_hhWfM0PSWiahVeAG8EtWmg_l3UGgiyP");
window.SAVE_KEY = window.SAVE_KEY || (typeof SAVE_KEY !== "undefined" ? SAVE_KEY : "kotd_kingdom_save_v6");
window.LB_LOCAL_KEY = window.LB_LOCAL_KEY || "kotd_leaderboard_v6";

window.onlineNeighbors = window.onlineNeighbors || [];
window.knownOnlinePlayerIds = window.knownOnlinePlayerIds || new Set();
window.hasInitialNeighborScan = Boolean(window.hasInitialNeighborScan);
window.lastChatMessageId = window.lastChatMessageId || 0;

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
    bestPop: 5,
    bestMight: 0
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

function logoutRulerAccount() {
  try {
    const newId = "plr_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now().toString(36);
    localStorage.setItem("kotd_player_uuid", newId);
    saveLeaderboardData({
      playerId: newId,
      playerName: "",
      nameClaimed: false,
      bestDays: 1,
      bestEnemies: 0,
      bestBosses: 0,
      bestPop: 5,
      bestMight: 0
    });
  } catch (e) {}
}

function persistSaveGame() {
  if (!game || game.gameOver) return;
  try {
    const curM = typeof calculateKingdomMight === "function" ? calculateKingdomMight() : (game.might || 0);
    const lb = loadLeaderboardData();
    const truePeak = Math.max(game.peakMight || 0, curM, lb.bestMight || 0);
    game.peakMight = truePeak;
    if (truePeak > (lb.bestMight || 0)) {
      lb.bestMight = truePeak;
      saveLeaderboardData(lb);
    }

    const snapshot = {
      ...game,
      peakMight: truePeak,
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
    const lb = loadLeaderboardData();
    const merged = {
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
    merged.peakMight = Math.max(Number(parsed.peakMight) || 0, Number(parsed.might) || 0, Number(lb.bestMight) || 0);
    return merged;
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

async function upsertTableByPlayerId(tableName, playerId, payload) {
  const headers = {
    apikey: window.SUPABASE_ANON_KEY,
    Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`,
    "Content-Type": "application/json",
    Prefer: "return=representation"
  };

  const patchRes = await fetch(
    `${window.SUPABASE_URL}/rest/v1/${tableName}?player_id=eq.${encodeURIComponent(playerId)}`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify(payload)
    }
  );

  if (patchRes.ok) {
    const updated = await patchRes.json();
    if (Array.isArray(updated) && updated.length > 0) {
      return patchRes;
    }
  }

  return fetch(`${window.SUPABASE_URL}/rest/v1/${tableName}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });
}

async function loginOrRegisterRuler(rawName, rawPassword) {
  const clean = String(rawName || "").replace(/\s+/g, " ").trim();
  const pass = String(rawPassword ?? "");

  if (clean.length < 2 || clean.length > 18) {
    return { ok: false, error: "Ruler name must be 2–18 characters." };
  }
  if (!/^[a-zA-Z0-9 _-]+$/.test(clean)) {
    return { ok: false, error: "Name can only use letters, numbers, spaces, _ or -." };
  }

  const lb = loadLeaderboardData();
  const lowerClean = clean.toLowerCase();
  const encodedKey = encodeURIComponent(lowerClean);
  const encodedExact = encodeURIComponent(clean.replace(/[%_]/g, "\\$&"));

  try {
    const lbRes = await fetch(
      `${window.SUPABASE_URL}/rest/v1/leaderboard?or=(username_key.eq.${encodedKey},name.ilike.${encodedExact})&select=*`,
      {
        headers: {
          apikey: window.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`
        }
      }
    );

    if (!lbRes.ok) {
      return { ok: false, error: "Could not reach server. Check your connection." };
    }

    const rows = await lbRes.json();
    const existing = Array.isArray(rows)
      ? rows.find((r) => String(r.username_key || r.name || "").trim().toLowerCase() === lowerClean)
      : null;

    if (existing) {
      const storedPass = existing.password ?? "";
      if (storedPass !== pass) {
        return { ok: false, error: "Wrong password for this Ruler name!" };
      }

      const accountId = existing.player_id || getOrCreatePlayerId();
      try {
        localStorage.setItem("kotd_player_uuid", accountId);
      } catch (e) {}

      lb.playerId = accountId;
      lb.playerName = existing.name;
      lb.nameClaimed = true;
      lb.bestDays = Math.max(lb.bestDays || 1, Number(existing.days) || 1);
      lb.bestEnemies = Math.max(lb.bestEnemies || 0, Number(existing.enemies) || 0);
      lb.bestBosses = Math.max(lb.bestBosses || 0, Number(existing.bosses) || 0);
      lb.bestPop = Math.max(lb.bestPop || 5, Number(existing.pop) || 5);
      lb.bestMight = Math.max(lb.bestMight || 0, Number(existing.might) || 0);
      saveLeaderboardData(lb);

      if (game) {
        game.peakMight = Math.max(game.peakMight || 0, lb.bestMight);
      }

      await syncOnlineKingdomPresence();
      return { ok: true, mode: "login" };
    }

    const myId = lb.playerId || getOrCreatePlayerId();
    const curMight = game && typeof calculateKingdomMight === "function" ? calculateKingdomMight() : 0;
    const peakMight = Math.max(lb.bestMight || 0, game ? Math.max(game.peakMight || 0, curMight) : 0);

    const newPayload = {
      player_id: myId,
      username_key: lowerClean,
      name: clean,
      password: pass,
      days: Math.max(lb.bestDays || 1, game ? game.day || 1 : 1),
      enemies: Math.max(lb.bestEnemies || 0, game ? game.enemiesDefeated || 0 : 0),
      bosses: Math.max(lb.bestBosses || 0, game ? game.bossesDefeated || 0 : 0),
      pop: Math.max(lb.bestPop || 5, game ? game.peakPop || 5 : 5),
      might: peakMight,
      updated_at: Date.now()
    };

    let writeRes = await upsertTableByPlayerId("leaderboard", myId, newPayload);

    if (!writeRes.ok) {
      const errTxt = await writeRes.text().catch(() => "");
      if (errTxt.includes("password")) {
        const { password, ...fallbackPayload } = newPayload;
        writeRes = await upsertTableByPlayerId("leaderboard", myId, fallbackPayload);
      }
    }

    if (!writeRes.ok) {
      return { ok: false, error: "Could not register Ruler account. Check Supabase table/RLS." };
    }

    lb.playerId = myId;
    lb.playerName = clean;
    lb.nameClaimed = true;
    lb.bestMight = peakMight;
    saveLeaderboardData(lb);

    await syncOnlineKingdomPresence();
    return { ok: true, mode: "register" };
  } catch (e) {
    return { ok: false, error: "Network error during login. Try again." };
  }
}

async function claimUniqueUsername(rawName, rawPassword = "") {
  return loginOrRegisterRuler(rawName, rawPassword);
}

function recordRunToLeaderboard(isGameOver = false) {
  if (!game) return;
  const lb = loadLeaderboardData();
  const curMight = typeof calculateKingdomMight === "function" ? calculateKingdomMight() : (game.might || 0);
  const truePeak = Math.max(lb.bestMight || 0, game.peakMight || 0, curMight);
  game.peakMight = truePeak;

  lb.bestDays = Math.max(lb.bestDays || 1, game.day || 1);
  lb.bestEnemies = Math.max(lb.bestEnemies || 0, game.enemiesDefeated || 0);
  lb.bestBosses = Math.max(lb.bestBosses || 0, game.bossesDefeated || 0);
  lb.bestPop = Math.max(lb.bestPop || 5, game.peakPop || getTotalPop());
  lb.bestMight = truePeak;
  saveLeaderboardData(lb);

  if (isGameOver) {
    syncLeaderboardToCloud();
  }
}

async function syncLeaderboardToCloud() {
  const lb = loadLeaderboardData();
  if (!lb.playerName || !lb.nameClaimed) return;

  const myId = lb.playerId || getOrCreatePlayerId();
  const curMight = game && typeof calculateKingdomMight === "function" ? calculateKingdomMight() : 0;
  const peakMight = Math.max(lb.bestMight || 0, game ? Math.max(game.peakMight || 0, curMight) : 0);

  if (game) game.peakMight = peakMight;
  if (peakMight > (lb.bestMight || 0)) {
    lb.bestMight = peakMight;
    saveLeaderboardData(lb);
  }

  let cloudBestMight = 0;
  try {
    const checkRes = await fetch(
      `${window.SUPABASE_URL}/rest/v1/leaderboard?player_id=eq.${encodeURIComponent(myId)}&select=might`,
      {
        headers: {
          apikey: window.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`
        }
      }
    );
    if (checkRes.ok) {
      const existingRows = await checkRes.json();
      if (Array.isArray(existingRows) && existingRows[0]) {
        cloudBestMight = Number(existingRows[0].might) || 0;
      }
    }
  } catch (e) {}

  const finalPeakMight = Math.max(peakMight, cloudBestMight);
  if (game) game.peakMight = finalPeakMight;
  if (finalPeakMight > (lb.bestMight || 0)) {
    lb.bestMight = finalPeakMight;
    saveLeaderboardData(lb);
  }

  const payload = {
    player_id: myId,
    username_key: String(lb.playerName).trim().toLowerCase(),
    name: lb.playerName,
    days: Math.max(lb.bestDays || 1, game ? game.day || 1 : 1),
    enemies: Math.max(lb.bestEnemies || 0, game ? game.enemiesDefeated || 0 : 0),
    bosses: Math.max(lb.bestBosses || 0, game ? game.bossesDefeated || 0 : 0),
    pop: Math.max(lb.bestPop || 5, game ? game.peakPop || 5 : 5),
    might: finalPeakMight,
    updated_at: Date.now()
  };

  try {
    await upsertTableByPlayerId("leaderboard", myId, payload);
  } catch (e) {}
}

async function fetchGlobalLeaderboard(orderByCol = "days") {
  const allowedCols = ["days", "enemies", "bosses", "pop", "might"];
  const col = allowedCols.includes(orderByCol) ? orderByCol : "days";
  try {
    const res = await fetch(
      `${window.SUPABASE_URL}/rest/v1/leaderboard?select=player_id,name,days,enemies,bosses,pop,might,updated_at&order=${col}.desc&limit=100`,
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
  const nowMs = Date.now();
  const curMight = typeof calculateKingdomMight === "function" ? calculateKingdomMight() : (game.might || 0);
  const peakMight = Math.max(lb.bestMight || 0, game.peakMight || 0, curMight);
  game.peakMight = peakMight;

  const payload = {
    player_id: myId,
    name: lb.playerName,
    day: game.day || 1,
    wall_index: game.wallIndex || 0,
    homes: game.homes || 2,
    towers: game.towers || 0,
    pop: getTotalPop(),
    soldiers: game.soldiers || 0,
    might: curMight,
    is_night: Boolean(game.isNight),
    updated_at: nowMs
  };

  try {
    let upRes = await upsertTableByPlayerId("online_kingdoms", myId, payload);
    if (!upRes.ok) {
      await upsertTableByPlayerId("online_kingdoms", myId, {
        ...payload,
        updated_at: new Date(nowMs).toISOString()
      });
    }

    const cutoffMs = nowMs - 45000;
    let res = await fetch(
      `${window.SUPABASE_URL}/rest/v1/online_kingdoms?updated_at=gte.${cutoffMs}&select=*`,
      {
        headers: {
          apikey: window.SUPABASE_ANON_KEY,
          Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`
        }
      }
    );

    if (!res.ok) {
      res = await fetch(
        `${window.SUPABASE_URL}/rest/v1/online_kingdoms?updated_at=gte.${encodeURIComponent(new Date(cutoffMs).toISOString())}&select=*`,
        {
          headers: {
            apikey: window.SUPABASE_ANON_KEY,
            Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`
          }
        }
      );
    }

    if (res.ok) {
      const rows = await res.json();
      if (Array.isArray(rows)) {
        const others = rows.filter((r) => r.player_id !== myId);
        const currentIds = new Set();

        others.forEach((p) => {
          currentIds.add(p.player_id);
          if (window.hasInitialNeighborScan && !window.knownOnlinePlayerIds.has(p.player_id)) {
            if (typeof addLog === "function") {
              const nMight = Number(p.might) || 0;
              addLog(`🌍 ${p.name || "A fellow Ruler"} joined the realm! (Day ${p.day || 1} • ⚔️ ${nMight.toLocaleString()} Might)`, "good");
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

async function sendRealmChatMessage(rawText) {
  const lb = loadLeaderboardData();
  if (!lb.nameClaimed || !lb.playerName) {
    return { ok: false, error: "Log in with a Ruler name to chat!" };
  }

  const cleanMsg = String(rawText || "").trim().slice(0, 140);
  if (!cleanMsg) return { ok: false, error: "Empty message." };

  const myId = lb.playerId || getOrCreatePlayerId();
  const payload = {
    player_id: myId,
    sender_name: lb.playerName,
    message: cleanMsg
  };

  try {
    const res = await fetch(`${window.SUPABASE_URL}/rest/v1/realm_chat`, {
      method: "POST",
      headers: {
        apikey: window.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      return { ok: false, error: "Failed to send message." };
    }
    const inserted = await res.json();
    return { ok: true, row: Array.isArray(inserted) ? inserted[0] : payload };
  } catch (e) {
    return { ok: false, error: "Network error sending message." };
  }
}

async function fetchRecentRealmChat(afterId = 0) {
  try {
    const url = afterId > 0
      ? `${window.SUPABASE_URL}/rest/v1/realm_chat?id=gt.${afterId}&order=id.asc&limit=30`
      : `${window.SUPABASE_URL}/rest/v1/realm_chat?order=id.desc&limit=25`;

    const res = await fetch(url, {
      headers: {
        apikey: window.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${window.SUPABASE_ANON_KEY}`
      }
    });
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    return afterId > 0 ? rows : rows.reverse();
  } catch (e) {
    return [];
  }
}
