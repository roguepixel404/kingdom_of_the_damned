// main-part2b.js - Simulation Loop (Food Rotting, Blacksmith Wall Repair, Wall-Break Lose), Offline Popup, Leaderboard & Startup

function finishNightToDawn() {
  game.isNight = false;
  game.day++;
  game.phaseTimer = DAY_DURATION;
  game.nightZombieHp = 0;
  game.isBossNight = false;
  game.bossHp = 0;
  game.soldierHpPool = game.soldiers * ARMOR_TIERS[game.armorIndex].hp;
  game.merchantHere = true;
  if (typeof rollMerchantTrades === "function") game.merchantTrades = rollMerchantTrades();

  const need = game.civilians + game.soldiers;
  if (game.resources.meals >= need) { game.resources.meals -= need; game.lastLog = `☀️ Dawn of Day ${game.day}! Everyone ate (${need} meals). Wandering Merchant arrived!`; }
  else { game.resources.meals = 0; game.lastLog = `☀️ Dawn of Day ${game.day}! Low meals—mine Coal & hunt Meat! Wandering Merchant arrived!`; }
  resumeDayTrack();
  persistSaveGame();
}

bindClick("btn-skip-night", () => {
  if (!game || !game.isNight) return;
  if (game.nightZombieHp <= 0 && (!game.isBossNight || game.bossHp <= 0)) { playClickSfx(); finishNightToDawn(); updateNumbersOnly(); }
});

function triggerKingdomFallen(reasonText) {
  isPaused = true;
  game.activeRaid = null;
  recordRunToLeaderboard(true);
  syncLeaderboardToCloud();
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  setTxt("gameover-text", reasonText);
  const goModal = document.getElementById("modal-gameover");
  if (goModal) goModal.classList.remove("hidden");
  updateNumbersOnly();
}

function grantZombieWaveLoot() {
  const zombiesSlain = Math.max(1, Math.ceil((game.nightZombieMaxHp || (60 + game.day * 45)) / 15));
  game.enemiesDefeated = (game.enemiesDefeated || 0) + zombiesSlain;

  const woodDrop = 10 + game.day * 4 + Math.floor(Math.random() * 8);
  const stoneDrop = 8 + game.day * 3 + Math.floor(Math.random() * 6);
  const coalDrop = 3 + Math.floor(game.day * 1.5);
  const drops = [`+${woodDrop} Wood`, `+${stoneDrop} Stone`, `+${coalDrop} Coal`];

  game.resources.wood += woodDrop;
  game.resources.stone += stoneDrop;
  game.resources.coal += coalDrop;

  if (game.day >= 2) {
    const ironDrop = 2 + Math.floor(game.day * 1.2);
    game.resources.iron += ironDrop;
    drops.push(`+${ironDrop} Iron`);
  }
  if (game.day >= 4 && Math.random() < 0.65) {
    const copperDrop = 2 + Math.floor(game.day * 0.8);
    game.resources.copper += copperDrop;
    drops.push(`+${copperDrop} Copper`);
  }
  if (game.day >= 7 && Math.random() < 0.4) {
    const diaDrop = 1 + Math.floor(game.day / 5);
    game.resources.diamond += diaDrop;
    drops.push(`+${diaDrop} Diamond`);
  }
  game.lastLog = `💀 Night Horde (${zombiesSlain} zombies) wiped out! Scavenged ${drops.join(", ")}!`;
}

function grantBossKingLoot() {
  game.enemiesDefeated = (game.enemiesDefeated || 0) + 1;
  game.bossesDefeated = (game.bossesDefeated || 0) + 1;

  const ironLoot = 18 + game.day * 3;
  const copperLoot = 12 + game.day * 2;
  const diamondLoot = 6 + Math.floor(game.day * 0.8);
  const uraniumLoot = game.day >= 10 ? 2 + Math.floor(game.day / 10) : 0;
  const plutoniumLoot = game.day >= 15 && Math.random() < 0.5 ? 1 : 0;

  game.resources.iron += ironLoot;
  game.resources.copper += copperLoot;
  game.resources.diamond += diamondLoot;
  game.resources.meals += 12;
  if (uraniumLoot > 0) game.resources.uranium += uraniumLoot;
  if (plutoniumLoot > 0) game.resources.plutonium += plutoniumLoot;

  let extra = "";
  if (uraniumLoot > 0) extra += `, +${uraniumLoot} Uranium`;
  if (plutoniumLoot > 0) extra += `, +${plutoniumLoot} Plutonium`;
  game.lastLog = `👑 ZOMBIE KING DEFEATED! Looted +${ironLoot} Iron, +${copperLoot} Copper, +${diamondLoot} Diamond${extra} & +12 Meals!`;
}

let autoSaveCounter = 0, mineRollTimer = 0, combatFxTimer = 0, smithClankTimer = 0, musicSaveTimer = 0, rotWarnTimer = 0;

function tickSimulation(dt) {
  if (!game || isPaused || !document.getElementById("screen-play").classList.contains("active")) return;
  const simDt = dt * gameSpeed;
  game.phaseTimer -= simDt;
  const maxPop = game.homes * 4;

  if ((game.reactorFuelTimer || 0) > 0) {
    game.reactorFuelTimer = Math.max(0, game.reactorFuelTimer - simDt);
    if (game.reactorFuelTimer === 0) game.lastLog = "☢️ Nuclear Reactor fuel depleted! Add Uranium or Plutonium.";
  }

  game.happiness = calculateHappiness();
  const eff = getEfficiencyMult();

  // FOOD SPOILAGE / ROTTING (Raw Meat spoils fast; Meals slow)
  const prevRawWhole = Math.floor(game.resources.rawMeat || 0);
  const prevMealsWhole = Math.floor(game.resources.meals || 0);

  if ((game.resources.rawMeat || 0) > 0) {
    const rawLoss = Math.max(0.015, game.resources.rawMeat * 0.011) * simDt;
    game.resources.rawMeat = Math.max(0, game.resources.rawMeat - rawLoss);
  }
  if ((game.resources.meals || 0) > 0) {
    const mealLoss = Math.max(0.004, game.resources.meals * 0.0022) * simDt;
    game.resources.meals = Math.max(0, game.resources.meals - mealLoss);
  }

  rotWarnTimer += simDt;
  if (rotWarnTimer >= 35) {
    const rawLost = prevRawWhole - Math.floor(game.resources.rawMeat || 0);
    const mealLost = prevMealsWhole - Math.floor(game.resources.meals || 0);
    if (rawLost > 0 && (game.workers.kitchen || 0) === 0) {
      rotWarnTimer = 0;
      game.lastLog = "🪰 Uncooked Raw Meat is spoiling! Assign a Kitchen worker to cook it into Meals.";
    } else if (mealLost > 0 && (game.resources.meals || 0) > 25) {
      rotWarnTimer = 0;
      game.lastLog = "🪰 Food in storage slowly rotted over time.";
    }
  }

  for (let i = game.babyGrowList.length - 1; i >= 0; i--) {
    game.babyGrowList[i] -= simDt * eff;
    if (game.babyGrowList[i] <= 0) {
      game.babyGrowList.splice(i, 1);
      game.babies = Math.max(0, game.babies - 1);
      game.civilians += 1;
      game.lastLog = `🧑 A baby grew up into an Adult worker!`;
    }
  }

  if (!game.isNight) {
    if (typeof tickActiveCampRaid === "function") tickActiveCampRaid(simDt);

    if (game.smithBuilt && game.workers.smith > 0) {
      smithClankTimer += simDt;
      if (smithClankTimer >= 6.5) { smithClankTimer = 0; playHammerClankSfx(); }

      const wallMax = WALL_TIERS[game.wallIndex].maxHp;
      if (game.wallHp < wallMax) {
        game.wallHp = Math.min(wallMax, game.wallHp + game.workers.smith * 0.6 * eff * simDt);
      }
    }

    game.resources.wood += game.workers.lumberjack * 0.25 * (1 + (game.levels.lumberjack - 1) * 0.25) * eff * simDt;

    const mW = game.workers.mine, mL = game.levels.mine;
    if (mW > 0) {
      game.resources.stone += mW * 0.18 * eff * simDt;
      game.resources.coal += mW * 0.20 * eff * simDt;
      mineRollTimer += simDt * eff;
      if (mineRollTimer >= 1) {
        const ticks = Math.floor(mineRollTimer);
        mineRollTimer -= ticks;
        for (let t = 0; t < ticks * mW; t++) {
          if (mL >= 2 && Math.random() < 0.45) game.resources.iron += 0.22;
          if (mL >= 3 && Math.random() < 0.35) game.resources.copper += 0.22;
          if (mL >= 4 && Math.random() < 0.25) game.resources.diamond += 0.22;
          if (mL >= 5 && Math.random() < 0.15) game.resources.uranium += 0.22;
          if (mL >= 6 && Math.random() < 0.10) game.resources.plutonium += 0.22;
        }
      }
    }

    game.resources.rawMeat += game.workers.butcher * 0.22 * (1 + (game.levels.butcher - 1) * 0.25) * eff * simDt;

    if (game.workers.kitchen > 0 && game.resources.rawMeat > 0 && game.resources.coal > 0) {
      const cookCap = game.workers.kitchen * 0.24 * (1 + (game.levels.kitchen - 1) * 0.25) * eff * simDt;
      const cooked = Math.min(game.resources.rawMeat, game.resources.coal, cookCap);
      if (cooked > 0) { game.resources.rawMeat -= cooked; game.resources.coal -= cooked; game.resources.meals += cooked; }
    }

    if (game.campBuilt && game.workers.camp > 0) {
      game.trainProgress += (game.workers.camp / Math.max(8, 22 - (game.levels.camp - 1) * 3)) * 100 * eff * simDt;
      if (game.trainProgress >= 100) {
        game.trainProgress -= 100;
        game.workers.camp--;
        game.civilians--;
        game.soldiers++;
        game.soldierHpPool += ARMOR_TIERS[game.armorIndex].hp;
        game.lastLog = `⚔️ An Adult trained into a Soldier guarding outside!`;
      }
    }

    if (game.hospitalBuilt && getTotalPop() < maxPop && game.resources.meals >= 2) {
      game.reproProgress += (0.60 + game.hospitalLevel * 0.35) * eff * simDt;
      if (game.reproProgress >= 100) {
        game.reproProgress = 0;
        game.resources.meals -= 2;
        game.babies += 1;
        game.babyGrowList.push(DAY_DURATION);
        game.lastLog = `👶 A Baby was born at the Hospital!`;
      }
    }
  } else {
    const armor = ARMOR_TIERS[game.armorIndex];
    const smithBonus = game.smithBuilt ? 1 + (game.levels.smith - 1) * 0.15 + game.workers.smith * 0.05 : 1;
    const reactorTowerMult = (game.reactorFuelTimer || 0) > 0 ? 1.5 : 1.0;
    const relicTowerMult = game.relics && game.relics.turretCore ? 1.5 : 1.0;

    const soldierDps = game.soldiers * armor.dps * smithBonus * eff;
    const towerDps = game.towers * 2.5 * reactorTowerMult * relicTowerMult;
    const totalDefenseDps = soldierDps + towerDps;

    const activeEnemies = (game.nightZombieHp > 0 ? 1 : 0) + (game.isBossNight && game.bossHp > 0 ? 1 : 0);
    const zDps = activeEnemies > 0 ? (0.45 + game.day * 0.22) + (game.isBossNight && game.bossHp > 0 ? 1.5 + game.day * 0.15 : 0) : 0;

    if (activeEnemies > 0) {
      combatFxTimer += simDt;
      if (combatFxTimer >= 0.75) {
        combatFxTimer = 0;
        if (typeof spawnCombatVisuals === "function") spawnCombatVisuals(towerDps, soldierDps);
      }

      if (game.isBossNight && game.bossHp > 0) {
        game.bossHp = Math.max(0, game.bossHp - totalDefenseDps * simDt);
        if (game.bossHp === 0) {
          grantBossKingLoot();
          playHammerClankSfx();
          triggerScreenShake();
        }
      } else if (game.nightZombieHp > 0) {
        game.nightZombieHp = Math.max(0, game.nightZombieHp - totalDefenseDps * simDt);
        if (game.nightZombieHp === 0) {
          grantZombieWaveLoot();
          playHammerClankSfx();
        }
      }

      if (game.soldiers > 0) {
        game.soldierHpPool -= zDps * simDt;
        if (game.soldierHpPool <= game.soldiers * armor.hp - armor.hp) {
          game.soldiers = Math.max(0, Math.ceil(game.soldierHpPool / armor.hp));
          game.lastLog = `💀 A Soldier fell defending outside the walls!`;
          triggerScreenShake();
        }
      } else {
        game.wallHp = Math.max(0, game.wallHp - zDps * simDt);
        if (game.wallHp <= 0) {
          playZombieGroanSfx();
          triggerScreenShake();
          const wallName = WALL_TIERS[game.wallIndex].tier;
          triggerKingdomFallen(
            `The ${wallName} Wall broke and the horde overran your kingdom! You survived ${game.day} day(s) and defeated ${game.enemiesDefeated || 0} enemies.`
          );
          return;
        }
      }
    }
  }

  if (game.phaseTimer <= 0) {
    if (!game.isNight) {
      game.isNight = true;
      game.phaseTimer = NIGHT_DURATION;
      game.nightZombieHp = 60 + game.day * 45;
      game.nightZombieMaxHp = game.nightZombieHp;
      game.infectionTimer = 0;
      game.merchantHere = false;
      game.activeRaid = null;
      const mModal = document.getElementById("modal-merchant");
      if (mModal) mModal.classList.add("hidden");
      const cModal = document.getElementById("modal-camp");
      if (cModal) cModal.classList.add("hidden");

      if (game.day % 5 === 0) {
        game.isBossNight = true;
        game.bossMaxHp = 260 + game.day * 90;
        game.bossHp = game.bossMaxHp;
        game.lastLog = `👹 BOSS NIGHT ${game.day}! Zombie Overlord (${game.bossMaxHp} HP) approaches!`;
      } else {
        game.isBossNight = false; game.bossHp = 0; game.bossMaxHp = 0;
        game.lastLog = `🌙 Night ${game.day}! Civilians sheltered at home while Soldiers & Towers defend!`;
      }
      playZombieGroanSfx(); resumeNightTrack(); triggerScreenShake();
    } else {
      finishNightToDawn();
    }
  }

  musicSaveTimer += dt;
  if (musicSaveTimer >= 3) { musicSaveTimer = 0; saveMusicState(); }

  autoSaveCounter += dt;
  if (autoSaveCounter >= 15) { autoSaveCounter = 0; persistSaveGame(); }
  updateNumbersOnly();
}

let lastFrameTime = performance.now(), fpsFrames = 0, fpsTimer = performance.now();
function mainLoop(now) {
  const dt = Math.min(0.25, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  tickSimulation(dt);
  const playEl = document.getElementById("screen-play");
  if (playEl && playEl.classList.contains("active")) {
    if (typeof syncVisualAgents === "function") syncVisualAgents(dt);
    if (typeof renderKingdomCanvas === "function") renderKingdomCanvas();
  }
  fpsFrames++;
  if (now - fpsTimer >= 500) {
    setTxt("fps-counter", `FPS: ${Math.round((fpsFrames * 1000) / (now - fpsTimer))}`);
    fpsFrames = 0; fpsTimer = now;
  }
  requestAnimationFrame(mainLoop);
}

// OFFLINE EARNINGS POPUP HELPER
function showOfflineEarningsModal(report) {
  if (!report || !report.gains) return;
  const modal = document.getElementById("modal-offline");
  const msgEl = document.getElementById("offline-report-msg");
  const lootEl = document.getElementById("offline-report-loot");
  if (!modal || !msgEl || !lootEl) return;

  const mins = Math.max(1, Math.floor(report.elapsedSec / 60));
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  const timeStr = hrs > 0 ? `${hrs}h ${remMins}m` : `${mins} min`;

  msgEl.textContent = `While you were away for ${timeStr}, your workers & patrolling soldiers gathered (at 1/100th speed):`;

  const names = {
    wood: "Wood", stone: "Stone", coal: "Coal", iron: "Iron",
    copper: "Copper", diamond: "Diamond", uranium: "Uranium",
    plutonium: "Plutonium", rawMeat: "Raw Meat", meals: "Meals"
  };
  const lines = Object.entries(report.gains)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `<div>• <strong>+${v} ${names[k] || k}</strong></div>`);

  lootEl.innerHTML = lines.join("");
  modal.classList.remove("hidden");
}

bindClick("btn-close-offline", () => {
  playClickSfx();
  const m = document.getElementById("modal-offline");
  if (m) m.classList.add("hidden");
});

// 2-MINUTE GLOBAL SYNC (WORKS WHETHER WORLD EXISTS OR NOT)
setInterval(() => {
  if (game) {
    recordRunToLeaderboard(false);
  }
  syncLeaderboardToCloud();
  const lbScreen = document.getElementById("screen-leaderboard");
  if (lbScreen && lbScreen.classList.contains("active")) {
    renderLeaderboardScreen();
  }
}, 120000);

// REAL-PLAYER LEADERBOARD RENDERER
let activeLeaderboardCat = "days";

async function renderLeaderboardScreen() {
  const saved = loadSaveGame();
  if (saved) {
    const prevGame = game;
    game = saved;
    recordRunToLeaderboard(false);
    game = prevGame;
  }
  const lb = loadLeaderboardData();
  setTxt("display-player-name", lb.playerName || "Unclaimed");

  const catMeta = {
    days: { field: "days", bestKey: "bestDays", unit: "Days" },
    enemies: { field: "enemies", bestKey: "bestEnemies", unit: "Slain" },
    bosses: { field: "bosses", bestKey: "bestBosses", unit: "Bosses" },
    pop: { field: "pop", bestKey: "bestPop", unit: "People" }
  };
  const meta = catMeta[activeLeaderboardCat] || catMeta.days;

  const yoursList = document.getElementById("lb-yours-list");
  if (yoursList) {
    yoursList.innerHTML = "";
    const bestVal = lb[meta.bestKey] || 0;

    const summaryRows = [
      { label: `Personal Best (${meta.unit})`, sub: "Highest single-kingdom record", val: `${bestVal} ${meta.unit}`, highlight: true },
      { label: "Longest Reign", sub: "Best days survived", val: `${lb.bestDays} Days`, highlight: false },
      { label: "Total Horde Slain", sub: "Exact sum across all recorded runs", val: `${lb.totalEnemies || 0} Enemies`, highlight: false },
      { label: "Peak Kingdom Size", sub: "Most citizens & soldiers at once", val: `${lb.bestPop} People`, highlight: false }
    ];

    summaryRows.forEach((item) => {
      const row = document.createElement("div");
      row.className = `lb-row ${item.highlight ? "lb-you" : ""}`;
      row.innerHTML = `<div class="lb-name">${item.label}<span class="lb-sub">${item.sub}</span></div><div class="lb-score">${item.val}</div>`;
      yoursList.appendChild(row);
    });

    if (lb.runs && lb.runs.length > 0) {
      const sortedRuns = [...lb.runs].sort((a, b) => (b[meta.field] || 0) - (a[meta.field] || 0)).slice(0, 6);
      sortedRuns.forEach((r, idx) => {
        const row = document.createElement("div");
        row.className = "lb-row";
        const tag = r.status === "Active" ? "Active Kingdom" : `Fallen (${r.date || "Recorded"})`;
        row.innerHTML = `<span class="lb-rank">#${idx + 1}</span><div class="lb-name">${tag}<span class="lb-sub">Day ${r.days} · ${r.enemies} Kills · ${r.bosses} Bosses · ${r.pop} Pop</span></div><div class="lb-score">${r[meta.field] || 0} ${meta.unit}</div>`;
        yoursList.appendChild(row);
      });
    } else if (bestVal === 0) {
      const empty = document.createElement("p");
      empty.className = "hint-text";
      empty.style.marginTop = "6px";
      empty.textContent = "Play a kingdom to log your personal records here!";
      yoursList.appendChild(empty);
    }
  }

  const worldList = document.getElementById("lb-world-list");
  if (worldList) {
    worldList.innerHTML = `<p class="hint-text">Loading real players...</p>`;
    await syncLeaderboardToCloud();
    const cloudPlayers = await fetchGlobalLeaderboard();

    const playerName = (lb.playerName || "").trim();
    const playerBest = lb[meta.bestKey] || 0;

    const entries = cloudPlayers.map((p) => ({
      name: p.player_id === lb.playerId ? `${p.name} (You)` : p.name,
      score: p[meta.field] || 0,
      sub: `Day ${p.days || 0} · ${p.enemies || 0} Slain · ${p.bosses || 0} Bosses`,
      isYou: p.player_id === lb.playerId
    }));

    if (playerName && !entries.some((e) => e.isYou)) {
      entries.push({
        name: `${playerName} (You)`,
        score: playerBest,
        sub: `Day ${lb.bestDays} · ${lb.bestEnemies} Slain · ${lb.bestBosses} Bosses`,
        isYou: true
      });
    }

    entries.sort((a, b) => b.score - a.score || (a.isYou ? -1 : 1));
    worldList.innerHTML = "";

    if (entries.length === 0) {
      worldList.innerHTML = `<p class="hint-text">No kingdoms recorded yet. Be the first to claim the throne!</p>`;
      return;
    }

    entries.forEach((entry, idx) => {
      const rank = idx + 1;
      const topClass = rank === 1 ? "lb-top1" : rank === 2 ? "lb-top2" : rank === 3 ? "lb-top3" : "";
      const row = document.createElement("div");
      row.className = `lb-row ${topClass} ${entry.isYou ? "lb-you" : ""}`;
      row.innerHTML = `<span class="lb-rank">#${rank}</span><div class="lb-name">${entry.name}<span class="lb-sub">${entry.sub}</span></div><div class="lb-score">${entry.score} ${meta.unit}</div>`;
      worldList.appendChild(row);
    });
  }
}

function refreshMainMenuButtons() {
  const saved = loadSaveGame();
  const btnPlay = document.getElementById("btn-play");
  if (btnPlay) btnPlay.disabled = !saved;
  const hint = document.getElementById("no-save-hint");
  if (hint) hint.classList.toggle("hidden", Boolean(saved));
}

function togglePauseMenu(force) {
  const playEl = document.getElementById("screen-play");
  if (!playEl || !playEl.classList.contains("active")) return;
  isPaused = typeof force === "boolean" ? force : !isPaused;
  const pModal = document.getElementById("modal-pause");
  if (pModal) pModal.classList.toggle("hidden", !isPaused);
  playClickSfx();
  if (isPaused) { saveMusicState(); persistSaveGame(); }
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const mModal = document.getElementById("modal-merchant");
    const cModal = document.getElementById("modal-camp");
    const uModal = document.getElementById("modal-username");
    const rModal = document.getElementById("modal-raid-report");
    const oModal = document.getElementById("modal-offline");
    if (uModal && !uModal.classList.contains("hidden")) uModal.classList.add("hidden");
    else if (rModal && !rModal.classList.contains("hidden")) rModal.classList.add("hidden");
    else if (oModal && !oModal.classList.contains("hidden")) oModal.classList.add("hidden");
    else if (mModal && !mModal.classList.contains("hidden")) closeMerchantModal();
    else if (cModal && !cModal.classList.contains("hidden")) cModal.classList.add("hidden");
    else togglePauseMenu();
  }
});

// HOVER TOOLTIP CONTROLLER
const tooltipEl = document.getElementById("hover-tooltip");

function showTooltip(html, x, y) {
  if (!tooltipEl || !html) return;
  tooltipEl.innerHTML = html;
  tooltipEl.classList.remove("hidden");
  const pad = 14;
  const rect = tooltipEl.getBoundingClientRect();
  const left = Math.min(window.innerWidth - rect.width - pad, x + pad);
  const top = Math.min(window.innerHeight - rect.height - pad, y + pad);
  tooltipEl.style.left = `${Math.max(pad, left)}px`;
  tooltipEl.style.top = `${Math.max(pad, top)}px`;
}

function hideTooltip() {
  if (tooltipEl) tooltipEl.classList.add("hidden");
}

document.addEventListener("mousemove", (e) => {
  const target = e.target.closest("[data-tip]");
  if (target && target.dataset.tip) {
    showTooltip(target.dataset.tip, e.clientX, e.clientY);
  } else if (e.target.id !== "kingdom-canvas") {
    hideTooltip();
  }
});

if (typeof loadSettings === "function") loadSettings();
loadMusicState();
syncAllSettingsUI();
refreshMainMenuButtons();
requestAnimationFrame(mainLoop);

bindClick("screen-start", () => {
  startMenuMusic(); playClickSfx(); triggerScreenShake(); refreshMainMenuButtons(); showScreen("screen-menu");
});

function launchNewKingdom() {
  game = defaultGameState();
  if (typeof rollMerchantTrades === "function") game.merchantTrades = rollMerchantTrades();
  musicState = { songIndex: 0, dayTime: 0, nightTime: 0 };
  if (playlistAudio) { playlistAudio.pause(); playlistAudio.currentTime = 0; }
  if (nightAudio) { nightAudio.pause(); nightAudio.currentTime = 0; }
  saveMusicState();
  persistSaveGame();
  isPaused = false;
  ["modal-gameover", "modal-merchant", "modal-camp", "modal-raid-report", "modal-offline"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
  buildRightSidebarDOM();
  showScreen("screen-play");
  startInGameMusic();
}

bindClick("btn-new-game", () => {
  playClickSfx(); triggerScreenShake();
  const ovM = document.getElementById("modal-overwrite");
  if (loadSaveGame() && ovM) ovM.classList.remove("hidden");
  else launchNewKingdom();
});

function openLeaderboardWithGate() {
  const lb = loadLeaderboardData();
  if (!lb.playerName || !lb.playerName.trim() || !lb.nameClaimed) {
    const modal = document.getElementById("modal-username");
    const input = document.getElementById("claim-username-input");
    const err = document.getElementById("claim-username-error");
    if (err) err.textContent = "";
    if (input) input.value = "";
    if (modal) modal.classList.remove("hidden");
    if (input) input.focus();
    return;
  }
  renderLeaderboardScreen();
  showScreen("screen-leaderboard");
}

bindClick("btn-leaderboard", () => {
  playClickSfx();
  openLeaderboardWithGate();
});

bindClick("btn-claim-username", async () => {
  const input = document.getElementById("claim-username-input");
  const err = document.getElementById("claim-username-error");
  const btn = document.getElementById("btn-claim-username");
  if (!input) return;

  playClickSfx();
  if (btn) { btn.disabled = true; btn.textContent = "Checking..."; }
  if (err) err.textContent = "";

  const res = await claimUniqueUsername(input.value);

  if (btn) { btn.disabled = false; btn.textContent = "✔ Claim & Enter"; }

  if (!res.ok) {
    if (err) err.textContent = res.error;
    return;
  }

  const modal = document.getElementById("modal-username");
  if (modal) modal.classList.add("hidden");
  renderLeaderboardScreen();
  showScreen("screen-leaderboard");
});

bindClick("btn-cancel-username", () => {
  playClickSfx();
  const modal = document.getElementById("modal-username");
  if (modal) modal.classList.add("hidden");
});

const claimInputEl = document.getElementById("claim-username-input");
if (claimInputEl) {
  claimInputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const btn = document.getElementById("btn-claim-username");
      if (btn) btn.click();
    }
  });
}

bindClick("btn-leaderboard-back", () => {
  playClickSfx();
  refreshMainMenuButtons();
  showScreen("screen-menu");
});

document.querySelectorAll(".btn-lb-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    activeLeaderboardCat = tab.dataset.lbCat || "days";
    document.querySelectorAll(".btn-lb-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    playClickSfx();
    renderLeaderboardScreen();
  });
});

bindClick("btn-play", () => {
  playClickSfx(); triggerScreenShake();
  const s = loadSaveGame();
  if (s) {
    const offlineReport = typeof computeAndApplyOfflineEarnings === "function" ? computeAndApplyOfflineEarnings(s) : null;
    game = s;
    if ((!game.merchantTrades || !game.merchantTrades.length) && typeof rollMerchantTrades === "function") game.merchantTrades = rollMerchantTrades();
    isPaused = false;
    persistSaveGame();
    buildRightSidebarDOM();
    showScreen("screen-play");
    startInGameMusic();
    if (offlineReport) showOfflineEarningsModal(offlineReport);
  }
});

bindClick("btn-settings", () => { playClickSfx(); syncAllSettingsUI(); showScreen("screen-settings"); });
bindClick("btn-confirm-overwrite", () => { playClickSfx(); triggerScreenShake(); const ovM = document.getElementById("modal-overwrite"); if (ovM) ovM.classList.add("hidden"); launchNewKingdom(); });
bindClick("btn-cancel-overwrite", () => { playClickSfx(); const ovM = document.getElementById("modal-overwrite"); if (ovM) ovM.classList.add("hidden"); });
bindClick("btn-gameover-restart", () => { isPaused = false; playClickSfx(); launchNewKingdom(); });
bindClick("btn-gameover-menu", () => { isPaused = false; const goM = document.getElementById("modal-gameover"); if (goM) goM.classList.add("hidden"); playClickSfx(); refreshMainMenuButtons(); showScreen("screen-menu"); startMenuMusic(); });

["slider-music", "pause-slider-music"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("input", (e) => { settings.musicVolume = Number(e.target.value) / 100; settings.musicMuted = settings.musicVolume === 0; syncAllSettingsUI(); persistSettings(); });
});

["toggle-music", "pause-toggle-music"].forEach((id) => bindClick(id, () => {
  const on = settings.musicMuted || settings.musicVolume === 0;
  settings.musicMuted = !on; settings.musicVolume = on ? 1 : 0; syncAllSettingsUI(); persistSettings(); playClickSfx();
}));

["slider-sfx", "pause-slider-sfx"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("input", (e) => { settings.sfxVolume = Number(e.target.value) / 100; settings.sfxMuted = settings.sfxVolume === 0; syncAllSettingsUI(); persistSettings(); });
});

["toggle-sfx", "pause-toggle-sfx"].forEach((id) => bindClick(id, () => {
  const on = settings.sfxMuted || settings.sfxVolume === 0;
  settings.sfxMuted = !on; settings.sfxVolume = on ? 1 : 0; syncAllSettingsUI(); persistSettings(); playClickSfx();
}));

["toggle-fps", "pause-toggle-fps"].forEach((id) => bindClick(id, () => { settings.showFps = !settings.showFps; syncAllSettingsUI(); persistSettings(); playClickSfx(); }));
["toggle-shake", "pause-toggle-shake"].forEach((id) => bindClick(id, () => { settings.screenShake = !settings.screenShake; syncAllSettingsUI(); persistSettings(); playClickSfx(); if (settings.screenShake) triggerScreenShake(); }));
bindClick("btn-settings-back", () => { playClickSfx(); persistSettings(); refreshMainMenuButtons(); showScreen("screen-menu"); });
bindClick("btn-open-pause", () => togglePauseMenu(true));
bindClick("btn-resume-game", () => togglePauseMenu(false));

document.querySelectorAll(".btn-speed").forEach((btn) => btn.addEventListener("click", () => {
  gameSpeed = Number(btn.dataset.speed);
  document.querySelectorAll(".btn-speed").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  playClickSfx(); updateNumbersOnly();
}));

bindClick("btn-save-quit", () => {
  isPaused = false; const pM = document.getElementById("modal-pause"); if (pM) pM.classList.add("hidden");
  playClickSfx(); saveMusicState(); persistSaveGame(); refreshMainMenuButtons(); showScreen("screen-menu"); startMenuMusic();
});
