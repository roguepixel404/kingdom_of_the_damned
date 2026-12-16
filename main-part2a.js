// main-part2a.js - HUD Updates, Construction Handlers, Animated Camp Raids & Loot Report Popup

function setTxt(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function updateNumbersOnly() {
  if (!game) return;
  const currentPop = getTotalPop();
  if (currentPop > (game.peakPop || 0)) game.peakPop = currentPop;

  const maxPop = game.homes * 4;
  const idle = getIdleCount();
  const wallDef = WALL_TIERS[game.wallIndex];
  const armorDef = ARMOR_TIERS[game.armorIndex];
  const happy = calculateHappiness();
  game.happiness = happy;
  const effMult = getEfficiencyMult();
  const reactorActive = (game.reactorFuelTimer || 0) > 0;
  const teleLvl = game.telescopeLevel || 0;

  setTxt("hud-day", `DAY ${game.day}`);
  const phaseEl = document.getElementById("hud-phase");
  if (phaseEl) {
    phaseEl.textContent = game.isNight ? "🌙 NIGHT" : "☀ DAY";
    phaseEl.className = `phase-pill ${game.isNight ? "night" : "day"}`;
  }
  setTxt("hud-timer", formatTime(game.phaseTimer));
  setTxt("hud-speed-badge", `${gameSpeed}x`);

  const happyPill = document.getElementById("hud-happiness-pill");
  setTxt("hud-happiness", `${happy}%`);
  if (happyPill) {
    happyPill.className = `happiness-pill ${happy >= 75 ? "happy-high" : happy >= 45 ? "happy-mid" : "happy-low"}`;
    happyPill.dataset.tip = `<strong>Kingdom Happiness: ${happy}%</strong>Workers operate at <b>${Math.round(effMult * 100)}% total efficiency</b>.<br/>• Open housing, cooked meals, intact walls, Hospital, Copper Shrines & Banners raise Happiness.`;
  }

  const merchBtn = document.getElementById("btn-open-merchant");
  if (merchBtn) merchBtn.classList.toggle("hidden", !(!game.isNight && game.merchantHere));

  const skipNightBtn = document.getElementById("btn-skip-night");
  if (skipNightBtn) {
    const canSkipNight = game.isNight && game.nightZombieHp <= 0 && (!game.isBossNight || game.bossHp <= 0);
    skipNightBtn.classList.toggle("hidden", !canSkipNight);
  }

  setTxt("res-pop", `${currentPop}/${maxPop}`);
  setTxt("res-babies", game.babies);
  setTxt("res-soldiers", game.soldiers);
  ["wood", "stone", "coal", "iron", "copper", "diamond", "uranium", "plutonium", "meals"].forEach((k) => {
    setTxt(`res-${k}`, Math.floor(game.resources[k] || 0));
  });
  setTxt("res-raw", Math.floor(game.resources.rawMeat || 0));

  setTxt("stat-idle", `${idle} / ${game.civilians}`);
  setTxt("stat-efficiency", `${Math.round(effMult * 100)}%`);
  setTxt("stat-homes", `${game.homes} (${maxPop} max)`);
  setTxt("stat-shrines", `${game.shrines || 0} / 4 (+${(game.shrines || 0) * 6}%)`);
  setTxt("stat-towers", `${game.towers} / 4`);
  setTxt("stat-telescope", teleLvl > 0 ? `Lv.${teleLvl} (${TELESCOPE_TIERS[teleLvl - 1].name})` : "Not Built");
  setTxt("stat-hospital", game.hospitalBuilt ? `Lv.${game.hospitalLevel} (${Math.floor(game.reproProgress)}%)` : "Not Built");
  setTxt("stat-reactor", !game.reactorBuilt ? "Not Built" : reactorActive ? `ACTIVE (${Math.ceil(game.reactorFuelTimer)}s)` : "Unfueled");
  setTxt("stat-camp", game.campBuilt ? `Built (Lv.${game.levels.camp})` : "Not Built");
  setTxt("stat-smith", game.smithBuilt ? `Built (Lv.${game.levels.smith})` : "Not Built");
  setTxt("stat-armor", armorDef.name);
  setTxt("stat-wall-type", `${wallDef.tier} Wall`);
  setTxt("stat-wall-hp", Math.max(0, Math.ceil(game.wallHp)));
  setTxt("stat-wall-max", wallDef.maxHp);

  const wallBar = document.getElementById("wall-hp-bar");
  if (wallBar) wallBar.style.width = `${Math.max(0, Math.min(100, (game.wallHp / wallDef.maxHp) * 100))}%`;

  const alertEl = document.getElementById("night-alert");
  if (alertEl) {
    alertEl.classList.toggle("hidden", !game.isNight);
    if (game.isNight) {
      alertEl.textContent = game.isBossNight && game.bossHp > 0
        ? `👹 BOSS OVERLORD WAVE (${Math.ceil(game.bossHp)} HP)!`
        : "⚠️ NIGHT HORDE ATTACKING!";
    }
  }
  setTxt("event-log", game.lastLog);

  const btnHome = document.getElementById("btn-build-home");
  if (btnHome) {
    const hCost = getHomeCost();
    btnHome.disabled = !canAfford(hCost);
    btnHome.textContent = `+ Build Home (${formatCost(hCost)})`;
    btnHome.dataset.tip = `<strong>Build Survivor Home (#${game.homes + 1})</strong>Houses 4 people & shelters civilians at night.<div class="tip-cost ${canAfford(hCost) ? "" : "missing"}">Cost: ${formatCost(hCost)}</div>`;
  }

  const btnShrine = document.getElementById("btn-build-shrine");
  if (btnShrine && typeof getShrineCost === "function") {
    const shCost = getShrineCost();
    btnShrine.disabled = (game.shrines || 0) >= 4 || !canAfford(shCost);
    btnShrine.textContent = (game.shrines || 0) >= 4 ? "Copper Shrines Maxed (4)" : `+ Copper Shrine (${formatCost(shCost)})`;
    btnShrine.dataset.tip = `<strong>Build Copper Shrine</strong>Uses Copper & Stone to boost Kingdom Happiness & Work Efficiency by +6%.<div class="tip-cost ${!btnShrine.disabled ? "" : "missing"}">${(game.shrines || 0) >= 4 ? "MAX (4/4)" : "Cost: " + formatCost(shCost)}</div>`;
  }

  const btnTower = document.getElementById("btn-build-tower");
  if (btnTower) {
    const tCost = getTowerCost();
    btnTower.disabled = game.towers >= 4 || !canAfford(tCost);
    btnTower.textContent = game.towers >= 4 ? "Watchtowers Maxed (4)" : `+ Watchtower (${formatCost(tCost)})`;
    btnTower.dataset.tip = `<strong>Build Corner Watchtower</strong>Fires golden arrows at night zombies automatically.<div class="tip-cost ${!btnTower.disabled ? "" : "missing"}">${game.towers >= 4 ? "MAX" : "Cost: " + formatCost(tCost)}</div>`;
  }

  const btnTele = document.getElementById("btn-build-telescope");
  if (btnTele && typeof getTelescopeCost === "function") {
    const teleCost = getTelescopeCost();
    const nextTele = TELESCOPE_TIERS[teleLvl];
    btnTele.disabled = !nextTele || !canAfford(teleCost);
    btnTele.textContent = !nextTele ? "Telescope Maxed (Lv.4)" : teleLvl === 0 ? `+ Build Telescope (${formatCost(teleCost)})` : `Upgrade Scope Lv.${teleLvl + 1} (${formatCost(teleCost)})`;
    btnTele.dataset.tip = nextTele
      ? `<strong>${nextTele.name} (Lv.${nextTele.level})</strong>${nextTele.desc}<div class="tip-cost ${!btnTele.disabled ? "" : "missing"}">Cost: ${formatCost(teleCost)}</div>`
      : `<strong>Arcane Star-Scope (MAX)</strong>Reveals the entire valley & Tier 4 Ruins.`;
  }

  const btnHosp = document.getElementById("btn-build-hospital");
  if (btnHosp) {
    const hospCost = getHospitalCost(), hospMaxed = game.hospitalBuilt && game.hospitalLevel >= 5;
    btnHosp.disabled = hospMaxed || !canAfford(hospCost);
    btnHosp.textContent = !game.hospitalBuilt ? `+ Build Hospital (${formatCost(hospCost)})` : hospMaxed ? "Hospital Max (Lv.5)" : `Upgrade Hospital Lv.${game.hospitalLevel + 1}`;
    btnHosp.dataset.tip = `<strong>Kingdom Hospital (Babies & Morale)</strong>Produces Babies when housing & meals are free (+5% Happiness).<div class="tip-cost ${!btnHosp.disabled ? "" : "missing"}">${hospMaxed ? "MAX LEVEL" : "Cost: " + formatCost(hospCost)}</div>`;
  }

  const btnReactor = document.getElementById("btn-build-reactor");
  if (btnReactor && typeof getReactorBuildCost === "function") {
    const rCost = getReactorBuildCost();
    btnReactor.disabled = game.reactorBuilt || !canAfford(rCost);
    btnReactor.textContent = game.reactorBuilt ? "✓ Nuclear Reactor Built" : `+ Build Reactor (${formatCost(rCost)})`;
    btnReactor.dataset.tip = `<strong>Build Nuclear Power Reactor</strong>Uses Copper, Diamond & Uranium. Once fueled, grants +30% Work Speed & +50% Watchtower DPS!<div class="tip-cost ${!btnReactor.disabled ? "" : "missing"}">${game.reactorBuilt ? "Already Built" : "Cost: " + formatCost(rCost)}</div>`;
  }

  const btnFuelU = document.getElementById("btn-fuel-uranium");
  if (btnFuelU) {
    btnFuelU.classList.toggle("hidden", !game.reactorBuilt);
    btnFuelU.disabled = !game.reactorBuilt || (game.resources.uranium || 0) < 1;
    btnFuelU.dataset.tip = `<strong>Fuel Reactor with 1 Uranium</strong>Adds +120s of Nuclear Overdrive (+30% Work Speed & +50% Tower DPS).`;
  }

  const btnFuelP = document.getElementById("btn-fuel-plutonium");
  if (btnFuelP) {
    btnFuelP.classList.toggle("hidden", !game.reactorBuilt);
    btnFuelP.disabled = !game.reactorBuilt || (game.resources.plutonium || 0) < 1;
    btnFuelP.dataset.tip = `<strong>Fuel Reactor with 1 Plutonium</strong>Adds +300s of Nuclear Overdrive (+30% Work Speed & +50% Tower DPS).`;
  }

  const btnCamp = document.getElementById("btn-build-camp");
  if (btnCamp) {
    const cCost = getCampBuildCost();
    btnCamp.disabled = game.campBuilt || !canAfford(cCost);
    btnCamp.textContent = game.campBuilt ? "✓ Training Camp Built" : `+ Build Training Camp (${formatCost(cCost)})`;
    btnCamp.dataset.tip = `<strong>Build Training Camp</strong>Trains Adults into Soldiers and unlocks Armor upgrades.<div class="tip-cost ${!btnCamp.disabled ? "" : "missing"}">${game.campBuilt ? "Already Built" : "Cost: " + formatCost(cCost)}</div>`;
  }

  const btnSmith = document.getElementById("btn-build-smith");
  if (btnSmith) {
    const sCost = getSmithBuildCost();
    btnSmith.disabled = game.smithBuilt || !canAfford(sCost);
    btnSmith.textContent = game.smithBuilt ? "✓ Blacksmith Built" : `+ Build Blacksmith (${formatCost(sCost)})`;
    btnSmith.dataset.tip = `<strong>Build Blacksmith</strong>Required with Training Camp to forge & upgrade Soldier Armor. Workers boost Soldier DPS & slowly repair the Wall.<div class="tip-cost ${!btnSmith.disabled ? "" : "missing"}">${game.smithBuilt ? "Already Built" : "Cost: " + formatCost(sCost)}</div>`;
  }

  const btnArmor = document.getElementById("btn-upgrade-armor");
  if (btnArmor) {
    const nextArmor = ARMOR_TIERS[game.armorIndex + 1];
    const hasPrereqs = game.campBuilt && game.smithBuilt;
    btnArmor.disabled = !(hasPrereqs && nextArmor && canAfford(nextArmor.cost));
    if (!hasPrereqs) {
      btnArmor.textContent = "Armor (Needs Camp + Blacksmith)";
      btnArmor.dataset.tip = `<strong>Soldier Armor Locked</strong>Build BOTH a <b>Training Camp</b> and a <b>Blacksmith</b> first.`;
    } else if (!nextArmor) {
      btnArmor.textContent = "Soldier Armor Maxed";
      btnArmor.dataset.tip = `<strong>${armorDef.name} (MAX)</strong>${armorDef.desc}`;
    } else {
      btnArmor.textContent = `Armor → ${nextArmor.name}`;
      btnArmor.dataset.tip = `<strong>Forge Soldier Armor: ${nextArmor.name}</strong>${nextArmor.desc}<div class="tip-cost ${canAfford(nextArmor.cost) ? "" : "missing"}">Cost: ${formatCost(nextArmor.cost)}</div>`;
    }
  }

  const btnRep = document.getElementById("btn-repair-wall");
  if (btnRep) {
    const repCost = getWallRepairCost();
    btnRep.disabled = !(repCost && canAfford(repCost));
    btnRep.textContent = !repCost ? "Wall Full HP" : `Repair Wall (${formatCost(repCost)})`;
    btnRep.dataset.tip = `<strong>Repair ${wallDef.tier} Wall</strong>Restores wall HP.<div class="tip-cost ${!btnRep.disabled ? "" : "missing"}">${!repCost ? "Full HP" : "Cost: " + formatCost(repCost)}</div>`;
  }

  const btnWall = document.getElementById("btn-upgrade-wall");
  if (btnWall) {
    const nextWall = WALL_TIERS[game.wallIndex + 1];
    btnWall.disabled = !(nextWall && canAfford(nextWall.cost));
    btnWall.textContent = !nextWall ? "Wall Max Tier" : `Wall → ${nextWall.tier}`;
    btnWall.dataset.tip = nextWall
      ? `<strong>Upgrade to ${nextWall.tier} Wall (${nextWall.maxHp} HP)</strong>Expands kingdom courtyard space & spreads buildings out.<div class="tip-cost ${!btnWall.disabled ? "" : "missing"}">Cost: ${formatCost(nextWall.cost)}</div>`
      : `<strong>${wallDef.tier} Wall (MAX)</strong>${wallDef.desc}`;
  }

  Object.keys(BUILDING_DEFS).forEach((key) => {
    const def = BUILDING_DEFS[key];
    const lvl = game.levels[key];
    const count = game.workers[key];
    const cost = def.upgradeCost(lvl);
    const aff = cost && canAfford(cost);
    const unlocked = key === "camp" ? game.campBuilt : key === "smith" ? game.smithBuilt : true;
    const card = document.getElementById(`b-card-${key}`);
    if (!card) return;
    card.classList.toggle("locked-building", !unlocked);
    const rateEl = document.getElementById(`b-rate-${key}`);
    if (rateEl) rateEl.textContent = getBuildingRateSummary(key);
    setTxt(`w-count-${key}`, count);
    const wMin = document.getElementById(`w-minus-${key}`);
    if (wMin) wMin.disabled = !unlocked || count <= 0;
    const wPlus = document.getElementById(`w-plus-${key}`);
    if (wPlus) wPlus.disabled = !unlocked || idle <= 0;

    const uBtn = document.getElementById(`b-upg-${key}`);
    if (uBtn) {
      uBtn.disabled = !unlocked || !aff;
      uBtn.textContent = !unlocked ? "Build First (Left Panel)" : !cost ? `Lv.${lvl} (MAX)` : `Upgrade Lv.${lvl + 1} (${formatCost(cost)})`;
    }

    const nextText = !unlocked ? "Build this structure on the left panel first." : !cost ? "Max level." : key === "mine" ? `Next: ${MINE_TIERS[lvl].name} — ${MINE_TIERS[lvl].desc}` : `Next Level (${lvl + 1}): Faster output.`;
    card.dataset.tip = `<strong>${def.name} (Lv.${lvl})</strong>${def.desc}<br/><em>${getBuildingRateSummary(key)}</em><br/>${nextText}<div class="tip-cost ${unlocked && aff ? "" : "missing"}">${!unlocked ? "Locked" : !cost ? "MAX" : "Cost: " + formatCost(cost)}</div>`;
  });
}

function buildRightSidebarDOM() {
  const listEl = document.getElementById("buildings-list");
  if (!listEl) return;
  listEl.innerHTML = "";
  Object.keys(BUILDING_DEFS).forEach((key) => {
    const def = BUILDING_DEFS[key];
    const lvl = game.levels[key];
    const sub = key === "mine" ? MINE_TIERS[lvl - 1].name : `Lv.${lvl}`;
    const row = document.createElement("div");
    row.className = "building-item";
    row.id = `b-card-${key}`;
    row.dataset.tip = "";
    row.innerHTML = `<div class="b-top-row"><div class="b-info"><h4>${def.name} · ${sub}</h4><p id="b-rate-${key}">${getBuildingRateSummary(key)}</p></div><div class="worker-controls"><button id="w-minus-${key}" class="btn-mini" data-action="remove" data-key="${key}">-</button><strong id="w-count-${key}">0</strong><button id="w-plus-${key}" class="btn-mini" data-action="add" data-key="${key}">+</button></div></div><button id="b-upg-${key}" class="btn-upgrade-sm" data-upgrade="${key}">Upgrade</button>`;
    listEl.appendChild(row);
  });
  updateNumbersOnly();
}

const bListEl = document.getElementById("buildings-list");
if (bListEl) {
  bListEl.addEventListener("click", (e) => {
    if (!game) return;
    const wBtn = e.target.closest("button[data-key]");
    if (wBtn) {
      const key = wBtn.dataset.key;
      if ((key === "camp" && !game.campBuilt) || (key === "smith" && !game.smithBuilt)) return;
      if (wBtn.dataset.action === "add" && getIdleCount() > 0) { game.workers[key]++; playClickSfx(); updateNumbersOnly(); }
      else if (wBtn.dataset.action === "remove" && game.workers[key] > 0) { game.workers[key]--; playClickSfx(); updateNumbersOnly(); }
      return;
    }
    const uBtn = e.target.closest("button[data-upgrade]");
    if (uBtn) {
      const key = uBtn.dataset.upgrade;
      if ((key === "camp" && !game.campBuilt) || (key === "smith" && !game.smithBuilt)) return;
      const cost = BUILDING_DEFS[key].upgradeCost(game.levels[key]);
      if (cost && canAfford(cost)) {
        spendCost(cost);
        game.levels[key]++;
        game.lastLog = `⬆️ Upgraded ${BUILDING_DEFS[key].name} to Lv.${game.levels[key]}!`;
        playHammerClankSfx();
        triggerScreenShake();
        persistSaveGame();
        buildRightSidebarDOM();
      }
    }
  });
}

function bindClick(id, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener("click", fn);
}

bindClick("btn-build-home", () => {
  const c = getHomeCost();
  if (game && canAfford(c)) { spendCost(c); game.homes++; game.lastLog = `🏠 Built Home #${game.homes}!`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-build-shrine", () => {
  if (typeof getShrineCost !== "function") return;
  const c = getShrineCost();
  if (game && (game.shrines || 0) < 4 && canAfford(c)) { spendCost(c); game.shrines = (game.shrines || 0) + 1; game.lastLog = `🛕 Built Copper Shrine #${game.shrines}! (+6% Happiness & Efficiency)`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-build-tower", () => {
  const c = getTowerCost();
  if (game && game.towers < 4 && canAfford(c)) { spendCost(c); game.towers++; game.lastLog = `🗼 Built Watchtower #${game.towers}!`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-build-telescope", () => {
  if (!game || typeof getTelescopeCost !== "function") return;
  const c = getTelescopeCost();
  const lvl = game.telescopeLevel || 0;
  if (lvl < TELESCOPE_TIERS.length && canAfford(c)) {
    spendCost(c);
    game.telescopeLevel = lvl + 1;
    game.abandonedCamps = generateAbandonedCamps(game.telescopeLevel, game.abandonedCamps || []);
    game.lastLog = `🔭 Built ${TELESCOPE_TIERS[game.telescopeLevel - 1].name}! Abandoned Camps spotted in the wilderness!`;
    playHammerClankSfx();
    triggerScreenShake();
    persistSaveGame();
    updateNumbersOnly();
  }
});

bindClick("btn-build-hospital", () => {
  const c = getHospitalCost();
  if (!game.hospitalBuilt && canAfford(c)) { spendCost(c); game.hospitalBuilt = true; game.lastLog = `🏥 Built Hospital! Babies will be born when housing & meals are free.`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
  else if (game.hospitalBuilt && game.hospitalLevel < 5 && canAfford(c)) { spendCost(c); game.hospitalLevel++; game.lastLog = `🏥 Upgraded Hospital Lv.${game.hospitalLevel}!`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-build-reactor", () => {
  if (typeof getReactorBuildCost !== "function") return;
  const c = getReactorBuildCost();
  if (game && !game.reactorBuilt && canAfford(c)) { spendCost(c); game.reactorBuilt = true; game.reactorFuelTimer = 120; game.lastLog = `☢️ Built Nuclear Power Reactor! Started with 120s of Overdrive!`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-fuel-uranium", () => {
  if (game && game.reactorBuilt && (game.resources.uranium || 0) >= 1) { game.resources.uranium -= 1; game.reactorFuelTimer = (game.reactorFuelTimer || 0) + 120; game.lastLog = `☢️ Fueled Reactor with 1 Uranium (+120s Overdrive)!`; playHammerClankSfx(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-fuel-plutonium", () => {
  if (game && game.reactorBuilt && (game.resources.plutonium || 0) >= 1) { game.resources.plutonium -= 1; game.reactorFuelTimer = (game.reactorFuelTimer || 0) + 300; game.lastLog = `☢️ Fueled Reactor with 1 Plutonium (+300s Overdrive)!`; playHammerClankSfx(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-build-camp", () => {
  const c = getCampBuildCost();
  if (game && !game.campBuilt && canAfford(c)) { spendCost(c); game.campBuilt = true; game.lastLog = `🏕️ Built Training Camp! Assign adults to train Soldiers.`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); buildRightSidebarDOM(); }
});

bindClick("btn-build-smith", () => {
  const c = getSmithBuildCost();
  if (game && !game.smithBuilt && canAfford(c)) { spendCost(c); game.smithBuilt = true; game.lastLog = `⚒️ Built Blacksmith!`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); buildRightSidebarDOM(); }
});

bindClick("btn-upgrade-armor", () => {
  const n = ARMOR_TIERS[game.armorIndex + 1];
  if (game && game.campBuilt && game.smithBuilt && n && canAfford(n.cost)) { spendCost(n.cost); game.armorIndex++; game.soldierHpPool = game.soldiers * n.hp; game.lastLog = `🛡️ Forged ${n.name} for Soldiers!`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-repair-wall", () => {
  const c = getWallRepairCost();
  if (game && c && canAfford(c)) { spendCost(c); game.wallHp = WALL_TIERS[game.wallIndex].maxHp; game.lastLog = `🛠️ Repaired wall!`; playHammerClankSfx(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-upgrade-wall", () => {
  const n = WALL_TIERS[game.wallIndex + 1];
  if (game && n && canAfford(n.cost)) { spendCost(n.cost); game.wallIndex++; game.wallHp = n.maxHp; game.lastLog = `🧱 Upgraded to ${n.tier} Wall! Courtyard expanded!`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-open-merchant", openMerchantModal);
bindClick("btn-close-merchant", closeMerchantModal);
bindClick("btn-close-camp", () => { playClickSfx(); const m = document.getElementById("modal-camp"); if (m) m.classList.add("hidden"); });

// =========================================================
// ANIMATED CAMP RAID LAUNCHER & LIVE SKIRMISH PROCESSOR
// =========================================================
function startAnimatedCampRaid() {
  if (!game || game.isNight || game.soldiers <= 0 || !selectedCampId) return;
  if (game.activeRaid) {
    game.lastLog = "⚔ Your soldiers are already out on a camp raid!";
    return;
  }
  const camp = (game.abandonedCamps || []).find((c) => c.id === selectedCampId && !c.cleared);
  if (!camp) return;

  game.activeRaid = {
    campId: camp.id,
    phase: "marching",
    combatTick: 0
  };
  game.lastLog = `🚩 Soldiers are marching to ${camp.name} to engage the zombies!`;
  playClickSfx();
  const m = document.getElementById("modal-camp");
  if (m) m.classList.add("hidden");
  updateNumbersOnly();
}

function showCampRaidReportModal(camp, looted, rescued, soldiersLost) {
  const modal = document.getElementById("modal-raid-report");
  const msgEl = document.getElementById("raid-report-msg");
  const lootEl = document.getElementById("raid-report-loot");
  if (!modal || !msgEl || !lootEl) return;

  msgEl.textContent = `Your soldiers scavenged ${camp.name} and got the following loot:`;

  const lines = [];
  const names = {
    wood: "Wood", stone: "Stone", coal: "Coal", iron: "Iron",
    copper: "Copper", diamond: "Diamond", uranium: "Uranium",
    plutonium: "Plutonium", rawMeat: "Raw Meat", meals: "Meals"
  };
  Object.entries(looted).forEach(([k, v]) => {
    if (v > 0) lines.push(`<div>• <strong>+${v} ${names[k] || k}</strong></div>`);
  });
  if (rescued > 0) {
    lines.push(`<div style="color:#81c784;">• <strong>+${rescued} Stranded Survivor(s) rescued!</strong></div>`);
  }
  if (soldiersLost > 0) {
    lines.push(`<div style="color:#ff8a80;">• ${soldiersLost} Soldier(s) fell during the raid.</div>`);
  }
  lootEl.innerHTML = lines.length ? lines.join("") : "<div>• Nothing salvageable remained.</div>";
  modal.classList.remove("hidden");
}

function tickActiveCampRaid(simDt) {
  if (!game || !game.activeRaid) return;
  const raid = game.activeRaid;
  const camp = (game.abandonedCamps || []).find((c) => c.id === raid.campId && !c.cleared);

  if (!camp || game.isNight || game.soldiers <= 0) {
    game.activeRaid = null;
    return;
  }

  if (raid.phase !== "fighting") return;

  raid.combatTick = (raid.combatTick || 0) + simDt;
  if (raid.combatTick < 0.65) return;
  const stepDt = raid.combatTick;
  raid.combatTick = 0;

  const armor = ARMOR_TIERS[game.armorIndex];
  const smithBonus = game.smithBuilt ? 1 + (game.levels.smith - 1) * 0.15 + (game.workers.smith || 0) * 0.05 : 1;
  const eff = getEfficiencyMult();
  const soldierDps = game.soldiers * armor.dps * smithBonus * eff;
  const campZombieDps = 1.4 + camp.tier * 1.1;

  const dmgToCamp = soldierDps * stepDt * 2.2;
  const dmgToSoldiers = campZombieDps * stepDt;

  camp.enemyHp = Math.max(0, camp.enemyHp - dmgToCamp);
  game.soldierHpPool = Math.max(0, game.soldierHpPool - dmgToSoldiers);
  const prevSoldiers = game.soldiers;
  game.soldiers = Math.max(0, Math.ceil(game.soldierHpPool / armor.hp));

  if (typeof canvas !== "undefined" && canvas && typeof getCampWorldCoords === "function" && typeof spawnCampRaidSlash === "function") {
    const { campX, campY } = getCampWorldCoords(camp, canvas.width || 900, canvas.height || 620);
    spawnCampRaidSlash(campX, campY, dmgToCamp, true);
  }

  if (camp.enemyHp <= 0) {
    camp.cleared = true;
    game.activeRaid = null;
    game.enemiesDefeated = (game.enemiesDefeated || 0) + (camp.enemies || 0);

    Object.entries(camp.loot).forEach(([k, v]) => {
      game.resources[k] = (game.resources[k] || 0) + v;
    });
    const space = Math.max(0, game.homes * 4 - getTotalPop());
    const rescued = Math.min(space, camp.survivors || 0);
    game.civilians += rescued;

    const soldiersLost = Math.max(0, prevSoldiers - game.soldiers);
    game.lastLog = `🏆 Cleared ${camp.name}! Looted ${formatCost(camp.loot)}${rescued > 0 ? ` & rescued +${rescued} survivor(s)!` : "!"}`;
    playHammerClankSfx();
    triggerScreenShake();
    persistSaveGame();
    showCampRaidReportModal(camp, camp.loot, rescued, soldiersLost);
  } else if (game.soldiers <= 0) {
    game.activeRaid = null;
    game.lastLog = `💀 Your raiding squad was wiped out at ${camp.name}!`;
    playZombieGroanSfx();
    triggerScreenShake();
    persistSaveGame();
  }
}

bindClick("btn-send-raid", startAnimatedCampRaid);
bindClick("btn-close-raid-report", () => {
  playClickSfx();
  const m = document.getElementById("modal-raid-report");
  if (m) m.classList.add("hidden");
});

const campModalEl = document.getElementById("modal-camp");
if (campModalEl) {
  campModalEl.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || btn.id === "btn-send-raid" || btn.id === "btn-close-camp") return;
    if (btn.textContent.toLowerCase().includes("close")) { playClickSfx(); campModalEl.classList.add("hidden"); }
    else if (btn.textContent.toLowerCase().includes("scavenge") || btn.textContent.toLowerCase().includes("send")) startAnimatedCampRaid();
  });
}
