// ============================================================
// MAIN PART 2B: SIMULATION TICK LOOP, SYNC LOOPS & MENU EVENTS
// ============================================================

let lastFrameTime = performance.now();
let simAccumulator = 0;
let uiRefreshTimer = 0;
let autoSaveTimer = 0;
let leaderboardSyncTimer = 0;
let neighborSyncTimer = 0;
let foodRottingTimer = 0;
let smithWorkSfxTimer = 0;

function tickSimulationStep(dt) {
  if (!game || game.isGameOver || game.isPaused) return;

  // 1. Day/Night Cycle Progression
  const cycleSpeed = 1 / 120; // ~2 minutes per full day/night cycle
  const prevIsNight = game.isNight;
  game.timeOfDay += dt * cycleSpeed;

  if (game.timeOfDay >= 1) {
    game.timeOfDay -= 1;
    game.day += 1;
    addLog(`🌅 Day ${game.day} dawns over the realm!`, "good");
    refreshAbandonedCamps(false);
    recordRunToLeaderboard("Active");
  }

  // Night starts at 0.55 of the day cycle
  game.isNight = game.timeOfDay >= 0.55;

  if (!prevIsNight && game.isNight) {
    const isBossNight = game.day % 5 === 0;
    addLog(
      isBossNight
        ? `💀 NIGHT ${game.day}: A ZOMBIE OVERLORD approaches the gates!`
        : `🌙 Night ${game.day} falls! Zombies emerge from the dark...`,
      "bad"
    );
    if (typeof playNightMusic === "function") playNightMusic();
    spawnNightWave();
  } else if (prevIsNight && !game.isNight) {
    addLog("☀️ Dawn breaks! Surviving undead burn away in the sunlight.", "good");
    game.zombies = [];
    if (typeof playDayMusic === "function") playDayMusic();
  }

  // 2. Worker Resource Production (Daylight & Night)
  const w = game.workers;
  const lv = game.levels;

  if (w.wood > 0) {
    const rate = w.wood * (1.2 + (lv.wood - 1) * 0.45);
    game.resources.wood += rate * dt;
  }

  if (w.mine > 0) {
    const baseMine = w.mine * (0.9 + (lv.mine - 1) * 0.35);
    game.resources.stone += baseMine * dt;
    game.resources.coal += baseMine * 0.55 * dt;
    if (lv.mine >= 2) game.resources.iron += baseMine * 0.28 * dt;
    if (lv.mine >= 3) game.resources.gold += baseMine * 0.14 * dt;
    if (lv.mine >= 4) game.resources.diamond += baseMine * 0.06 * dt;
    if (lv.mine >= 5) game.resources.uranium += baseMine * 0.03 * dt;
    if (lv.mine >= 6) game.resources.plutonium += baseMine * 0.015 * dt;
  }

  if (w.butcher > 0) {
    const huntRate = w.butcher * (0.85 + (lv.butcher - 1) * 0.35);
    game.resources.rawMeat += huntRate * dt;
  }

  if (w.kitchen > 0 && game.resources.rawMeat > 0) {
    const cookCap = w.kitchen * (0.95 + (lv.kitchen - 1) * 0.4) * dt;
    const cooked = Math.min(game.resources.rawMeat, cookCap);
    game.resources.rawMeat -= cooked;
    game.resources.meals += cooked * 1.15;
  }

  // Copper Shrines passively generate rare metals & spiritual ward energy
  if (game.buildings.shrines > 0) {
    const shrinePower = game.buildings.shrines * 0.04 * dt;
    game.resources.copper += shrinePower * 2.5;
    game.resources.iron += shrinePower * 0.8;
    game.resources.gold += shrinePower * 0.35;
  }

  // Nuclear Reactor passive power yield
  if (game.buildings.reactor > 0) {
    game.resources.uranium += 0.025 * dt;
    game.resources.plutonium += 0.012 * dt;
  }

  // 3. Blacksmith Workers: Passive Wall Repair & Anvil SFX during Day
  if (!game.isNight && w.smith > 0) {
    if (game.wallHp < game.wallMaxHp) {
      const repairRate = w.smith * (2.5 + (lv.smith - 1) * 1.2);
      game.wallHp = Math.min(game.wallMaxHp, game.wallHp + repairRate * dt);
    }
    smithWorkSfxTimer += dt;
    if (smithWorkSfxTimer >= 6.5) {
      smithWorkSfxTimer = 0;
      if (typeof playAnvilSound === "function") playAnvilSound();
    }
  }

  // 4. Food Spoilage / Rotting System
  foodRottingTimer += dt;
  if (foodRottingTimer >= 1.0) {
    const rotStep = foodRottingTimer;
    foodRottingTimer = 0;
    // Raw meat spoils faster (~1.0% per second), Cooked meals spoil slowly (~0.22% per second)
    if (game.resources.rawMeat > 0.5) {
      const rawLost = game.resources.rawMeat * 0.01 * rotStep;
      game.resources.rawMeat = Math.max(0, game.resources.rawMeat - rawLost);
    }
    if (game.resources.meals > 1.0) {
      const mealLost = game.resources.meals * 0.0022 * rotStep;
      game.resources.meals = Math.max(0, game.resources.meals - mealLost);
    }
  }

  // 5. Population Hunger & Healing
  const totalPop = getTotalPopulation();
  const mealEatRate = totalPop * 0.14 * dt;
  if (game.resources.meals >= mealEatRate) {
    game.resources.meals -= mealEatRate;
    game.starveTimer = 0;
    // Heal injured civilians when well-fed
    const healBoost = game.buildings.hospital > 0 ? 3.5 : 1.2;
    game.civilians.forEach((c) => {
      if (c.hp < c.maxHp) c.hp = Math.min(c.maxHp, c.hp + healBoost * dt);
    });
  } else {
    game.resources.meals = 0;
    game.starveTimer = (game.starveTimer || 0) + dt;
    if (game.starveTimer >= 10) {
      game.starveTimer = 0;
      if (game.civilians.length > 0) {
        game.civilians.pop();
        addLog("⚠️ Starvation! A civilian perished due to lack of meals.", "bad");
      }
    }
  }

  // 6. Active Animated Camp Raid Tick
  if (typeof tickActiveCampRaid === "function") {
    tickActiveCampRaid(dt);
  }

  // 7. Night Horde Combat & Wall Defense
  if (game.isNight && game.zombies.length > 0) {
    const smithBonus = 1 + (lv.smith - 1) * 0.15 + w.smith * 0.05;
    const armorBonus = 1 + game.soldierArmorIndex * 0.35;
    const soldierDps = game.soldiers.length * 14 * smithBonus * armorBonus;
    const towerDps = game.buildings.towers * 22;
    const totalDefenseDps = (soldierDps + towerDps) * dt;

    // Distribute defense damage across front-line zombies
    let remainingDmg = totalDefenseDps;
    for (let i = 0; i < game.zombies.length && remainingDmg > 0; i++) {
      const z = game.zombies[i];
      const dealt = Math.min(z.hp, remainingDmg);
      z.hp -= dealt;
      remainingDmg -= dealt;
    }

    // Remove slain zombies
    for (let i = game.zombies.length - 1; i >= 0; i--) {
      if (game.zombies[i].hp <= 0) {
        const slain = game.zombies[i];
        game.stats.enemiesDefeated += 1;
        if (slain.isBoss) {
          game.stats.bossesDefeated += 1;
          game.resources.gold += 15;
          game.resources.diamond += 3;
          addLog("👑 ZOMBIE OVERLORD SLAIN! Looted +15 Gold & +3 Diamond!", "good");
        }
        game.zombies.splice(i, 1);
      }
    }

    // Surviving zombies attack the perimeter wall
    let zombieAttackDps = 0;
    game.zombies.forEach((z) => {
      zombieAttackDps += z.dmg || (z.isBoss ? 35 : 6);
    });

    if (zombieAttackDps > 0) {
      game.wallHp = Math.max(0, game.wallHp - zombieAttackDps * dt);
      if (game.wallHp <= 0) {
        triggerKingdomFallen();
        return;
      }
    }
  }

  // Track peak population
  const nowPop = getTotalPopulation();
  if (nowPop > (game.stats.peakPopulation || 0)) {
    game.stats.peakPopulation = nowPop;
  }
}

function spawnNightWave() {
  const waveSize = Math.floor(4 + game.day * 2.4);
  const hpScale = 1 + (game.day - 1) * 0.22;
  game.zombies = [];
  for (let i = 0; i < waveSize; i++) {
    game.zombies.push({
      id: "z_" + Date.now() + "_" + i,
      hp: Math.round(45 * hpScale),
      maxHp: Math.round(45 * hpScale),
      dmg: Math.round(5 + game.day * 0.8),
      isBoss: false
    });
  }
  if (game.day % 5 === 0) {
    const bossHp = Math.round(650 * hpScale);
    game.zombies.push({
      id: "boss_" + Date.now(),
      hp: bossHp,
      maxHp: bossHp,
      dmg: Math.round(28 + game.day * 2.2),
      isBoss: true
    });
  }
}

function triggerKingdomFallen() {
  if (game.isGameOver) return;
  game.isGameOver = true;
  const wallTierName = WALL_TIERS[game.wallIndex]?.name || "Perimeter";
  recordRunToLeaderboard("Fallen");
  syncLeaderboardToCloud();
  clearSavedKingdom();

  const screen = document.getElementById("gameover-screen");
  const msg = document.getElementById("gameover-msg");
  if (msg) {
    msg.textContent = `The ${wallTierName} Wall broke! Your kingdom was overrun after surviving ${game.day} day(s) and slaying ${game.stats.enemiesDefeated} undead.`;
  }
  if (screen) screen.classList.remove("hidden");
}

function mainGameLoop(now) {
  const rawDt = Math.min(0.25, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (game && !game.isGameOver) {
    simAccumulator += rawDt;
    const fixedStep = 0.05;
    while (simAccumulator >= fixedStep) {
      tickSimulationStep(fixedStep);
      simAccumulator -= fixedStep;
    }

    if (typeof syncVisualAgents === "function") {
      syncVisualAgents(rawDt);
    }

    uiRefreshTimer += rawDt;
    if (uiRefreshTimer >= 0.25) {
      uiRefreshTimer = 0;
      if (typeof updateHUD === "function") updateHUD();
    }

    autoSaveTimer += rawDt;
    if (autoSaveTimer >= 15) {
      autoSaveTimer = 0;
      persistSaveGame();
    }

    // 15-second Live Neighbor Kingdom presence sync
    neighborSyncTimer += rawDt;
    if (neighborSyncTimer >= 15) {
      neighborSyncTimer = 0;
      if (typeof syncOnlineKingdomPresence === "function") {
        syncOnlineKingdomPresence();
      }
    }

    // 2-minute Global Leaderboard sync
    leaderboardSyncTimer += rawDt;
    if (leaderboardSyncTimer >= 120) {
      leaderboardSyncTimer = 0;
      recordRunToLeaderboard("Active");
      syncLeaderboardToCloud();
    }
  }

  if (typeof renderGameCanvas === "function") {
    renderGameCanvas();
  }

  requestAnimationFrame(mainGameLoop);
}

// ============================================================
// MENU, LEADERBOARD & MODAL BINDINGS
// ============================================================

let currentLeaderboardTab = "days";

function refreshMainMenuButtons() {
  const btnContinue = document.getElementById("btn-continue-game");
  const saved = loadSaveGame();
  if (btnContinue) {
    if (saved && !saved.isGameOver) {
      btnContinue.classList.remove("hidden");
      btnContinue.textContent = `▶ Play Saved Kingdom (Day ${saved.day || 1})`;
    } else {
      btnContinue.classList.add("hidden");
    }
  }
}

function launchNewKingdom() {
  game = defaultGameState();
  persistSaveGame();
  document.getElementById("main-menu")?.classList.add("hidden");
  document.getElementById("gameover-screen")?.classList.add("hidden");
  document.getElementById("game-ui")?.classList.remove("hidden");
  refreshAbandonedCamps(true);
  if (typeof updateHUD === "function") updateHUD();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();
  addLog("👑 A new kingdom rises from the ashes! Build defenses before nightfall.", "good");
}

function continueSavedKingdom() {
  const saved = loadSaveGame();
  if (!saved) {
    launchNewKingdom();
    return;
  }
  game = saved;
  const offlineSummary = applyOfflineEarningsIfAny(game);
  persistSaveGame();

  document.getElementById("main-menu")?.classList.add("hidden");
  document.getElementById("gameover-screen")?.classList.add("hidden");
  document.getElementById("game-ui")?.classList.remove("hidden");
  if (typeof updateHUD === "function") updateHUD();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();

  if (offlineSummary && offlineSummary.lines.length > 0) {
    const modal = document.getElementById("modal-offline");
    const body = document.getElementById("offline-report-body");
    if (body) {
      body.innerHTML = `<p>While you were away for <strong>${offlineSummary.durationText}</strong>, your workers and patrolling soldiers gathered (at 1/100th rate):</p><ul>${offlineSummary.lines
        .map((l) => `<li>${l}</li>`)
        .join("")}</ul>`;
    }
    if (modal) modal.classList.remove("hidden");
  }
}

async function renderLeaderboardScreen() {
  const lb = loadLeaderboardData();
  const signedInLabel = document.getElementById("lb-signed-in-name");
  if (signedInLabel) {
    signedInLabel.textContent = lb.playerName ? `Signed in as: ${lb.playerName}` : "Unclaimed Kingdom";
  }

  // Personal Best column
  const personalEl = document.getElementById("lb-personal-list");
  if (personalEl) {
    personalEl.innerHTML = `
      <div class="lb-row"><div><strong>Personal Best (Days)</strong><br><small>Highest single-kingdom record</small></div><span>${lb.bestDays} Days</span></div>
      <div class="lb-row"><div><strong>Total Horde Slain</strong><br><small>Exact sum across all recorded runs</small></div><span>${lb.totalEnemies} Enemies</span></div>
      <div class="lb-row"><div><strong>Bosses Vanquished</strong><br><small>Zombie Overlords defeated</small></div><span>${lb.totalBosses} Bosses</span></div>
      <div class="lb-row"><div><strong>Peak Kingdom Size</strong><br><small>Largest population reached</small></div><span>${lb.bestPop} People</span></div>
    `;
  }

  // Worldwide Rankings column
  const globalEl = document.getElementById("lb-global-list");
  if (globalEl) {
    globalEl.innerHTML = `<div class="lb-row"><span>Loading live realm rankings...</span></div>`;
    const rows = await fetchGlobalLeaderboard(currentLeaderboardTab);
    if (!rows || rows.length === 0) {
      globalEl.innerHTML = `<div class="lb-row"><span>No rulers recorded yet.</span></div>`;
      return;
    }
    globalEl.innerHTML = rows
      .map((r, idx) => {
        const isMe = r.player_id === lb.playerId;
        const val =
          currentLeaderboardTab === "enemies"
            ? `${r.enemies} Slain`
            : currentLeaderboardTab === "bosses"
            ? `${r.bosses} Bosses`
            : currentLeaderboardTab === "pop"
            ? `${r.pop} Pop`
            : `${r.days} Days`;
        return `
          <div class="lb-row ${isMe ? "lb-row-me" : ""}">
            <div>
              <strong>#${idx + 1} ${r.name}${isMe ? " (You)" : ""}</strong><br>
              <small>Day ${r.days} · ${r.enemies} Slain · ${r.bosses} Bosses</small>
            </div>
            <span>${val}</span>
          </div>
        `;
      })
      .join("");
  }
}

function openLeaderboardWithGate() {
  const lb = loadLeaderboardData();
  if (!lb.nameClaimed || !lb.playerName) {
    const gate = document.getElementById("modal-claim-name");
    if (gate) gate.classList.remove("hidden");
    return;
  }
  document.getElementById("main-menu")?.classList.add("hidden");
  document.getElementById("leaderboard-screen")?.classList.remove("hidden");
  syncLeaderboardToCloud().then(() => renderLeaderboardScreen());
}

window.addEventListener("DOMContentLoaded", () => {
  refreshMainMenuButtons();

  // Intro splash click
  const splash = document.getElementById("intro-splash");
  if (splash) {
    splash.addEventListener("click", () => {
      splash.classList.add("hidden");
      document.getElementById("main-menu")?.classList.remove("hidden");
      refreshMainMenuButtons();
      if (typeof playThemeMusic === "function") playThemeMusic();
    });
  }

  document.getElementById("btn-new-game")?.addEventListener("click", launchNewKingdom);
  document.getElementById("btn-continue-game")?.addEventListener("click", continueSavedKingdom);
  document.getElementById("btn-open-leaderboard")?.addEventListener("click", openLeaderboardWithGate);

  document.getElementById("btn-close-leaderboard")?.addEventListener("click", () => {
    document.getElementById("leaderboard-screen")?.classList.add("hidden");
    document.getElementById("main-menu")?.classList.remove("hidden");
    refreshMainMenuButtons();
  });

  // Leaderboard tab switches
  document.querySelectorAll(".lb-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".lb-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      currentLeaderboardTab = tab.dataset.tab || "days";
      renderLeaderboardScreen();
    });
  });

  // Claim Username Modal
  document.getElementById("btn-submit-claim-name")?.addEventListener("click", async () => {
    const input = document.getElementById("claim-name-input");
    const errEl = document.getElementById("claim-name-error");
    const raw = (input?.value || "").trim();
    if (raw.length < 3 || raw.length > 18) {
      if (errEl) errEl.textContent = "Username must be 3 to 18 characters.";
      return;
    }
    if (errEl) errEl.textContent = "Checking realm records...";
    const res = await claimUniqueUsername(raw);
    if (!res.ok) {
      if (errEl) errEl.textContent = res.error || "Name unavailable.";
      return;
    }
    if (errEl) errEl.textContent = "";
    document.getElementById("modal-claim-name")?.classList.add("hidden");
    openLeaderboardWithGate();
  });

  document.getElementById("btn-cancel-claim-name")?.addEventListener("click", () => {
    document.getElementById("modal-claim-name")?.classList.add("hidden");
  });

  // Close Raid Report & Offline Popups
  document.getElementById("btn-close-raid-report")?.addEventListener("click", () => {
    document.getElementById("modal-raid-report")?.classList.add("hidden");
  });
  document.getElementById("btn-close-offline")?.addEventListener("click", () => {
    document.getElementById("modal-offline")?.classList.add("hidden");
  });

  // Game Over Return to Menu
  document.getElementById("btn-gameover-menu")?.addEventListener("click", () => {
    document.getElementById("gameover-screen")?.classList.add("hidden");
    document.getElementById("game-ui")?.classList.add("hidden");
    document.getElementById("main-menu")?.classList.remove("hidden");
    refreshMainMenuButtons();
  });

  // Pause & Save-Quit
  document.getElementById("btn-pause")?.addEventListener("click", () => {
    if (!game) return;
    game.isPaused = !game.isPaused;
    const btn = document.getElementById("btn-pause");
    if (btn) btn.textContent = game.isPaused ? "▶ Resume" : "⏸ Pause";
  });

  document.getElementById("btn-save-quit")?.addEventListener("click", async () => {
    if (game) {
      persistSaveGame();
      recordRunToLeaderboard("Active");
      await syncLeaderboardToCloud();
    }
    document.getElementById("game-ui")?.classList.add("hidden");
    document.getElementById("main-menu")?.classList.remove("hidden");
    refreshMainMenuButtons();
  });

  requestAnimationFrame(mainGameLoop);
});
