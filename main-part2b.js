// ============================================================================
// main-part2b.js - Core Game Loop, Physical Wall Siege, Watchtower Arrows & Realm Chat
// ============================================================================

let lastFrameTime = performance.now();
let uiSyncTimer = 0;
let autoSaveTimer = 0;
let leaderboardSyncTimer = 0;
let neighborSyncTimer = 0;
let chatPollTimer = 0;
let realmChatOpen = false;
let realmChatHideTimer = 0;
let isSendingChat = false;
let chatSessionStartMs = Date.now();
const renderedChatIds = new Set();

function gameLoop(now) {
  const rawDt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  const dt = Math.min(rawDt, 0.1);

  if (game && game.started && !isPaused && !game.gameOver) {
    updateSimulation(dt * (gameSpeed || 1));
  }

  if (typeof syncVisualAgents === "function") {
    syncVisualAgents(dt);
  }
  if (typeof renderGameCanvas === "function") {
    renderGameCanvas(dt);
  }

  uiSyncTimer += dt;
  if (uiSyncTimer >= 0.25) {
    uiSyncTimer = 0;
    if (game && game.started && typeof updateTopHUD === "function") {
      updateTopHUD();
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

  if (game && game.started) {
    chatPollTimer += dt;
    if (chatPollTimer >= 3.5) {
      chatPollTimer = 0;
      pollRealmChatMessages();
    }
    if (!realmChatOpen && realmChatHideTimer > 0) {
      realmChatHideTimer = Math.max(0, realmChatHideTimer - dt);
      if (realmChatHideTimer === 0) {
        const box = document.getElementById("realm-chat-box");
        if (box) box.classList.add("chat-faded");
      }
    }
  }

  requestAnimationFrame(gameLoop);
}

function updateSimulation(dt) {
  game.time = (game.time || 0) + dt;
  game.happiness = typeof calculateHappiness === "function" ? calculateHappiness() : 80;

  if (!game.isNight && game.day >= 5 && game.day % 5 === 0) {
    if (game.merchantLastDay !== game.day) {
      game.merchantLastDay = game.day;
      game.merchantActive = true;
      if (typeof MERCHANT_TRADES !== "undefined") {
        const shuffled = [...MERCHANT_TRADES].sort(() => Math.random() - 0.5);
        game.merchantOfferedIds = shuffled.slice(0, 6).map((t) => t.id);
      }
      if (typeof addLog === "function") {
        addLog(`🛒 Day ${game.day}: The Wandering Merchant arrived by the campfire for the day!`, "good");
      }
    }
  } else if (game.merchantActive) {
    game.merchantActive = false;
  }

  if ((game.reactorFuelTimer || 0) > 0) {
    game.reactorFuelTimer = Math.max(0, game.reactorFuelTimer - dt);
  } else if (game.reactorBuilt && (game.resources.uranium || 0) >= 1) {
    game.resources.uranium -= 1;
    game.reactorFuelTimer = 180;
  }

  if (!game.isNight) {
    game.phaseTimer -= dt;
    if (game.phaseTimer <= 0) {
      game.isNight = true;
      game.phaseTimer = typeof NIGHT_DURATION !== "undefined" ? NIGHT_DURATION : 300;
      startNightWave();
      if (typeof startInGameMusic === "function") startInGameMusic();
    }
  } else {
    game.phaseTimer -= dt;
    updateNightCombat(dt);
    if (game.phaseTimer <= 0 && (!game.enemies || game.enemies.length === 0)) {
      game.isNight = false;
      game.phaseTimer = typeof DAY_DURATION !== "undefined" ? DAY_DURATION : 600;
      game.day += 1;
      game.towerArrows = [];
      if (typeof addLog === "function") {
        addLog(`Dawn breaks! Day ${game.day} begins.`, "good");
      }
      if (typeof recordRunToLeaderboard === "function") {
        recordRunToLeaderboard(false);
      }
      if (typeof startInGameMusic === "function") startInGameMusic();
    }
  }

  updateTowerArrows(dt);
  updateEconomyAndSpoilage(dt);
  updatePopulationAndCamps(dt);

  if (typeof tickActiveCampRaid === "function") {
    tickActiveCampRaid(dt);
  }
}

function updateEconomyAndSpoilage(dt) {
  const res = game.resources;
  const w = game.workers || {};
  const lv = game.levels || {};
  const eff = typeof getEfficiencyMult === "function" ? getEfficiencyMult() : 1;

  if (!game.isNight) {
    res.wood += (w.lumberjack || 0) * 0.25 * (1 + ((lv.lumberjack || 1) - 1) * 0.25) * eff * dt;

    if ((w.mine || 0) > 0) {
      const mL = lv.mine || 1;
      const ticks = w.mine * eff * dt;
      res.stone += ticks * 0.18;
      res.coal += ticks * 0.20;
      if (mL >= 2 && Math.random() < 0.45 * dt) res.iron += w.mine * 0.25;
      if (mL >= 3 && Math.random() < 0.35 * dt) res.copper += w.mine * 0.25;
      if (mL >= 4 && Math.random() < 0.25 * dt) res.diamond += w.mine * 0.20;
      if (mL >= 5 && Math.random() < 0.15 * dt) res.uranium += w.mine * 0.15;
      if (mL >= 6 && Math.random() < 0.10 * dt) res.plutonium += w.mine * 0.12;
    }

    const butcherRate = (w.butcher || 0) * 0.40 * (1 + ((lv.butcher || 1) - 1) * 0.28) * eff * dt;
    if (res.rawMeat < 180) {
      res.rawMeat += butcherRate;
    }

    const cooks = w.kitchen || 0;
    if (cooks > 0 && res.rawMeat > 0 && res.coal > 0 && res.meals < 220) {
      const rate = cooks * 0.44 * (1 + ((lv.kitchen || 1) - 1) * 0.28) * eff * dt;
      const cooked = Math.min(res.rawMeat, res.coal, rate);
      res.rawMeat -= cooked;
      res.coal -= cooked * 0.65;
      res.meals += cooked * 1.45;
    }

    if (game.campBuilt && (w.camp || 0) > 0 && getIdleWorkers() > 0 && res.meals >= 15 && res.iron >= 5) {
      game.trainTimer = (game.trainTimer || 0) + (w.camp || 0) * (1 + ((lv.camp || 1) - 1) * 0.25) * dt;
      if (game.trainTimer >= 12) {
        game.trainTimer = 0;
        res.meals -= 15;
        res.iron -= 5;
        game.civilians -= 1;
        game.soldiers += 1;
        if (typeof addLog === "function") addLog("Training Camp trained a new Soldier!", "good");
      }
    }

    const wallMax = (WALL_TIERS[game.wallIndex] || WALL_TIERS[0]).maxHp;
    if (game.smithBuilt && (w.smith || 0) > 0 && game.wallHp < wallMax) {
      const repairAmt = (w.smith || 0) * (0.6 + (lv.smith || 1) * 0.25) * dt;
      game.wallHp = Math.min(wallMax, game.wallHp + repairAmt);
    }
  }

  if (res.rawMeat > 0) {
    res.rawMeat = Math.max(0, res.rawMeat - res.rawMeat * 0.0055 * dt);
  }
  if (res.meals > 0) {
    res.meals = Math.max(0, res.meals - res.meals * 0.0012 * dt);
  }

  const pop = getTotalPop();
  const mealNeed = pop * 0.036 * dt;
  if (res.meals >= mealNeed) {
    res.meals -= mealNeed;
  } else if (res.rawMeat >= mealNeed) {
    res.rawMeat -= mealNeed;
  }
}

function updatePopulationAndCamps(dt) {
  const pop = getTotalPop();
  game.peakPop = Math.max(game.peakPop || 5, pop);

  if (Array.isArray(game.babyGrowList) && game.babyGrowList.length > 0) {
    for (let i = game.babyGrowList.length - 1; i >= 0; i--) {
      game.babyGrowList[i] -= dt;
      if (game.babyGrowList[i] <= 0) {
        game.babyGrowList.splice(i, 1);
        game.babies = Math.max(0, (game.babies || 0) - 1);
        game.civilians = (game.civilians || 0) + 1;
        if (typeof addLog === "function") addLog("A child has grown into an adult villager!", "good");
      }
    }
  }

  if (game.hospitalBuilt && !game.isNight && game.civilians >= 2 && pop < getMaxPop() && (game.resources.meals || 0) >= 8) {
    const reproSpeed = 1 + ((game.hospitalLevel || 1) - 1) * 0.25;
    game.reproTimer = (game.reproTimer || 0) + dt * reproSpeed;
    if (game.reproTimer >= 45) {
      game.reproTimer = 0;
      game.babies = (game.babies || 0) + 1;
      game.babyGrowList.push(90);
      if (typeof addLog === "function") addLog("A baby was born at the Field Hospital!", "good");
    }
  }

  game.abandonedCamps = (game.abandonedCamps || []).filter((c) => !c.cleared);
  game.campSpawnTimer = (game.campSpawnTimer || 0) - dt;
  if (game.campSpawnTimer <= 0 && game.abandonedCamps.length < 4) {
    game.campSpawnTimer = 50;
    const tier = Math.max(1, Math.min(game.telescopeLevel || 1, Math.ceil(game.day / 2)));
    const angle = Math.random() * Math.PI * 2;
    const dist = 420 + tier * 160 + Math.random() * 180;
    const hp = 60 + tier * 55;
    game.abandonedCamps.push({
      id: `camp_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      name: `Ruined Outpost`,
      tier,
      angle,
      dist,
      x: 400 + Math.cos(angle) * dist,
      y: 300 + Math.sin(angle) * dist,
      enemies: 3 + tier * 2,
      zombieHp: hp,
      maxZombieHp: hp,
      survivors: Math.random() < 0.55 ? 1 : 0,
      loot: {
        wood: 25 * tier,
        stone: 20 * tier,
        iron: tier >= 2 ? 8 * tier : 0,
        copper: tier >= 2 ? 6 * tier : 0,
        diamond: tier >= 3 ? 3 * tier : 0,
        meals: 8 * tier
      },
      cleared: false
    });
  }
}

// ============================================================================
// PHYSICAL ZOMBIE WALL SIEGE & WATCHTOWER ARROW VOLLEYS
// ============================================================================

const KINGDOM_CENTER_X = 400;
const KINGDOM_CENTER_Y = 300;
const WALL_RADIUS = 175;

function getWatchtowerPositions() {
  const count = Math.max(0, Number(game && game.towers) || 0);
  const towers = [];
  const towerRingR = WALL_RADIUS - 16;
  for (let i = 0; i < count; i++) {
    const angle = (i / Math.max(1, count)) * Math.PI * 2 - Math.PI / 4;
    towers.push({
      index: i,
      x: KINGDOM_CENTER_X + Math.cos(angle) * towerRingR,
      y: KINGDOM_CENTER_Y + Math.sin(angle) * towerRingR
    });
  }
  return towers;
}

function startNightWave() {
  const count = Math.floor(2 + game.day * 1.6);
  const baseHp = 12 + Math.pow(game.day, 1.35) * 6;
  const baseDmg = 1.2 + Math.pow(game.day, 1.2) * 0.6;

  game.enemies = [];
  game.towerArrows = [];
  game.towerFireTimers = [];

  for (let i = 0; i < count; i++) {
    const isBoss = game.day % 5 === 0 && i === 0;
    const hp = Math.round(isBoss ? baseHp * 3.5 : baseHp);
    const dmg = Number((isBoss ? baseDmg * 2.2 : baseDmg).toFixed(1));
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = WALL_RADIUS + 260 + Math.random() * 140;
    game.enemies.push({
      id: `z_${Date.now()}_${i}`,
      hp,
      maxHp: hp,
      dmg,
      isBoss,
      angle,
      dist: spawnDist,
      x: KINGDOM_CENTER_X + Math.cos(angle) * spawnDist,
      y: KINGDOM_CENTER_Y + Math.sin(angle) * spawnDist,
      speed: isBoss ? 22 : 30 + Math.random() * 10,
      atWall: false,
      attackSwing: Math.random() * Math.PI * 2
    });
  }
  if (typeof playZombieGroanSfx === "function") playZombieGroanSfx();
  if (typeof addLog === "function") {
    addLog(`Night falls! ${count} undead are marching toward your wall!`, "bad");
  }
}

function updateNightCombat(dt) {
  if (!game.enemies || game.enemies.length === 0) return;

  // 1. Move every zombie inward until it physically reaches the perimeter wall
  const stopRadius = WALL_RADIUS + 12;
  let zombiesAtWall = 0;

  for (const e of game.enemies) {
    if (typeof e.angle !== "number") {
      e.angle = Math.random() * Math.PI * 2;
      e.dist = WALL_RADIUS + 240;
      e.speed = e.isBoss ? 22 : 32;
    }
    if (e.dist > stopRadius) {
      e.dist = Math.max(stopRadius, e.dist - (e.speed || 32) * dt);
      e.atWall = e.dist <= stopRadius + 1;
    } else {
      e.atWall = true;
    }
    e.x = KINGDOM_CENTER_X + Math.cos(e.angle) * e.dist;
    e.y = KINGDOM_CENTER_Y + Math.sin(e.angle) * e.dist;
    if (e.atWall) {
      zombiesAtWall += 1;
      e.attackSwing = (e.attackSwing || 0) + dt * 6;
    }
  }

  // 2. Watchtowers actively shoot flying arrows at enemies within range
  const towerPositions = getWatchtowerPositions();
  if (towerPositions.length > 0) {
    if (!Array.isArray(game.towerFireTimers)) game.towerFireTimers = [];
    if (!Array.isArray(game.towerArrows)) game.towerArrows = [];

    const relicMult = game.relics && game.relics.turretCore ? 1.5 : 1.0;
    const arrowDamage = 18 * relicMult;
    const fireInterval = 1.05;
    const maxRange = 460;

    towerPositions.forEach((tw, idx) => {
      game.towerFireTimers[idx] = (game.towerFireTimers[idx] || idx * 0.25) - dt;
      if (game.towerFireTimers[idx] <= 0) {
        // Find closest enemy to this watchtower
        let bestTarget = null;
        let bestDist = maxRange;
        for (const e of game.enemies) {
          const d = Math.hypot(e.x - tw.x, e.y - tw.y);
          if (d <= bestDist) {
            bestDist = d;
            bestTarget = e;
          }
        }
        if (bestTarget) {
          game.towerFireTimers[idx] = fireInterval;
          game.towerArrows.push({
            x: tw.x,
            y: tw.y - 14,
            startX: tw.x,
            startY: tw.y - 14,
            targetId: bestTarget.id,
            targetX: bestTarget.x,
            targetY: bestTarget.y,
            speed: 440,
            dmg: arrowDamage,
            arc: Math.min(36, bestDist * 0.12),
            progress: 0,
            totalDist: Math.max(10, bestDist)
          });
        } else {
          game.towerFireTimers[idx] = 0.25;
        }
      }
    });
  }

  // 3. Soldiers fight zombies that have reached the wall perimeter
  if (zombiesAtWall > 0 && (game.soldiers || 0) > 0) {
    const stats = typeof getSoldierStats === "function" ? getSoldierStats() : { dmg: 8 };
    const soldierDps = game.soldiers * stats.dmg * dt;
    const target = game.enemies.find((e) => e.atWall) || game.enemies[0];
    if (target) {
      target.hp -= soldierDps;
    }
  }

  // 4. Clean up slain enemies
  for (let i = game.enemies.length - 1; i >= 0; i--) {
    if (game.enemies[i].hp <= 0) {
      const dead = game.enemies.splice(i, 1)[0];
      game.enemiesDefeated = (game.enemiesDefeated || 0) + 1;
      if (dead.isBoss) {
        game.bossesDefeated = (game.bossesDefeated || 0) + 1;
      }
    }
  }

  // 5. Only zombies that actually reached the wall deal damage to the wall!
  let hordeDmg = 0;
  for (const e of game.enemies) {
    if (e.atWall) {
      hordeDmg += e.dmg * dt * 0.32;
    }
  }
  if (hordeDmg > 0) {
    game.wallHp = Math.max(0, (game.wallHp || 100) - hordeDmg);
  }

  if (game.wallHp <= 0) {
    triggerKingdomFallen();
  }
}

function updateTowerArrows(dt) {
  if (!Array.isArray(game.towerArrows) || game.towerArrows.length === 0) return;

  for (let i = game.towerArrows.length - 1; i >= 0; i--) {
    const a = game.towerArrows[i];
    const liveTarget = Array.isArray(game.enemies) ? game.enemies.find((e) => e.id === a.targetId) : null;
    if (liveTarget) {
      a.targetX = liveTarget.x;
      a.targetY = liveTarget.y;
    }

    const step = (a.speed * dt) / Math.max(12, a.totalDist);
    a.progress += step;

    const t = Math.min(1, a.progress);
    const linearX = a.startX + (a.targetX - a.startX) * t;
    const linearY = a.startY + (a.targetY - a.startY) * t;
    const heightOffset = Math.sin(t * Math.PI) * (a.arc || 18);

    a.prevX = a.x;
    a.prevY = a.y;
    a.x = linearX;
    a.y = linearY - heightOffset;
    a.angle = Math.atan2(a.y - a.prevY, a.x - a.prevX);

    if (a.progress >= 1) {
      if (liveTarget) {
        liveTarget.hp -= a.dmg || 18;
        liveTarget.hitFlash = 0.18;
      }
      game.towerArrows.splice(i, 1);
    }
  }
}

window.skipRemainingNight = function () {
  if (!game || !game.isNight) return;
  if (Array.isArray(game.enemies) && game.enemies.length > 0) return;
  if (typeof playClickSfx === "function") playClickSfx();
  game.phaseTimer = 0;
  const skipBtn = document.getElementById("btn-skip-night");
  if (skipBtn) skipBtn.classList.add("hidden");
};

function triggerKingdomFallen() {
  if (game.gameOver) return;
  game.gameOver = true;
  isPaused = true;

  if (typeof recordRunToLeaderboard === "function") {
    recordRunToLeaderboard(true);
  }
  if (typeof syncLeaderboardToCloud === "function") {
    syncLeaderboardToCloud();
  }
  try {
    const key = typeof SAVE_KEY !== "undefined" ? SAVE_KEY : "kotd_kingdom_save_v6";
    localStorage.removeItem(key);
  } catch (e) {}

  const goScreen = document.getElementById("screen-gameover");
  const goDesc = document.getElementById("gameover-desc");
  if (goDesc) {
    goDesc.textContent = `The perimeter wall broke! Your kingdom survived ${game.day} day(s) and slew ${game.enemiesDefeated || 0} undead before being overrun.`;
  }
  if (goScreen) {
    goScreen.classList.remove("hidden");
    goScreen.classList.add("active");
  }
}

// ============================================================================
// LOGIN / REGISTER MODAL & ACCOUNT UI
// ============================================================================

function upgradeAuthModalToLogin() {
  const modal = document.getElementById("modal-claim-name");
  if (!modal || modal.dataset.loginUpgraded === "1") return;
  modal.dataset.loginUpgraded = "1";

  const titleEl = modal.querySelector("h2, h3");
  if (titleEl) titleEl.textContent = "👑 Ruler Login & Sign Up";

  const descEl = modal.querySelector("p");
  if (descEl) {
    descEl.textContent = "Enter your Ruler name and password to log in or register a new kingdom account.";
  }

  const nameInput = document.getElementById("input-claim-name");
  if (nameInput && !document.getElementById("input-claim-password")) {
    const wrap = document.createElement("div");
    wrap.style.marginTop = "10px";
    wrap.style.textAlign = "left";
    wrap.innerHTML = `
      <label for="input-claim-password" style="display:block;font-size:12px;color:#cbd5e1;margin-bottom:4px;">PASSWORD</label>
      <input id="input-claim-password" type="password" placeholder="Enter any password..." autocomplete="current-password"
        style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid #475569;background:#0f172a;color:#f8fafc;font-size:14px;" />
    `;
    nameInput.insertAdjacentElement("afterend", wrap);
  }

  const submitBtn = document.getElementById("btn-claim-submit");
  if (submitBtn) submitBtn.textContent = "✔ Login / Register";
}

function openRulerAuthModal(statusHint = "") {
  upgradeAuthModalToLogin();
  const gateModal = document.getElementById("modal-claim-name");
  const errEl = document.getElementById("claim-error-msg");
  const nameInput = document.getElementById("input-claim-name");
  const passInput = document.getElementById("input-claim-password");

  if (errEl) {
    errEl.style.color = statusHint ? "#fbbf24" : "#f87171";
    errEl.textContent = statusHint || "";
  }
  if (passInput) passInput.value = "";
  if (gateModal) {
    gateModal.classList.remove("hidden");
    if (nameInput) setTimeout(() => nameInput.focus(), 50);
  }
}

function refreshMainMenuButtons() {
  const btnCont = document.getElementById("btn-continue-game");
  if (btnCont) {
    let hasSave = false;
    try {
      const key = typeof SAVE_KEY !== "undefined" ? SAVE_KEY : "kotd_kingdom_save_v6";
      hasSave = Boolean(localStorage.getItem(key));
    } catch (e) {}
    btnCont.classList.toggle("hidden", !hasSave);
  }

  const rulerEl = document.getElementById("menu-ruler-name");
  if (rulerEl && typeof loadLeaderboardData === "function") {
    const lb = loadLeaderboardData();
    if (lb.nameClaimed && lb.playerName) {
      rulerEl.innerHTML = `Ruler: <strong>${escapeHtml(lb.playerName)}</strong> <button id="btn-menu-logout" type="button" style="margin-left:8px;padding:2px 8px;font-size:11px;border-radius:5px;border:1px solid #475569;background:#1e293b;color:#cbd5e1;cursor:pointer;">Switch / Log Out</button>`;
    } else {
      rulerEl.innerHTML = `Ruler: Not logged in <button id="btn-menu-login" type="button" style="margin-left:8px;padding:3px 10px;font-size:11px;border-radius:5px;border:1px solid #eab308;background:#422006;color:#fde047;cursor:pointer;">🔑 Login / Register</button>`;
    }

    const loginBtn = document.getElementById("btn-menu-login");
    if (loginBtn) {
      loginBtn.addEventListener("click", () => openRulerAuthModal());
    }
    const logoutBtn = document.getElementById("btn-menu-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        if (typeof logoutRulerAccount === "function") logoutRulerAccount();
        refreshMainMenuButtons();
        openRulerAuthModal("Logged out. Enter a Ruler name & password to log in or register.");
      });
    }
  }
}

function launchNewKingdom() {
  if (typeof defaultGameState === "function") {
    game = defaultGameState();
  }
  game.started = true;
  isPaused = false;
  game.gameOver = false;

  resetRealmChatSession();
  showScreen("screen-play");
  initRealmChatUI();
  if (typeof resizeCanvas === "function") resizeCanvas();
  if (typeof buildLeftSidebarDOM === "function") buildLeftSidebarDOM();
  if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
  if (typeof updateTopHUD === "function") updateTopHUD();
  if (typeof persistSaveGame === "function") persistSaveGame();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();
  if (typeof startInGameMusic === "function") startInGameMusic();
}

function continueSavedKingdom() {
  const loaded = typeof loadSaveGame === "function" ? loadSaveGame() : null;
  if (!loaded) {
    launchNewKingdom();
    return;
  }
  game = loaded;
  const offline = typeof computeAndApplyOfflineEarnings === "function" ? computeAndApplyOfflineEarnings(game) : null;

  game.started = true;
  isPaused = false;
  game.gameOver = false;

  resetRealmChatSession();
  showScreen("screen-play");
  initRealmChatUI();
  if (typeof resizeCanvas === "function") resizeCanvas();
  if (typeof buildLeftSidebarDOM === "function") buildLeftSidebarDOM();
  if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
  if (typeof updateTopHUD === "function") updateTopHUD();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();
  if (typeof startInGameMusic === "function") startInGameMusic();

  if (offline && offline.gains) {
    const modal = document.getElementById("modal-offline");
    const list = document.getElementById("offline-gains-list");
    if (list && typeof formatCostStr === "function") {
      list.textContent = `While away (${Math.floor(offline.elapsedSec / 60)}m): ${formatCostStr(offline.gains)}`;
    }
    if (modal) modal.classList.remove("hidden");
  }
}

function renderLeaderboardScreen(category = "days") {
  const listEl = document.getElementById("lb-global-list");
  const personalEl = document.getElementById("lb-personal-list");
  const signedEl = document.getElementById("lb-signed-in-name");
  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { playerName: "" };

  if (signedEl) {
    if (lb.playerName && lb.nameClaimed) {
      signedEl.innerHTML = `Signed in as: <strong>${escapeHtml(lb.playerName)}</strong> <button id="btn-lb-switch-acct" type="button" style="margin-left:8px;padding:2px 8px;font-size:11px;border-radius:5px;border:1px solid #475569;background:#1e293b;color:#cbd5e1;cursor:pointer;">Switch Account</button>`;
      const swBtn = document.getElementById("btn-lb-switch-acct");
      if (swBtn) {
        swBtn.addEventListener("click", () => {
          if (typeof logoutRulerAccount === "function") logoutRulerAccount();
          refreshMainMenuButtons();
          openRulerAuthModal("Switched account. Log in or register below:");
        });
      }
    } else {
      signedEl.textContent = "Not signed in";
    }
  }

  if (personalEl) {
    personalEl.innerHTML = `
      <div class="lb-row"><span>Personal Best (Days)</span><strong>${lb.bestDays || (game ? game.day : 1)} Days</strong></div>
      <div class="lb-row"><span>Total Horde Slain</span><strong>${lb.bestEnemies || (game ? game.enemiesDefeated || 0 : 0)} Enemies</strong></div>
      <div class="lb-row"><span>Bosses Slain</span><strong>${lb.bestBosses || (game ? game.bossesDefeated || 0 : 0)} Bosses</strong></div>
      <div class="lb-row"><span>Peak Population</span><strong>${lb.bestPop || (game ? game.peakPop || 5 : 5)} Citizens</strong></div>
    `;
  }

  if (listEl && typeof fetchGlobalLeaderboard === "function") {
    listEl.innerHTML = `<div class="lb-row"><span>Loading worldwide rankings...</span></div>`;
    fetchGlobalLeaderboard(category).then((rows) => {
      if (!rows || rows.length === 0) {
        listEl.innerHTML = `<div class="lb-row"><span>No players ranked yet.</span></div>`;
        return;
      }
      const sorted = [...rows].sort((a, b) => (b[category] || 0) - (a[category] || 0));
      listEl.innerHTML = sorted
        .map((r, idx) => {
          const isMe = lb.playerName && r.name && r.name.toLowerCase() === lb.playerName.toLowerCase();
          const metric =
            category === "enemies"
              ? `${r.enemies || 0} Slain`
              : category === "bosses"
              ? `${r.bosses || 0} Bosses`
              : category === "pop"
              ? `${r.pop || 5} Pop`
              : `${r.days || 1} Days`;
          return `<div class="lb-row ${isMe ? "lb-me" : ""}">
            <span>#${idx + 1} <strong>${escapeHtml(r.name || "Unknown")}${isMe ? " (You)" : ""}</strong></span>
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

  if (!lb.playerName || !lb.nameClaimed) {
    openRulerAuthModal();
    return;
  }
  showScreen("screen-leaderboard");
  renderLeaderboardScreen("days");
}

// ============================================================================
// REALM CHAT UI & "/" HOTKEY (Session-Wiped on Leave/Rejoin)
// ============================================================================

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resetRealmChatSession() {
  chatSessionStartMs = Date.now();
  renderedChatIds.clear();
  window.lastChatMessageId = 0;
  closeRealmChat();
  const list = document.getElementById("realm-chat-messages");
  if (list) list.innerHTML = "";
}

function initRealmChatUI() {
  if (document.getElementById("realm-chat-box")) return;

  const style = document.createElement("style");
  style.textContent = `
    #realm-chat-box {
      position: fixed;
      left: 295px;
      bottom: 14px;
      width: 340px;
      max-width: calc(100vw - 320px);
      background: rgba(11, 15, 23, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 8px;
      padding: 8px 10px;
      z-index: 1200;
      font-family: inherit;
      color: #e2e8f0;
      box-shadow: 0 6px 20px rgba(0,0,0,0.55);
      transition: opacity 0.35s ease;
    }
    #realm-chat-box.chat-faded { opacity: 0.45; }
    #realm-chat-box:hover { opacity: 1 !important; }
    #realm-chat-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      color: #94a3b8;
      margin-bottom: 5px;
      user-select: none;
    }
    #realm-chat-messages {
      max-height: 135px;
      overflow-y: auto;
      font-size: 12.5px;
      line-height: 1.4;
      display: flex;
      flex-direction: column;
      gap: 3px;
      margin-bottom: 6px;
      padding-right: 4px;
    }
    .chat-line { word-break: break-word; }
    .chat-sender { font-weight: 700; color: #facc15; margin-right: 5px; }
    .chat-sender.me { color: #4ade80; }
    .chat-sys { color: #f87171; font-style: italic; font-size: 12px; }
    #realm-chat-input-wrap { display: none; gap: 6px; }
    #realm-chat-box.chat-open #realm-chat-input-wrap { display: flex; }
    #realm-chat-input {
      flex: 1;
      background: rgba(15, 23, 42, 0.95);
      border: 1px solid #475569;
      border-radius: 5px;
      color: #f8fafc;
      padding: 5px 8px;
      font-size: 12.5px;
      outline: none;
    }
    #realm-chat-input:focus { border-color: #eab308; }
    #realm-chat-send {
      background: #ca8a04;
      color: #0f172a;
      border: none;
      border-radius: 5px;
      padding: 5px 10px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
    }
  `;
  document.head.appendChild(style);

  const playScreen = document.getElementById("screen-play") || document.body;
  const box = document.createElement("div");
  box.id = "realm-chat-box";
  box.className = "chat-faded";
  box.innerHTML = `
    <div id="realm-chat-header">
      <span>💬 Realm Chat</span>
      <span>Press <strong>/</strong> to chat</span>
    </div>
    <div id="realm-chat-messages"></div>
    <div id="realm-chat-input-wrap">
      <input id="realm-chat-input" type="text" maxlength="140" placeholder="Say something to the realm..." autocomplete="off" />
      <button id="realm-chat-send" type="button">Send</button>
    </div>
  `;
  playScreen.appendChild(box);

  const input = document.getElementById("realm-chat-input");
  const sendBtn = document.getElementById("realm-chat-send");

  const handleSend = async () => {
    if (!input || isSendingChat) return;
    const text = input.value.trim();
    if (!text) {
      closeRealmChat();
      return;
    }
    isSendingChat = true;
    input.value = "";
    try {
      if (typeof sendRealmChatMessage === "function") {
        const res = await sendRealmChatMessage(text);
        if (!res.ok) {
          appendChatSystemNotice(res.error || "Could not send message.");
        } else if (res.row) {
          appendRealmChatRow(res.row, true);
        }
      }
    } finally {
      isSendingChat = false;
    }
    closeRealmChat();
  };

  if (sendBtn) sendBtn.addEventListener("click", handleSend);
  if (input) {
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        handleSend();
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeRealmChat();
      }
    });
  }
}

function openRealmChat() {
  initRealmChatUI();
  const box = document.getElementById("realm-chat-box");
  const input = document.getElementById("realm-chat-input");
  if (!box || !input) return;

  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { nameClaimed: false, playerName: "" };
  box.classList.remove("chat-faded");
  realmChatHideTimer = 10;

  if (!lb.nameClaimed || !lb.playerName) {
    appendChatSystemNotice("🔒 Log in with a Ruler name & password first to use Realm Chat!");
    openRulerAuthModal("Log in or register a Ruler account to unlock Realm Chat:");
    return;
  }

  realmChatOpen = true;
  box.classList.add("chat-open");
  input.focus();
}

function closeRealmChat() {
  const box = document.getElementById("realm-chat-box");
  const input = document.getElementById("realm-chat-input");
  realmChatOpen = false;
  realmChatHideTimer = 8;
  if (box) box.classList.remove("chat-open");
  if (input) input.blur();
}

function appendChatSystemNotice(msg) {
  const list = document.getElementById("realm-chat-messages");
  if (!list) return;
  const div = document.createElement("div");
  div.className = "chat-line chat-sys";
  div.textContent = msg;
  list.appendChild(div);
  list.scrollTop = list.scrollHeight;
}

function appendRealmChatRow(row, bypassSessionFilter = false) {
  const list = document.getElementById("realm-chat-messages");
  if (!list || !row) return;

  if (row.id !== undefined && row.id !== null) {
    const numId = Number(row.id);
    if (numId > (window.lastChatMessageId || 0)) {
      window.lastChatMessageId = numId;
    }
    if (renderedChatIds.has(numId)) return;

    if (!bypassSessionFilter && row.created_at) {
      const msgTime = new Date(row.created_at).getTime();
      if (!Number.isNaN(msgTime) && msgTime < chatSessionStartMs - 1500) {
        renderedChatIds.add(numId);
        return;
      }
    }
    renderedChatIds.add(numId);
  }

  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : {};
  const isMe = lb.playerName && row.sender_name && row.sender_name.toLowerCase() === lb.playerName.toLowerCase();

  const div = document.createElement("div");
  div.className = "chat-line";
  div.innerHTML = `<span class="chat-sender ${isMe ? "me" : ""}">${escapeHtml(row.sender_name || "Ruler")}:</span><span>${escapeHtml(row.message || "")}</span>`;
  list.appendChild(div);

  while (list.children.length > 40) {
    list.removeChild(list.firstChild);
  }
  list.scrollTop = list.scrollHeight;

  const box = document.getElementById("realm-chat-box");
  if (box) {
    box.classList.remove("chat-faded");
    realmChatHideTimer = 9;
  }
}

async function pollRealmChatMessages(initial = false) {
  if (typeof fetchRecentRealmChat !== "function") return;
  const rows = await fetchRecentRealmChat(initial ? 0 : window.lastChatMessageId || 0);
  if (!Array.isArray(rows) || rows.length === 0) return;
  rows.forEach((r) => appendRealmChatRow(r, false));
}

// ============================================================================
// UI EVENT BINDINGS & BOOT
// ============================================================================

function bindAllUIEvents() {
  upgradeAuthModalToLogin();

  const goMenuFromTitle = () => {
    const titleEl = document.getElementById("screen-title") || document.getElementById("screen-start");
    if (titleEl && (titleEl.classList.contains("active") || !titleEl.classList.contains("hidden"))) {
      refreshMainMenuButtons();
      showScreen("screen-menu");
      if (typeof startMenuMusic === "function") startMenuMusic();
    }
  };

  const titleScreen = document.getElementById("screen-title") || document.getElementById("screen-start");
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
    const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : "";
    const isTyping = activeTag === "input" || activeTag === "textarea";

    if (e.key === "/" && game && game.started && !isTyping) {
      e.preventDefault();
      openRealmChat();
      return;
    }

    if (!isTyping && (e.key === "Enter" || e.key === " ")) {
      goMenuFromTitle();
    }
  });

  const btnNew = document.getElementById("btn-new-game");
  if (btnNew) btnNew.addEventListener("click", launchNewKingdom);

  const btnCont = document.getElementById("btn-continue-game");
  if (btnCont) btnCont.addEventListener("click", continueSavedKingdom);

  const btnLb = document.getElementById("btn-leaderboard");
  if (btnLb) btnLb.addEventListener("click", openLeaderboardWithGate);

  const btnInstr = document.getElementById("btn-instructions");
  if (btnInstr) btnInstr.addEventListener("click", () => showScreen("screen-instructions"));

  const btnSettings = document.getElementById("btn-settings");
  if (btnSettings) btnSettings.addEventListener("click", () => showScreen("screen-settings"));

  const backIds = ["btn-lb-back", "btn-instr-back", "btn-settings-back", "btn-gameover-menu", "btn-play-menu"];
  backIds.forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", () => {
        if (typeof persistSaveGame === "function" && game && !game.gameOver) persistSaveGame();
        if (game) game.started = false;
        resetRealmChatSession();
        refreshMainMenuButtons();
        showScreen("screen-menu");
        if (typeof startMenuMusic === "function") startMenuMusic();
      });
    }
  });

  const btnPause = document.getElementById("btn-pause");
  if (btnPause) {
    btnPause.addEventListener("click", () => {
      isPaused = !isPaused;
      btnPause.textContent = isPaused ? "▶ Resume" : "⏸ Pause";
      const pauseModal = document.getElementById("modal-pause");
      if (pauseModal) pauseModal.classList.toggle("hidden", !isPaused);
    });
  }

  document.querySelectorAll(".lb-tab, .btn-lb-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".lb-tab, .btn-lb-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      renderLeaderboardScreen(tab.dataset.cat || "days");
    });
  });

  const btnClaimSubmit = document.getElementById("btn-claim-submit");
  if (btnClaimSubmit) {
    btnClaimSubmit.addEventListener("click", async () => {
      const input = document.getElementById("input-claim-name");
      const passInput = document.getElementById("input-claim-password");
      const errEl = document.getElementById("claim-error-msg");
      const rawName = input ? input.value.trim() : "";
      const rawPass = passInput ? passInput.value : "";

      if (!rawName || rawName.length < 2) {
        if (errEl) {
          errEl.style.color = "#f87171";
          errEl.textContent = "Ruler name must be at least 2 characters.";
        }
        return;
      }
      if (typeof loginOrRegisterRuler === "function") {
        btnClaimSubmit.disabled = true;
        const res = await loginOrRegisterRuler(rawName, rawPass);
        btnClaimSubmit.disabled = false;
        if (!res.ok) {
          if (errEl) {
            errEl.style.color = "#f87171";
            errEl.textContent = res.error || "Login failed.";
          }
          return;
        }
      }
      const gateModal = document.getElementById("modal-claim-name");
      if (gateModal) gateModal.classList.add("hidden");
      refreshMainMenuButtons();
      if (!game || !game.started) {
        showScreen("screen-leaderboard");
        renderLeaderboardScreen("days");
      }
    });
  }

  const btnClaimCancel = document.getElementById("btn-claim-cancel");
  if (btnClaimCancel) {
    btnClaimCancel.addEventListener("click", () => {
      const gateModal = document.getElementById("modal-claim-name");
      if (gateModal) gateModal.classList.add("hidden");
    });
  }

  const btnSendRaid = document.getElementById("btn-send-raid");
  if (btnSendRaid && typeof startAnimatedCampRaid === "function") {
    btnSendRaid.addEventListener("click", startAnimatedCampRaid);
  }

  const closeIds = ["btn-close-raid-report", "btn-close-offline", "btn-close-neighbor", "btn-close-camp", "btn-close-merchant"];
  closeIds.forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", () => {
        const modal = btn.closest(".modal-overlay, .modal");
        if (modal) modal.classList.add("hidden");
      });
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof loadSettings === "function") loadSettings();
    if (typeof syncAllSettingsUI === "function") syncAllSettingsUI();
    bindAllUIEvents();
    refreshMainMenuButtons();
    requestAnimationFrame(gameLoop);
  });
} else {
  if (typeof loadSettings === "function") loadSettings();
  if (typeof syncAllSettingsUI === "function") syncAllSettingsUI();
  bindAllUIEvents();
  refreshMainMenuButtons();
  requestAnimationFrame(gameLoop);
}
