// ============================================================================
// main-part2b.js - Core Game Loop, Persistence, Leaderboard, & Screen Routing
// ============================================================================

let lastFrameTime = performance.now();
let uiSyncTimer = 0;
let autoSaveTimer = 0;
let leaderboardSyncTimer = 0;
let neighborSyncTimer = 0;

function gameLoop(now) {
  const rawDt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  const dt = Math.min(rawDt, 0.1);

  if (game && game.started && !game.paused && !game.gameOver) {
    updateSimulation(dt);
  }

  if (typeof renderWorld === "function") {
    renderWorld(dt);
  }

  uiSyncTimer += dt;
  if (uiSyncTimer >= 0.25) {
    uiSyncTimer = 0;
    if (game && game.started && typeof updateHUD === "function") {
      updateHUD();
    }
  }

  autoSaveTimer += dt;
  if (autoSaveTimer >= 10) {
    autoSaveTimer = 0;
    if (game && game.started && !game.gameOver && typeof persistSaveGame === "function") {
      persistSaveGame();
    }
  }

  leaderboardSyncTimer += dt;
  if (leaderboardSyncTimer >= 120) {
    leaderboardSyncTimer = 0;
    if (typeof syncLeaderboardToCloud === "function") {
      syncLeaderboardToCloud();
    }
  }

  neighborSyncTimer += dt;
  if (neighborSyncTimer >= 15) {
    neighborSyncTimer = 0;
    if (game && game.started && !game.gameOver && typeof syncOnlineKingdomPresence === "function") {
      syncOnlineKingdomPresence();
    }
  }

  requestAnimationFrame(gameLoop);
}

function updateSimulation(dt) {
  game.time += dt;

  // Day/Night Cycle (120s Day, 60s Night)
  const dayLen = 120;
  const nightLen = 60;
  if (!game.isNight) {
    game.phaseTimer += dt;
    if (game.phaseTimer >= dayLen) {
      game.phaseTimer = 0;
      game.isNight = true;
      startNightWave();
    }
  } else {
    game.phaseTimer += dt;
    updateNightCombat(dt);
    if (game.phaseTimer >= nightLen && (!game.enemies || game.enemies.length === 0)) {
      game.phaseTimer = 0;
      game.isNight = false;
      game.day += 1;
      if (typeof addLog === "function") {
        addLog(`Dawn breaks! Day ${game.day} begins.`, "good");
      }
      if (typeof recordRunToLeaderboard === "function") {
        recordRunToLeaderboard("Active");
      }
    }
  }

  // Resource Production & Food Spoilage
  updateEconomyAndSpoilage(dt);

  // Active Camp Raid Skirmish
  if (typeof tickActiveCampRaid === "function") {
    tickActiveCampRaid(dt);
  }
}

function updateEconomyAndSpoilage(dt) {
  const res = game.resources;
  const w = game.workers || {};
  const lv = game.levels || {};

  // Basic production
  res.wood += (w.wood || 0) * (1 + ((lv.wood || 1) - 1) * 0.35) * dt;
  res.stone += (w.stone || 0) * (0.8 + ((lv.stone || 1) - 1) * 0.3) * dt;
  res.coal += (w.coal || 0) * (0.5 + ((lv.coal || 1) - 1) * 0.25) * dt;
  res.meat += (w.hunt || 0) * (0.9 + ((lv.hunt || 1) - 1) * 0.3) * dt;

  // Cooking Raw Meat -> Cooked Meals
  const cooks = w.cook || 0;
  if (cooks > 0 && res.meat > 0) {
    const cooked = Math.min(res.meat, cooks * 0.8 * dt);
    res.meat -= cooked;
    res.meals += cooked * (1.2 + ((lv.cook || 1) - 1) * 0.2);
  }

  // Food Spoilage / Rotting
  if (res.meat > 0) {
    res.meat = Math.max(0, res.meat - res.meat * 0.009 * dt);
  }
  if (res.meals > 0) {
    res.meals = Math.max(0, res.meals - res.meals * 0.002 * dt);
  }

  // Blacksmith workers passively repair wall during daylight
  if (!game.isNight && (w.smith || 0) > 0 && game.wallHp < game.wallMaxHp) {
    const repairAmt = (w.smith || 0) * 1.5 * dt;
    game.wallHp = Math.min(game.wallMaxHp, game.wallHp + repairAmt);
  }

  // Civilian meal consumption
  const pop = game.pop || 5;
  const mealNeed = pop * 0.08 * dt;
  if (res.meals >= mealNeed) {
    res.meals -= mealNeed;
  } else if (res.meat >= mealNeed) {
    res.meat -= mealNeed;
  }
}

function startNightWave() {
  const count = Math.floor(4 + game.day * 2.5);
  game.enemies = [];
  for (let i = 0; i < count; i++) {
    game.enemies.push({
      id: i,
      hp: 30 + game.day * 12,
      maxHp: 30 + game.day * 12,
      dmg: 4 + game.day * 1.5,
      isBoss: game.day % 5 === 0 && i === 0
    });
  }
  if (typeof addLog === "function") {
    addLog(`Night falls! ${count} undead approach the perimeter wall!`, "bad");
  }
}

function updateNightCombat(dt) {
  if (!game.enemies || game.enemies.length === 0) return;

  const w = game.workers || {};
  const lv = game.levels || {};
  const smithBonus = 1 + ((lv.smith || 1) - 1) * 0.15 + (w.smith || 0) * 0.05;
  const soldierDps = (game.soldiers || 0) * (10 + (game.armorTier || 0) * 8) * smithBonus;
  const towerDps = (game.towers || 0) * 14;
  const totalDps = (soldierDps + towerDps + 3) * dt;

  // Damage front zombie
  const target = game.enemies[0];
  target.hp -= totalDps;
  if (target.hp <= 0) {
    game.enemies.shift();
    game.enemiesKilled = (game.enemiesKilled || 0) + 1;
    if (target.isBoss) {
      game.bossesKilled = (game.bossesKilled || 0) + 1;
    }
  }

  // Remaining zombies attack wall
  let hordeDmg = 0;
  for (const e of game.enemies) {
    hordeDmg += e.dmg * dt * 0.35;
  }
  game.wallHp = Math.max(0, (game.wallHp || 100) - hordeDmg);

  // Instant Game Over if Wall Breaks
  if (game.wallHp <= 0) {
    triggerKingdomFallen();
  }
}

function triggerKingdomFallen() {
  if (game.gameOver) return;
  game.gameOver = true;
  game.paused = true;

  if (typeof recordRunToLeaderboard === "function") {
    recordRunToLeaderboard("Fallen");
  }
  if (typeof syncLeaderboardToCloud === "function") {
    syncLeaderboardToCloud();
  }
  try {
    localStorage.removeItem("kotd_save_v1");
  } catch (e) {}

  const goScreen = document.getElementById("screen-gameover");
  const goDesc = document.getElementById("gameover-desc");
  if (goDesc) {
    goDesc.textContent = `The perimeter wall broke! Your kingdom survived ${game.day} day(s) and slew ${game.enemiesKilled || 0} undead before being overrun.`;
  }
  if (goScreen) {
    goScreen.classList.remove("hidden");
  }
}

function showScreen(screenId) {
  const screens = ["screen-title", "screen-menu", "screen-leaderboard", "screen-gameover"];
  screens.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      if (id === screenId) {
        el.classList.remove("hidden");
        el.style.display = "";
      } else {
        el.classList.add("hidden");
      }
    }
  });
}

function refreshMainMenuButtons() {
  const btnCont = document.getElementById("btn-continue-game");
  if (!btnCont) return;
  let hasSave = false;
  try {
    hasSave = !!localStorage.getItem("kotd_save_v1");
  } catch (e) {}
  if (hasSave) {
    btnCont.classList.remove("hidden");
  } else {
    btnCont.classList.add("hidden");
  }
}

function launchNewKingdom() {
  if (typeof defaultGameState === "function") {
    game = defaultGameState();
  }
  game.started = true;
  game.paused = false;
  game.gameOver = false;

  showScreen(null);
  if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
  if (typeof updateHUD === "function") updateHUD();
  if (typeof persistSaveGame === "function") persistSaveGame();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();
}

function continueSavedKingdom() {
  if (typeof loadSaveGame === "function") {
    const loaded = loadSaveGame();
    if (!loaded) {
      launchNewKingdom();
      return;
    }
  }
  game.started = true;
  game.paused = false;
  game.gameOver = false;

  showScreen(null);
  if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
  if (typeof updateHUD === "function") updateHUD();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();
}

function renderLeaderboardScreen(category = "days") {
  const listEl = document.getElementById("lb-global-list");
  const personalEl = document.getElementById("lb-personal-list");
  const signedEl = document.getElementById("lb-signed-in-name");
  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { playerName: "" };

  if (signedEl) {
    signedEl.textContent = lb.playerName ? `Signed in as: ${lb.playerName}` : "Not signed in";
  }

  if (personalEl) {
    personalEl.innerHTML = `
      <div class="lb-row"><span>Personal Best (Days)</span><strong>${lb.bestDays || (game ? game.day : 1)} Days</strong></div>
      <div class="lb-row"><span>Total Horde Slain</span><strong>${lb.bestEnemies || (game ? game.enemiesKilled || 0 : 0)} Enemies</strong></div>
      <div class="lb-row"><span>Bosses Slain</span><strong>${lb.bestBosses || (game ? game.bossesKilled || 0 : 0)} Bosses</strong></div>
      <div class="lb-row"><span>Peak Population</span><strong>${lb.bestPop || (game ? game.pop || 5 : 5)} Citizens</strong></div>
    `;
  }

  if (listEl && typeof fetchGlobalLeaderboard === "function") {
    listEl.innerHTML = `<div class="lb-row"><span>Loading worldwide rankings...</span></div>`;
    fetchGlobalLeaderboard(category).then((rows) => {
      if (!rows || rows.length === 0) {
        listEl.innerHTML = `<div class="lb-row"><span>No players ranked yet.</span></div>`;
        return;
      }
      listEl.innerHTML = rows
        .map((r, idx) => {
          const isMe = lb.playerName && r.name.toLowerCase() === lb.playerName.toLowerCase();
          const metric =
            category === "enemies"
              ? `${r.enemies || 0} Slain`
              : category === "bosses"
              ? `${r.bosses || 0} Bosses`
              : category === "pop"
              ? `${r.pop || 5} Pop`
              : `${r.days || 1} Days`;
          return `<div class="lb-row ${isMe ? "lb-me" : ""}">
            <span>#${idx + 1} <strong>${r.name}${isMe ? " (You)" : ""}</strong></span>
            <strong>${metric}</strong>
          </div>`;
        })
        .join("");
    });
  }
}

function openLeaderboardWithGate() {
  if (typeof syncLeaderboardToCloud === "function") {
    syncLeaderboardToCloud();
  }
  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { playerName: "", nameClaimed: false };
  const gateModal = document.getElementById("modal-claim-name");

  if (!lb.playerName || !lb.nameClaimed) {
    if (gateModal) {
      gateModal.classList.remove("hidden");
      return;
    }
  }
  showScreen("screen-leaderboard");
  renderLeaderboardScreen("days");
}

function bindAllUIEvents() {
  // Title Screen -> Main Menu (Click anywhere)
  const goMenuFromTitle = (e) => {
    const titleEl = document.getElementById("screen-title");
    if (titleEl && !titleEl.classList.contains("hidden")) {
      refreshMainMenuButtons();
      showScreen("screen-menu");
    }
  };

  const titleScreen = document.getElementById("screen-title");
  const titlePrompt = document.getElementById("title-start-prompt");
  if (titleScreen) {
    titleScreen.style.cursor = "pointer";
    titleScreen.addEventListener("click", goMenuFromTitle);
    titleScreen.addEventListener("touchstart", goMenuFromTitle, { passive: true });
  }
  if (titlePrompt) {
    titlePrompt.style.cursor = "pointer";
    titlePrompt.addEventListener("click", goMenuFromTitle);
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      goMenuFromTitle(e);
    }
  });

  // Main Menu Buttons
  const btnNew = document.getElementById("btn-new-game");
  if (btnNew) btnNew.addEventListener("click", launchNewKingdom);

  const btnCont = document.getElementById("btn-continue-game");
  if (btnCont) btnCont.addEventListener("click", continueSavedKingdom);

  const btnLb = document.getElementById("btn-leaderboard");
  if (btnLb) btnLb.addEventListener("click", openLeaderboardWithGate);

  const btnLbBack = document.getElementById("btn-lb-back");
  if (btnLbBack) {
    btnLbBack.addEventListener("click", () => {
      refreshMainMenuButtons();
      showScreen("screen-menu");
    });
  }

  const btnGoMenu = document.getElementById("btn-gameover-menu");
  if (btnGoMenu) {
    btnGoMenu.addEventListener("click", () => {
      refreshMainMenuButtons();
      showScreen("screen-menu");
    });
  }

  // Leaderboard Tabs
  document.querySelectorAll(".lb-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".lb-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      renderLeaderboardScreen(tab.dataset.cat || "days");
    });
  });

  // Claim Name Modal
  const btnClaimSubmit = document.getElementById("btn-claim-submit");
  if (btnClaimSubmit) {
    btnClaimSubmit.addEventListener("click", async () => {
      const input = document.getElementById("input-claim-name");
      const errEl = document.getElementById("claim-error-msg");
      const rawName = input ? input.value.trim() : "";
      if (!rawName || rawName.length < 3) {
        if (errEl) errEl.textContent = "Name must be at least 3 characters.";
        return;
      }
      if (typeof claimUniqueUsername === "function") {
        const res = await claimUniqueUsername(rawName);
        if (!res.ok) {
          if (errEl) errEl.textContent = res.error || "Name unavailable.";
          return;
        }
      }
      const gateModal = document.getElementById("modal-claim-name");
      if (gateModal) gateModal.classList.add("hidden");
      showScreen("screen-leaderboard");
      renderLeaderboardScreen("days");
    });
  }

  const btnClaimCancel = document.getElementById("btn-claim-cancel");
  if (btnClaimCancel) {
    btnClaimCancel.addEventListener("click", () => {
      const gateModal = document.getElementById("modal-claim-name");
      if (gateModal) gateModal.classList.add("hidden");
    });
  }

  // Close Modals (Raid Report, Offline Report, Neighbor Inspect)
  ["btn-close-raid-report", "btn-close-offline", "btn-close-neighbor"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", () => {
        const modal = btn.closest(".modal-overlay");
        if (modal) modal.classList.add("hidden");
      });
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    bindAllUIEvents();
    refreshMainMenuButtons();
    requestAnimationFrame(gameLoop);
  });
} else {
  bindAllUIEvents();
  refreshMainMenuButtons();
  requestAnimationFrame(gameLoop);
}
