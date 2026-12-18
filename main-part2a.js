// ==========================================
// KINGDOM OF THE DAMNED - MAIN PART 2A (HUD, CONSTRUCTION, HAPPINESS & RAIDS)
// ==========================================

function addLog(msg, type = "info") {
  if (!game) return;
  game.lastLog = msg;
  const logList = document.getElementById("kingdom-log-list") || document.getElementById("log-list");
  if (logList) {
    const entry = document.createElement("div");
    entry.className = "log-entry log-" + type;
    entry.textContent = "[Day " + game.day + "] " + msg;
    logList.prepend(entry);
    while (logList.children.length > 35) {
      logList.removeChild(logList.lastChild);
    }
  }
}

function getMaxPop() {
  return game ? 2 + (game.homes || 2) * 4 : 10;
}

function getIdleWorkers() {
  if (!game) return 0;
  const assigned = Object.values(game.workers || {}).reduce(function (a, b) { return a + b; }, 0);
  return Math.max(0, (game.civilians || 0) - assigned);
}

function getSoldierStats() {
  const armor = typeof getArmorTierInfo === "function"
    ? getArmorTierInfo(game ? game.armorIndex : 0)
    : ((typeof ARMOR_TIERS !== "undefined" && ARMOR_TIERS[game ? game.armorIndex : 0]) || { hp: 40, dmg: 8 });
  const smithLv = game && game.levels ? (game.levels.smith || 1) : 1;
  const smithWorkers = game && game.workers ? (game.workers.smith || 0) : 0;
  const mult = 1 + (smithLv - 1) * 0.15 + smithWorkers * 0.05;
  const baseDps = armor.dps || armor.dmg || 8;
  return {
    hp: armor.hp,
    dmg: Number((baseDps * mult).toFixed(1))
  };
}

function formatTimeLeft(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + r.toString().padStart(2, "0");
}

function formatCostStr(cost) {
  if (!cost) return "MAX";
  const icons = {
    wood: "🪵", stone: "🪨", coal: "⚫", iron: "⚙️",
    copper: "🟠", diamond: "💎", uranium: "☢️", plutonium: "⚛️",
    rawMeat: "🥩", meals: "🍲"
  };
  return Object.entries(cost)
    .filter(function (pair) { return pair[1] > 0; })
    .map(function (pair) { return (icons[pair[0]] || pair[0]) + " " + Math.floor(pair[1]); })
    .join("  ");
}

function refreshAffordabilityStates() {
  if (!game) return;
  document.querySelectorAll("#construction-list .build-card").forEach(function (card) {
    const btn = card.querySelector("button.btn-build");
    if (btn && btn._checkAffordable) {
      const can = btn._checkAffordable();
      btn.disabled = !can;
      btn.classList.toggle("disabled", !can);
    }
    const titleEl = card.querySelector(".build-title");
    if (titleEl && titleEl.dataset.reactorTitle === "1") {
      if (game.reactorBuilt) {
        const fuelStr = game.reactorFuelTimer > 0
          ? "Active: " + formatTimeLeft(game.reactorFuelTimer)
          : "Unfueled";
        titleEl.textContent = "☢️ Nuclear Reactor (" + fuelStr + ")";
      } else {
        titleEl.textContent = "☢️ Build Nuclear Reactor";
      }
    }
  });

  document.querySelectorAll("#workstations-list .station-card").forEach(function (card) {
    const upgBtn = card.querySelector("button.btn-upg");
    if (upgBtn && upgBtn._checkAffordable) {
      const can = upgBtn._checkAffordable();
      upgBtn.disabled = !can;
      upgBtn.classList.toggle("disabled", !can);
    }
    const rateEl = card.querySelector(".station-rate");
    if (rateEl && rateEl.dataset.key && typeof getBuildingRateSummary === "function") {
      rateEl.textContent = getBuildingRateSummary(rateEl.dataset.key);
    }
  });
}

function ensureMightHudPill() {
  let mightEl = document.getElementById("hud-might");
  if (mightEl) return mightEl;
  const happyEl = document.getElementById("hud-happiness");
  if (!happyEl || !happyEl.parentElement) return null;

  mightEl = document.createElement("span");
  mightEl.id = "hud-might";
  mightEl.className = "might-pill";
  mightEl.textContent = "⚔️ 0 / 0 Peak";
  happyEl.insertAdjacentElement("afterend", mightEl);
  return mightEl;
}

function updateTopHUD() {
  if (!game || !game.resources) return;
  const setTxt = function (id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  const r = game.resources;
  setTxt("res-wood", Math.floor(r.wood || 0));
  setTxt("res-stone", Math.floor(r.stone || 0));
  setTxt("res-coal", Math.floor(r.coal || 0));
  setTxt("res-iron", Math.floor(r.iron || 0));
  setTxt("res-copper", Math.floor(r.copper || 0));
  setTxt("res-diamond", Math.floor(r.diamond || 0));
  setTxt("res-uranium", Math.floor(r.uranium || 0));
  setTxt("res-plutonium", Math.floor(r.plutonium || 0));
  setTxt("res-meat", Math.floor(r.rawMeat || 0));
  setTxt("res-food", Math.floor(r.meals || 0));

  const totalPop = getTotalPop();
  const maxPop = getMaxPop();
  const popEl = document.getElementById("hud-pop");
  if (popEl) popEl.textContent = totalPop + "/" + maxPop + " (" + (game.babies || 0) + "👶)";

  const idleBanner = document.getElementById("idle-workers-count");
  if (idleBanner) idleBanner.textContent = getIdleWorkers();

  const wallTier = typeof getWallTierInfo === "function"
    ? getWallTierInfo(game.wallIndex)
    : ((typeof WALL_TIERS !== "undefined" && WALL_TIERS[game.wallIndex]) || { tier: "Wood", maxHp: 100 });
  setTxt("hud-wall-tier", wallTier.tier);
  setTxt("hud-wall-hp", Math.ceil(game.wallHp) + "/" + wallTier.maxHp);
  const wallFill = document.getElementById("hud-wall-fill");
  if (wallFill) {
    const pct = Math.max(0, Math.min(100, (game.wallHp / Math.max(1, wallTier.maxHp)) * 100));
    wallFill.style.width = pct + "%";
  }

  const happy = typeof calculateHappiness === "function" ? calculateHappiness() : (game.happiness || 80);
  game.happiness = happy;
  const happyEl = document.getElementById("hud-happiness");
  if (happyEl) {
    const face = happy >= 75 ? "😊" : happy >= 45 ? "😐" : "😠";
    happyEl.textContent = face + " " + happy + "%";
    happyEl.className = "happiness-pill " + (happy >= 75 ? "happy-high" : happy >= 45 ? "happy-mid" : "happy-low");
  }

  const mightEl = ensureMightHudPill();
  if (mightEl) {
    const might = typeof calculateKingdomMight === "function" ? calculateKingdomMight() : 0;
    const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { bestMight: 0 };
    const peakMight = Math.max(game.peakMight || 0, lb.bestMight || 0, might);
    game.peakMight = peakMight;

    const rallyActive = typeof isRebuildRallyActive === "function" && isRebuildRallyActive();
    let label = "⚔️ " + might.toLocaleString() + " / " + peakMight.toLocaleString() + " Peak";
    if (game.isNight && (game.currentHordeMight || 0) > 0 && Array.isArray(game.enemies) && game.enemies.length > 0) {
      const rem = might - game.currentHordeMight;
      const sign = rem >= 0 ? "+" : "";
      label += " (Edge: " + sign + rem.toLocaleString() + ")";
    } else if (rallyActive) {
      label += " 🔥 RALLY";
    }
    mightEl.textContent = label;
  }

  const phaseIcon = document.getElementById("hud-phase-icon");
  const phaseText = document.getElementById("hud-phase-text");
  const dayNum = document.getElementById("hud-day");
  const timerEl = document.getElementById("hud-timer");
  const bossWarn = document.getElementById("hud-boss-warning");
  const skipNightBtn = document.getElementById("btn-skip-night");

  if (dayNum) dayNum.textContent = "Day " + game.day;
  if (game.isNight) {
    if (phaseIcon) phaseIcon.textContent = "🌙";
    if (phaseText) phaseText.textContent = "NIGHT HORDE";
    const leftCount = Array.isArray(game.enemies) ? game.enemies.length : 0;
    if (timerEl) timerEl.textContent = leftCount > 0 ? leftCount + " Left" : formatTimeLeft(game.phaseTimer);
    if (skipNightBtn) {
      skipNightBtn.classList.toggle("hidden", leftCount > 0);
    }
  } else {
    if (phaseIcon) phaseIcon.textContent = "☀️";
    if (phaseText) phaseText.textContent = "DAYLIGHT";
    if (timerEl) timerEl.textContent = formatTimeLeft(game.phaseTimer);
    if (skipNightBtn) skipNightBtn.classList.add("hidden");
  }

  if (bossWarn) {
    const isBossDay = game.day >= 5 && game.day % 5 === 0;
    bossWarn.style.display = isBossDay ? "inline" : "none";
    bossWarn.classList.toggle("hidden", !isBossDay);
  }

  refreshAffordabilityStates();
}
window.updateHUD = updateTopHUD;
window.updateNumbersOnly = updateTopHUD;

function syncAfterPlayerAction() {
  if (typeof calculateKingdomMight === "function") {
    calculateKingdomMight();
  }
  if (typeof recordRunToLeaderboard === "function") {
    recordRunToLeaderboard(false);
  }
  if (typeof syncLeaderboardToCloud === "function") {
    syncLeaderboardToCloud();
  }
  if (typeof syncOnlineKingdomPresence === "function") {
    syncOnlineKingdomPresence();
  }
  if (typeof persistSaveGame === "function") {
    persistSaveGame();
  }
}

function buildRightSidebarDOM() {
  const container = document.getElementById("workstations-list");
  if (!container || !game) return;

  const stations = [
    { key: "lumberjack", icon: "🪓", name: "Lumberjack Hut" },
    { key: "mine", icon: "⛏️", name: "Deep Quarry Mine" },
    { key: "butcher", icon: "🥩", name: "Butcher Block" },
    { key: "kitchen", icon: "🍲", name: "Royal Kitchen" },
    { key: "camp", icon: "⚔️", name: "Training Camp" },
    { key: "smith", icon: "🔨", name: "Blacksmith Forge" }
  ];

  const idleBanner = document.getElementById("idle-workers-count");
  if (idleBanner) idleBanner.textContent = getIdleWorkers();

  container.innerHTML = "";
  stations.forEach(function (st) {
    const locked = (st.key === "camp" && !game.campBuilt) || (st.key === "smith" && !game.smithBuilt);
    const lvl = game.levels[st.key] || 1;
    const assigned = game.workers[st.key] || 0;
    const def = typeof BUILDING_DEFS !== "undefined" ? BUILDING_DEFS[st.key] : null;
    const upgCost = def ? def.upgradeCost(lvl) : { wood: 50 * lvl };
    const affordable = Boolean(upgCost && canAfford(upgCost) && !locked);
    const rateTxt = typeof getBuildingRateSummary === "function" ? getBuildingRateSummary(st.key) : "";
    const upgLabel = upgCost ? "⬆ Upgrade (" + formatCostStr(upgCost) + ")" : "MAX";

    const card = document.createElement("div");
    card.className = "station-card";
    card.innerHTML =
      '<div class="station-header">' +
      "<span>" + st.icon + " <strong>" + st.name + "</strong></span>" +
      '<span class="station-lvl">' + (locked ? "Locked" : "Lv." + lvl) + "</span>" +
      "</div>" +
      '<div class="station-rate" data-key="' + st.key + '">' + rateTxt + "</div>" +
      '<div class="station-controls">' +
      '<div class="worker-stepper">' +
      '<button class="btn-step" data-act="sub" data-key="' + st.key + '"' + (locked ? " disabled" : "") + ">−</button>" +
      '<span class="worker-val">' + assigned + "</span>" +
      '<button class="btn-step" data-act="add" data-key="' + st.key + '"' + (locked ? " disabled" : "") + ">+</button>" +
      "</div>" +
      '<button class="btn-upg ' + (affordable ? "" : "disabled") + '" data-act="upg" data-key="' + st.key + '"' + (affordable ? "" : " disabled") + ">" +
      upgLabel +
      "</button>" +
      "</div>";

    const upgBtn = card.querySelector("button.btn-upg");
    if (upgBtn) {
      upgBtn._checkAffordable = function () { return Boolean(upgCost && canAfford(upgCost) && !locked); };
    }
    container.appendChild(card);
  });

  container.querySelectorAll("button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const act = btn.dataset.act;
      const key = btn.dataset.key;
      if (act === "add") {
        if (getIdleWorkers() > 0) {
          game.workers[key] = (game.workers[key] || 0) + 1;
          buildRightSidebarDOM();
          buildLeftSidebarDOM();
          updateTopHUD();
          syncAfterPlayerAction();
        }
      } else if (act === "sub") {
        if ((game.workers[key] || 0) > 0) {
          game.workers[key] -= 1;
          buildRightSidebarDOM();
          buildLeftSidebarDOM();
          updateTopHUD();
          syncAfterPlayerAction();
        }
      } else if (act === "upg") {
        const lvl = game.levels[key] || 1;
        const def = typeof BUILDING_DEFS !== "undefined" ? BUILDING_DEFS[key] : null;
        const cost = def ? def.upgradeCost(lvl) : null;
        if (cost && canAfford(cost)) {
          spendCost(cost);
          game.levels[key] = lvl + 1;
          if (typeof playHammerClankSfx === "function") playHammerClankSfx();
          addLog("Upgraded " + key.toUpperCase() + " to Level " + game.levels[key] + "!", "good");
          buildRightSidebarDOM();
          buildLeftSidebarDOM();
          updateTopHUD();
          syncAfterPlayerAction();
        }
      }
    });
  });
}

function buildLeftSidebarDOM() {
  const container = document.getElementById("construction-list");
  if (!container || !game) return;

  const homeCost = getHomeCost();
  const wallTier = typeof getWallTierInfo === "function" ? getWallTierInfo(game.wallIndex) : (WALL_TIERS[game.wallIndex] || WALL_TIERS[0]);
  const nextWall = typeof getWallTierInfo === "function" ? getWallTierInfo(game.wallIndex + 1) : WALL_TIERS[game.wallIndex + 1];
  const repairNeeded = Math.max(0, wallTier.maxHp - Math.ceil(game.wallHp));
  const repairCost = getWallRepairCost();
  const towerCost = getTowerCost();
  const shrineCost = getShrineCost();

  const curScope = game.telescopeLevel > 0 ? getTelescopeTierInfo(game.telescopeLevel) : { name: "Unbuilt Telescope" };
  const nextScope = getTelescopeTierInfo(game.telescopeLevel + 1);
  const scopeCost = nextScope.cost;

  const nextArmor = typeof getArmorTierInfo === "function" ? getArmorTierInfo(game.armorIndex + 1) : ARMOR_TIERS[game.armorIndex + 1];

  const reactorFuelStr = game.reactorFuelTimer > 0
    ? "Active: " + formatTimeLeft(game.reactorFuelTimer)
    : "Unfueled";

  const items = [
    {
      title: "🏠 Build Timber Home (" + game.homes + ")",
      desc: "+4 Max Population capacity & boosts Kingdom Happiness.",
      cost: homeCost,
      btnText: "Build Home",
      onClick: function () {
        if (!canAfford(homeCost)) return;
        spendCost(homeCost);
        game.homes += 1;
        addLog("Built a new Home! Max population is now " + getMaxPop() + ".", "good");
      }
    },
    {
      title: "🧱 Repair Perimeter Wall",
      desc: repairNeeded > 0 ? "Restore " + repairNeeded + " missing Wall HP." : "Wall is at full integrity.",
      cost: repairCost,
      disabled: repairNeeded <= 0,
      btnText: repairNeeded > 0 ? "Repair Wall" : "Full HP",
      onClick: function () {
        if (repairNeeded <= 0 || !repairCost || !canAfford(repairCost)) return;
        spendCost(repairCost);
        game.wallHp = wallTier.maxHp;
        addLog("Perimeter wall repaired to 100%!", "good");
      }
    },
    {
      title: "🏰 Upgrade to " + nextWall.tier + " Wall (∞)",
      desc: "Increases Wall HP to " + nextWall.maxHp + " & expands inner courtyard space!",
      cost: nextWall.cost,
      disabled: false,
      btnText: "Expand & Upgrade",
      onClick: function () {
        if (!nextWall || !canAfford(nextWall.cost)) return;
        spendCost(nextWall.cost);
        game.wallIndex += 1;
        game.wallHp = nextWall.maxHp;
        addLog("Wall upgraded to " + nextWall.tier + "! Inner courtyard expanded!", "good");
      }
    },
    {
      title: "🗼 Build Watchtower (" + game.towers + ")",
      desc: "Auto-fires bolts at zombies near your walls every night.",
      cost: towerCost,
      btnText: "Build Tower",
      onClick: function () {
        if (!canAfford(towerCost)) return;
        spendCost(towerCost);
        game.towers += 1;
        addLog("Constructed Watchtower #" + game.towers + "!", "good");
      }
    },
    {
      title: "🗿 Copper Shrine (" + game.shrines + ")",
      desc: "Increases Kingdom Happiness (+8% each) & workstation efficiency.",
      cost: shrineCost,
      btnText: "Build Shrine",
      onClick: function () {
        if (!canAfford(shrineCost)) return;
        spendCost(shrineCost);
        game.shrines += 1;
        addLog("Erected Copper Shrine #" + game.shrines + "!", "good");
      }
    },
    {
      title: "🔭 " + curScope.name + " (Lv." + game.telescopeLevel + " → ∞)",
      desc: "Click the Telescope in your kingdom to toggle wide zoom & scan Abandoned Camps!",
      cost: scopeCost,
      btnText: game.telescopeLevel === 0 ? "Build Telescope" : "Upgrade to Lv." + (game.telescopeLevel + 1),
      onClick: function () {
        if (!canAfford(scopeCost)) return;
        spendCost(scopeCost);
        game.telescopeLevel += 1;
        const upgraded = getTelescopeTierInfo(game.telescopeLevel);
        addLog("Telescope upgraded to " + upgraded.name + "! Wilderness view expanded!", "good");
      }
    },
    {
      title: game.campBuilt ? "⚔️ Training Camp (Built)" : "⚔️ Build Training Camp",
      desc: "Assign workers to the Training Camp workstation to automatically train Soldiers.",
      cost: game.campBuilt ? null : getCampBuildCost(),
      disabled: game.campBuilt,
      btnText: game.campBuilt ? "Built" : "Construct",
      onClick: function () {
        const c = getCampBuildCost();
        if (game.campBuilt || !canAfford(c)) return;
        spendCost(c);
        game.campBuilt = true;
        addLog("Training Camp constructed! Assign workers in the right panel to train Soldiers.", "good");
      }
    },
    {
      title: game.smithBuilt ? "🔨 Blacksmith Forge (Built)" : "🔨 Build Blacksmith",
      desc: "Unlocks infinite Armor upgrades and passive daylight wall repairs.",
      cost: game.smithBuilt ? null : getSmithBuildCost(),
      disabled: game.smithBuilt,
      btnText: game.smithBuilt ? "Built" : "Construct",
      onClick: function () {
        const c = getSmithBuildCost();
        if (game.smithBuilt || !canAfford(c)) return;
        spendCost(c);
        game.smithBuilt = true;
        addLog("Blacksmith Forge constructed!", "good");
      }
    },
    {
      title: "⚔️ Forge " + nextArmor.name + " (∞)",
      desc: "Upgrades all Soldiers to " + nextArmor.hp + " HP & " + (nextArmor.dps || nextArmor.dmg) + " base DPS.",
      cost: nextArmor.cost,
      disabled: !game.smithBuilt,
      btnText: !game.smithBuilt ? "Need Blacksmith" : "Forge Armor",
      onClick: function () {
        if (!game.smithBuilt || !nextArmor || !canAfford(nextArmor.cost)) return;
        spendCost(nextArmor.cost);
        game.armorIndex += 1;
        addLog("Forged " + nextArmor.name + " for your army!", "good");
      }
    },
    {
      title: game.hospitalBuilt ? "🏥 Field Hospital (Lv." + game.hospitalLevel + ")" : "🏥 Build Field Hospital",
      desc: "Unlocks villager births (+25% birth speed per level) & boosts Happiness.",
      cost: getHospitalCost(),
      btnText: game.hospitalBuilt ? "Upgrade Hospital" : "Construct",
      onClick: function () {
        const c = getHospitalCost();
        if (!canAfford(c)) return;
        spendCost(c);
        if (!game.hospitalBuilt) {
          game.hospitalBuilt = true;
          addLog("Field Hospital constructed! Villagers can now start families.", "good");
        } else {
          game.hospitalLevel += 1;
          addLog("Field Hospital upgraded to Lv." + game.hospitalLevel + "!", "good");
        }
      }
    },
    {
      title: game.reactorBuilt
        ? "☢️ Nuclear Reactor (" + reactorFuelStr + ")"
        : "☢️ Build Nuclear Reactor",
      isReactor: true,
      desc: "Powers kingdom efficiency by +35% & boosts Might when fueled with Uranium (1 ☢️ = +3m runtime).",
      cost: game.reactorBuilt ? { uranium: 1 } : getReactorBuildCost(),
      disabled: false,
      btnText: game.reactorBuilt ? "⛽ Add Uranium Fuel (+3m)" : "Construct",
      onClick: function () {
        if (!game.reactorBuilt) {
          const c = getReactorBuildCost();
          if (!canAfford(c)) return;
          spendCost(c);
          game.reactorBuilt = true;
          game.reactorFuelTimer = 180;
          addLog("Nuclear Reactor online! +35% kingdom efficiency & Might boost active!", "good");
        } else {
          if ((game.resources.uranium || 0) < 1) return;
          game.resources.uranium -= 1;
          game.reactorFuelTimer = (game.reactorFuelTimer || 0) + 180;
          addLog("Fueled Nuclear Reactor (+3m)! Active runtime: " + formatTimeLeft(game.reactorFuelTimer) + ".", "good");
        }
      }
    }
  ];

  container.innerHTML = "";
  items.forEach(function (item) {
    const checkAffordable = function () {
      if (item.disabled) return false;
      if (item.isLocked && item.isLocked()) return false;
      if (item.cost && !canAfford(item.cost)) return false;
      return true;
    };
    const isDisabled = !checkAffordable();

    const card = document.createElement("div");
    card.className = "build-card";
    card.innerHTML =
      '<div class="build-title"' + (item.isReactor ? ' data-reactor-title="1"' : '') + '>' + item.title + "</div>" +
      '<div class="build-desc">' + item.desc + "</div>" +
      (item.cost ? '<div class="build-cost">' + formatCostStr(item.cost) + "</div>" : "") +
      '<button class="btn-build ' + (isDisabled ? "disabled" : "") + '"' + (isDisabled ? " disabled" : "") + ">" +
      item.btnText +
      "</button>";

    const btn = card.querySelector("button");
    if (btn) {
      btn._checkAffordable = checkAffordable;
      btn.addEventListener("click", function () {
        if (!checkAffordable()) return;
        if (typeof playHammerClankSfx === "function") playHammerClankSfx();
        item.onClick();
        buildLeftSidebarDOM();
        buildRightSidebarDOM();
        updateTopHUD();
        syncAfterPlayerAction();
      });
    }
    container.appendChild(card);
  });
}

function startAnimatedCampRaid() {
  const camp = (game.abandonedCamps || []).find(function (c) { return c.id === selectedCampId; });
  const modal = document.getElementById("modal-camp");
  if (modal) modal.classList.add("hidden");

  if (!camp || camp.cleared || game.activeRaid || game.soldiers <= 0) return;

  const campMight = typeof getCampCurrentMightValue === "function"
    ? getCampCurrentMightValue(camp)
    : Math.round((camp.zombieHp || 100) * 3.5);

  game.activeRaid = {
    campId: camp.id,
    campName: camp.name,
    x: camp.x,
    y: camp.y,
    active: true,
    phase: "marching",
    soldiersSent: game.soldiers,
    combatTimer: 0,
    casualties: 0
  };

  addLog("⚔️ " + game.soldiers + " Soldiers are rushing " + camp.name + " (⚔️ " + campMight.toLocaleString() + " Camp Might)!", "warn");
}
window.executeCampRaid = startAnimatedCampRaid;

function tickActiveCampRaid(dt) {
  const raid = game.activeRaid;
  if (!raid) return;

  const camp = (game.abandonedCamps || []).find(function (c) { return c.id === raid.campId; });
  if (!camp || camp.cleared) {
    game.activeRaid = null;
    return;
  }

  if (game.soldiers <= 0) {
    addLog("Your raid party at " + camp.name + " was wiped out!", "bad");
    game.activeRaid = null;
    return;
  }

  if (raid.phase === "marching") {
    if (!Array.isArray(visualSoldiers) || visualSoldiers.length === 0) {
      raid.phase = "fighting";
      return;
    }
    const arrivedCount = visualSoldiers.filter(function (a) { return Math.hypot(a.x - camp.x, a.y - camp.y) < 48; }).length;
    if (arrivedCount >= Math.max(1, Math.floor(visualSoldiers.length * 0.5))) {
      raid.phase = "fighting";
      addLog("⚔️ Soldiers engaged the undead at " + camp.name + "!", "warn");
    }
    return;
  }

  if (raid.phase === "fighting") {
    raid.combatTimer += dt;
    if (raid.combatTimer >= 0.35) {
      raid.combatTimer = 0;
      const stats = getSoldierStats();
      const totalDps = game.soldiers * stats.dmg * 1.15;
      camp.zombieHp = Math.max(0, (camp.zombieHp || 100) - totalDps);
      if (typeof spawnFloatingText === "function") {
        spawnFloatingText(camp.x, camp.y - 24, "-" + Math.round(totalDps), "#fbbf24");
      }
      const mitigation = Math.max(0.25, 1 - (game.armorIndex || 0) * 0.14);
      if (Math.random() < 0.16 * mitigation && camp.zombieHp > 0) {
        game.soldiers = Math.max(0, game.soldiers - 1);
        raid.casualties += 1;
        if (typeof spawnFloatingText === "function") {
          spawnFloatingText(camp.x + 12, camp.y - 10, "-1 Soldier", "#f87171");
        }
      }
      if (camp.zombieHp <= 0) {
        camp.cleared = true;
        game.enemiesDefeated = (game.enemiesDefeated || 0) + (camp.enemies || 4);
        const lootLines = [];
        for (const [res, amt] of Object.entries(camp.loot || {})) {
          if (amt > 0) {
            game.resources[res] = (game.resources[res] || 0) + amt;
            lootLines.push(formatCostStr({ [res]: amt }));
          }
        }
        if (camp.survivors > 0) {
          const space = Math.max(0, getMaxPop() - getTotalPop());
          const rescued = Math.min(space, camp.survivors);
          if (rescued > 0) {
            game.civilians += rescued;
            lootLines.push("🧑 +" + rescued + " Rescued Survivor(s)");
          }
        }
        showRaidReportPopup(camp.name, lootLines, raid.casualties);
        addLog("🏆 Cleared " + camp.name + "! Scavenged " + lootLines.join(", ") + ".", "good");
        game.activeRaid = null;
        updateTopHUD();
        buildRightSidebarDOM();
        buildLeftSidebarDOM();
        syncAfterPlayerAction();
      }
    }
  }
}

function showRaidReportPopup(campName, lootLines, casualties) {
  const modal = document.getElementById("modal-raid-report") || document.getElementById("modal-camp");
  const msg = document.getElementById("raid-report-msg");
  const list = document.getElementById("raid-report-loot");
  if (!modal || !msg || !list) return;
  msg.textContent = "Your soldiers scavenged " + campName + " and got the following loot:";
  list.innerHTML = lootLines.length > 0
    ? lootLines.map(function (line) { return '<div>✨ ' + line + "</div>"; }).join("")
    : '<div>No usable supplies remained in the ruins.</div>';
  if (casualties > 0) {
    list.innerHTML += '<div>💀 Casualties: ' + casualties + " Soldier(s) fell in battle.</div>";
  }
  modal.classList.remove("hidden");
}

function openNeighborInspectModal(neighbor) {
  if (!neighbor) return;
  const info = typeof getWallTierInfo === "function"
    ? getWallTierInfo(neighbor.wall_index)
    : (WALL_TIERS[neighbor.wall_index] || WALL_TIERS[0]);
  const wallTier = info ? info.tier : "Wood";
  const statusStr = neighbor.is_night ? "🌙 Night" : "☀️ Day";
  const mightVal = Number(neighbor.might) || 0;
  addLog(
    '🏰 Allied Kingdom "' + neighbor.name + '" — ⚔️ Might: ' + mightVal.toLocaleString() + " | Day " + neighbor.day + " | " + wallTier + " Wall | Pop: " + neighbor.pop + " | Soldiers: " + neighbor.soldiers + " | Towers: " + neighbor.towers + " (" + statusStr + ")",
    "good"
  );
}
window.openNeighborKingdomPopup = openNeighborInspectModal;
