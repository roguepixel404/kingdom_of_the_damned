// ============================================================================
// main-part2b.js - Core Game Loop, Login/Account Gate, Realm Chat (/) & Routing
// ============================================================================

let lastFrameTime = performance.now();
let uiSyncTimer = 0;
let autoSaveTimer = 0;
let leaderboardSyncTimer = 0;
let neighborSyncTimer = 0;
let chatSyncTimer = 0;
let realmChatOpen = false;
let realmChatFadeTimer = 0;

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

  chatSyncTimer += dt;
  if (chatSyncTimer >= 3.5) {
    chatSyncTimer = 0;
    if (game && game.started && typeof pollRealmChat === "function") {
      pollRealmChat();
    }
  }

  if (!realmChatOpen && realmChatFadeTimer > 0) {
    realmChatFadeTimer = Math.max(0, realmChatFadeTimer - dt);
    if (realmChatFadeTimer === 0) {
      const box = document.getElementById("realm-chat-box");
      if (box) box.classList.add("chat-faded");
    }
  }

  requestAnimationFrame(gameLoop);
}

function updateSimulation(dt) {
  game.time = (game.time || 0) + dt;
  game.happiness = typeof calculateHappiness === "function" ? calculateHappiness() : 80;

  // Wandering Merchant visits all day on Day 5, Day 10, Day 15, Day 20, etc.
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
      if (typeof addLog === "function") {
        addLog(`Dawn breaks! Day ${game.day} begins.`, "good");
      }
      if (typeof recordRunToLeaderboard === "function") {
        recordRunToLeaderboard(false);
      }
      if (typeof startInGameMusic === "function") startInGameMusic();
    }
  }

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

    res.rawMeat += (w.butcher || 0) * 0.22 * (1 + ((lv.butcher || 1) - 1) * 0.25) * eff * dt;

    const cooks = w.kitchen || 0;
    if (cooks > 0 && res.rawMeat > 0 && res.coal > 0) {
      const rate = cooks * 0.24 * (1 + ((lv.kitchen || 1) - 1) * 0.25) * eff * dt;
      const cooked = Math.min(res.rawMeat, res.coal, rate);
      res.rawMeat -= cooked;
      res.coal -= cooked;
      res.meals += cooked;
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
    res.rawMeat = Math.max(0, res.rawMeat - res.rawMeat * 0.008 * dt);
  }
  if (res.meals > 0) {
    res.meals = Math.max(0, res.meals - res.meals * 0.0015 * dt);
  }

  const pop = getTotalPop();
  const mealNeed = pop * 0.04 * dt;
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

function startNightWave() {
  const count = Math.floor(2 + game.day * 1.6);
  const baseHp = 12 + Math.pow(game.day, 1.35) * 6;
  const baseDmg = 1.2 + Math.pow(game.day, 1.2) * 0.6;

  game.enemies = [];
  for (let i = 0; i < count; i++) {
    const isBoss = game.day % 5 === 0 && i === 0;
    const hp = Math.round(isBoss ? baseHp * 3.5 : baseHp);
    const dmg = Number((isBoss ? baseDmg * 2.2 : baseDmg).toFixed(1));
    game.enemies.push({
      id: i,
      hp,
      maxHp: hp,
      dmg,
      isBoss
    });
  }
  if (typeof playZombieGroanSfx === "function") playZombieGroanSfx();
  if (typeof addLog === "function") {
    addLog(`Night falls! ${count} undead approach the perimeter wall!`, "bad");
  }
}

function updateNightCombat(dt) {
  if (!game.enemies || game.enemies.length === 0) return;

  const stats = typeof getSoldierStats === "function" ? getSoldierStats() : { dmg: 8 };
  const soldierDps = (game.soldiers || 0) * stats.dmg;
  const relicMult = game.relics && game.relics.turretCore ? 1.5 : 1.0;
  const towerDps = (game.towers || 0) * 16 * relicMult;
  const totalDps = (soldierDps + towerDps + 2) * dt;

  const target = game.enemies[0];
  target.hp -= totalDps;
  if (target.hp <= 0) {
    game.enemies.shift();
    game.enemiesDefeated = (game.enemiesDefeated || 0) + 1;
    if (target.isBoss) {
      game.bossesDefeated = (game.bossesDefeated || 0) + 1;
    }
  }

  let hordeDmg = 0;
  for (const e of game.enemies) {
    hordeDmg += e.dmg * dt * 0.28;
  }
  game.wallHp = Math.max(0, (game.wallHp || 100) - hordeDmg);

  if (game.wallHp <= 0) {
    triggerKingdomFallen();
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
// LOGIN / SIGN-UP MODAL (RULER NAME + PASSWORD)
// ============================================================================

function ensureLoginModalUI() {
  let modal = document.getElementById("modal-claim-name");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal-claim-name";
    modal.className = "modal-overlay hidden";
    document.body.appendChild(modal);
  }

  modal.innerHTML = `
    <div class="modal-box" style="max-width:410px;">
      <h3 style="color:#e6c15c;font-size:1.25rem;text-align:center;">👑 Ruler Login & Sign Up</h3>
      <p style="font-size:0.84rem;color:#cfc4c8;text-align:center;line-height:1.4;">
        Enter your Ruler name and password to log in or register a new kingdom account.
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <label style="font-size:0.78rem;color:#d4af37;font-weight:700;">RULER NAME</label>
        <input id="input-claim-name" class="lb-input" style="width:100%;padding:9px 11px;" type="text" maxlength="18" placeholder="Enter Ruler name..." autocomplete="username" />
        <label style="font-size:0.78rem;color:#d4af37;font-weight:700;margin-top:4px;">PASSWORD</label>
        <input id="input-claim-password" class="lb-input" style="width:100%;padding:9px 11px;" type="password" placeholder="Enter password (any length)..." autocomplete="current-password" />
      </div>
      <div id="claim-error-msg" style="font-size:0.8rem;color:#ff8a80;min-height:18px;text-align:center;"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end;">
        <button id="btn-claim-cancel" class="btn-gothic" style="padding:9px 14px;font-size:0.88rem;">Cancel</button>
        <button id="btn-claim-submit" class="btn-gothic" style="padding:9px 16px;font-size:0.88rem;border-color:#ffd54f;color:#ffe082;">✔ Login / Register</button>
      </div>
    </div>
  `;

  const nameInput = document.getElementById("input-claim-name");
  const passInput = document.getElementById("input-claim-password");
  const submitBtn = document.getElementById("btn-claim-submit");
  const cancelBtn = document.getElementById("btn-claim-cancel");
  const errEl = document.getElementById("claim-error-msg");

  const handleSubmit = async () => {
    const rawName = nameInput ? nameInput.value.trim() : "";
    const rawPass = passInput ? passInput.value : "";

    if (!rawName || rawName.length < 2) {
      if (errEl) errEl.textContent = "Ruler name must be at least 2 characters.";
      return;
    }

    submitBtn.disabled = true;
    if (errEl) {
      errEl.style.color = "#ffe082";
      errEl.textContent = "Signing in...";
    }

    const res = await loginOrRegisterRuler(rawName, rawPass);
    submitBtn.disabled = false;

    if (!res.ok) {
      if (errEl) {
        errEl.style.color = "#ff8a80";
        errEl.textContent = res.error || "Login failed.";
      }
      return;
    }

    if (errEl) errEl.textContent = "";
    modal.classList.add("hidden");
    refreshMainMenuButtons();

    if (typeof addLog === "function" && game && game.started) {
      addLog(
        res.mode === "login"
          ? `👑 Welcome back, Ruler ${rawName}!`
          : `👑 Registered new Ruler account: ${rawName}!`,
        "good"
      );
    }

    if (window._afterLoginAction === "leaderboard") {
      window._afterLoginAction = null;
      showScreen("screen-leaderboard");
      renderLeaderboardScreen("days");
    } else if (window._afterLoginAction === "chat") {
      window._afterLoginAction = null;
      openRealmChat();
    }
  };

  if (submitBtn) submitBtn.addEventListener("click", handleSubmit);
  if (cancelBtn) cancelBtn.addEventListener("click", () => modal.classList.add("hidden"));
  [nameInput, passInput].forEach((inp) => {
    if (inp) {
      inp.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") handleSubmit();
        if (e.key === "Escape") modal.classList.add("hidden");
      });
    }
  });
}

function openRulerLoginModal(afterAction = null) {
  window._afterLoginAction = afterAction;
  ensureLoginModalUI();
  const modal = document.getElementById("modal-claim-name");
  const nameInput = document.getElementById("input-claim-name");
  const passInput = document.getElementById("input-claim-password");
  const errEl = document.getElementById("claim-error-msg");
  if (errEl) errEl.textContent = "";
  if (passInput) passInput.value = "";
  if (modal) modal.classList.remove("hidden");
  if (nameInput) {
    nameInput.value = "";
    setTimeout(() => nameInput.focus(), 30);
  }
}

// ============================================================================
// REALM CHAT UI & KEYBOARD CONTROLS (PRESS "/" TO CHAT - LOGGED-IN RULERS ONLY)
// ============================================================================

function injectRealmChatUI() {
  if (document.getElementById("realm-chat-box")) return;

  const style = document.createElement("style");
  style.textContent = `
    #realm-chat-box {
      position: fixed;
      left: 282px;
      bottom: 14px;
      width: min(360px, calc(100vw - 564px));
      min-width: 240px;
      z-index: 35;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-family: inherit;
      transition: opacity 0.35s ease;
    }
    #realm-chat-box.chat-faded #realm-chat-messages {
      opacity: 0.45;
    }
    #realm-chat-messages {
      max-height: 150px;
      overflow-y: auto;
      background: rgba(13, 10, 18, 0.78);
      border: 1px solid rgba(107, 83, 53, 0.65);
      border-radius: 6px;
      padding: 6px 9px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.78rem;
      color: #ede6e3;
      pointer-events: auto;
    }
    .chat-line { line-height: 1.3; word-break: break-word; }
    .chat-sender { font-weight: 700; color: #ffd54f; }
    .chat-sender.chat-me { color: #81c784; }
    .chat-sys { color: #ff9c9c; font-style: italic; }
    .chat-hint {
      font-size: 0.72rem;
      color: rgba(230, 193, 92, 0.85);
      text-shadow: 0 1px 3px #000;
      pointer-events: none;
    }
    #realm-chat-input-wrap {
      display: flex;
      gap: 6px;
    }
    #realm-chat-input {
      flex: 1;
      background: rgba(18, 13, 24, 0.96);
      border: 1.5px solid #e6c15c;
      color: #fff;
      padding: 6px 10px;
      border-radius: 5px;
      font-size: 0.82rem;
      user-select: text;
    }
    #realm-chat-input:focus { outline: none; }
  `;
  document.head.appendChild(style);

  const box = document.createElement("div");
  box.id = "realm-chat-box";
  box.className = "hidden chat-faded";
  box.innerHTML = `
    <div id="realm-chat-messages"></div>
    <div id="realm-chat-hint" class="chat-hint">Press <strong>/</strong> to chat with online Rulers</div>
    <div id="realm-chat-input-wrap" class="hidden">
      <input id="realm-chat-input" type="text" maxlength="140" placeholder="Say something to the realm... (Enter to send, Esc to close)" />
    </div>
  `;
  document.body.appendChild(box);

  const input = document.getElementById("realm-chat-input");
  if (input) {
    input.addEventListener("keydown", async (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        closeRealmChat();
        return;
      }
      if (e.key === "Enter") {
        const text = input.value.trim();
        input.value = "";
        closeRealmChat();
        if (!text) return;

        const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { nameClaimed: false };
        if (!lb.nameClaimed || !lb.playerName) {
          openRulerLoginModal("chat");
          return;
        }

        if (typeof sendRealmChatMessage === "function") {
          const res = await sendRealmChatMessage(text);
          if (!res.ok) {
            appendRealmChatLine("System", res.error || "Message failed.", true);
          } else {
            await pollRealmChat();
          }
        }
      }
    });
  }
}

function appendRealmChatLine(sender, text, isSystem = false) {
  const list = document.getElementById("realm-chat-messages");
  if (!list) return;
  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { playerName: "" };
  const isMe = !isSystem && lb.playerName && sender.toLowerCase() === lb.playerName.toLowerCase();

  const row = document.createElement("div");
  row.className = isSystem ? "chat-line chat-sys" : "chat-line";
  if (isSystem) {
    row.textContent = text;
  } else {
    const nameSpan = document.createElement("span");
    nameSpan.className = isMe ? "chat-sender chat-me" : "chat-sender";
    nameSpan.textContent = `${sender}: `;
    row.appendChild(nameSpan);
    row.appendChild(document.createTextNode(text));
  }
  list.appendChild(row);
  while (list.children.length > 30) {
    list.removeChild(list.firstChild);
  }
  list.scrollTop = list.scrollHeight;

  const box = document.getElementById("realm-chat-box");
  if (box) box.classList.remove("chat-faded");
  realmChatFadeTimer = 8;
}

async function pollRealmChat() {
  if (typeof fetchRecentRealmChat !== "function") return;
  const rows = await fetchRecentRealmChat(window.lastChatMessageId || 0);
  if (!rows || rows.length === 0) return;

  rows.forEach((r) => {
    if (r.id && r.id > (window.lastChatMessageId || 0)) {
      window.lastChatMessageId = r.id;
    }
    appendRealmChatLine(r.sender_name || "Ruler", r.message || "", false);
  });
}

function openRealmChat() {
  const playScreen = document.getElementById("screen-play");
  if (!playScreen || !playScreen.classList.contains("active")) return;

  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { nameClaimed: false };
  if (!lb.nameClaimed || !lb.playerName) {
    openRulerLoginModal("chat");
    return;
  }

  realmChatOpen = true;
  const box = document.getElementById("realm-chat-box");
  const wrap = document.getElementById("realm-chat-input-wrap");
  const hint = document.getElementById("realm-chat-hint");
  const input = document.getElementById("realm-chat-input");

  if (box) box.classList.remove("hidden", "chat-faded");
  if (hint) hint.classList.add("hidden");
  if (wrap) wrap.classList.remove("hidden");
  if (input) {
    input.value = "";
    input.focus();
  }
}

function closeRealmChat() {
  realmChatOpen = false;
  const wrap = document.getElementById("realm-chat-input-wrap");
  const hint = document.getElementById("realm-chat-hint");
  const input = document.getElementById("realm-chat-input");
  if (input) input.blur();
  if (wrap) wrap.classList.add("hidden");
  if (hint) hint.classList.remove("hidden");
  realmChatFadeTimer = 6;
}

function setRealmChatVisible(visible) {
  const box = document.getElementById("realm-chat-box");
  if (!box) return;
  box.classList.toggle("hidden", !visible);
  if (!visible) closeRealmChat();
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
      rulerEl.innerHTML = `Ruler: <strong>${lb.playerName}</strong> <button id="btn-menu-switch-acct" style="margin-left:8px;background:#261d2e;border:1px solid #6e5638;color:#ffd54f;padding:2px 8px;border-radius:4px;font-size:0.75rem;cursor:pointer;">Switch / Log Out</button>`;
    } else {
      rulerEl.innerHTML = `Ruler: Unclaimed <button id="btn-menu-login-acct" style="margin-left:8px;background:#3d2c14;border:1px solid #d4af37;color:#ffe082;padding:2px 9px;border-radius:4px;font-size:0.75rem;cursor:pointer;">🔑 Login / Register</button>`;
    }

    const loginBtn = document.getElementById("btn-menu-login-acct");
    if (loginBtn) loginBtn.addEventListener("click", () => openRulerLoginModal(null));

    const switchBtn = document.getElementById("btn-menu-switch-acct");
    if (switchBtn) {
      switchBtn.addEventListener("click", () => {
        if (typeof logoutRulerAccount === "function") logoutRulerAccount();
        refreshMainMenuButtons();
        openRulerLoginModal(null);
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

  showScreen("screen-play");
  setRealmChatVisible(true);
  if (typeof resizeCanvas === "function") resizeCanvas();
  if (typeof buildLeftSidebarDOM === "function") buildLeftSidebarDOM();
  if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
  if (typeof updateTopHUD === "function") updateTopHUD();
  if (typeof persistSaveGame === "function") persistSaveGame();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();
  if (typeof pollRealmChat === "function") pollRealmChat();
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

  showScreen("screen-play");
  setRealmChatVisible(true);
  if (typeof resizeCanvas === "function") resizeCanvas();
  if (typeof buildLeftSidebarDOM === "function") buildLeftSidebarDOM();
  if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
  if (typeof updateTopHUD === "function") updateTopHUD();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();
  if (typeof pollRealmChat === "function") pollRealmChat();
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
    signedEl.innerHTML = lb.playerName
      ? `Signed in as: <strong>${lb.playerName}</strong> <button id="btn-lb-logout" style="margin-left:8px;background:#261d2e;border:1px solid #6e5638;color:#ffd54f;padding:2px 8px;border-radius:4px;font-size:0.75rem;cursor:pointer;">Log Out</button>`
      : `Not signed in <button id="btn-lb-login" style="margin-left:8px;background:#3d2c14;border:1px solid #d4af37;color:#ffe082;padding:2px 8px;border-radius:4px;font-size:0.75rem;cursor:pointer;">Login / Register</button>`;

    const lo = document.getElementById("btn-lb-logout");
    if (lo) {
      lo.addEventListener("click", () => {
        if (typeof logoutRulerAccount === "function") logoutRulerAccount();
        refreshMainMenuButtons();
        openRulerLoginModal("leaderboard");
      });
    }
    const li = document.getElementById("btn-lb-login");
    if (li) li.addEventListener("click", () => openRulerLoginModal("leaderboard"));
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
            <span>#${idx + 1} <strong>${r.name || "Unknown"}${isMe ? " (You)" : ""}</strong></span>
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
    openRulerLoginModal("leaderboard");
    return;
  }
  showScreen("screen-leaderboard");
  renderLeaderboardScreen("days");
}

function bindAllUIEvents() {
  injectRealmChatUI();
  ensureLoginModalUI();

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
    const activeTag = document.activeElement ? document.activeElement.tagName : "";
    const isTyping = activeTag === "INPUT" || activeTag === "TEXTAREA";

    if (e.key === "/" && !isTyping) {
      const playScreen = document.getElementById("screen-play");
      if (playScreen && playScreen.classList.contains("active")) {
        e.preventDefault();
        openRealmChat();
        return;
      }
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
        setRealmChatVisible(false);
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
