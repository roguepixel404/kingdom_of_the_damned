// main-part2.js - HUD Updates, Construction Handlers, Simulation Loop (Instant Overrun Loss on Wall Break, 2-min Cloud Leaderboard Sync & Username Gate), Tooltips & Startup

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
    btnSmith.dataset.tip = `<strong>Build Blacksmith</strong>Required with Training Camp to forge & upgrade Soldier Armor.<div class="tip-cost ${!btnSmith.disabled ? "" : "missing"}">${game.smithBuilt ? "Already Built" : "Cost: " + formatCost(sCost)}</div>`;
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
      ? `<strong>Upgrade to ${nextWall.tier} Wall (${nextWall.maxHp} HP)</strong>Expands kingdom space & zooms out camera.<div class="tip-cost ${!btnWall.disabled ? "" : "missing"}">Cost: ${formatCost(nextWall.cost)}</div>`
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
  if (game && n && canAfford(n.cost)) { spendCost(n.cost); game.wallIndex++; game.wallHp = n.maxHp; game.lastLog = `🧱 Upgraded to ${n.tier} Wall! Territory expanded!`; playHammerClankSfx(); triggerScreenShake(); persistSaveGame(); updateNumbersOnly(); }
});

bindClick("btn-open-merchant", openMerchantModal);
bindClick("btn-close-merchant", closeMerchantModal);
bindClick("btn-close-camp", () => { playClickSfx(); const m = document.getElementById("modal-camp"); if (m) m.classList.add("hidden"); });

function handleCampRaidWithTracking() {
  if (!game) return;
  const targetCamp = typeof selectedCampId !== "undefined"
    ? (game.abandonedCamps || []).find((c) => c.id === selectedCampId && !c.cleared)
    : null;
  executeCampRaid();
  if (targetCamp && targetCamp.cleared && targetCamp.enemies > 0) {
    game.enemiesDefeated = (game.enemiesDefeated || 0) + targetCamp.enemies;
    persistSaveGame();
  }
}

bindClick("btn-send-raid", handleCampRaidWithTracking);

const campModalEl = document.getElementById("modal-camp");
if (campModalEl) {
  campModalEl.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || btn.id === "btn-send-raid" || btn.id === "btn-close-camp") return;
    if (btn.textContent.toLowerCase().includes("close")) { playClickSfx(); campModalEl.classList.add("hidden"); }
    else if (btn.textContent.toLowerCase().includes("scavenge") || btn.textContent.toLowerCase().includes("send")) handleCampRaidWithTracking();
  });
}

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

// TRIGGER GAME OVER WHEN WALL BREAKS (OVERRUN)
function triggerKingdomFallen(reasonText) {
  isPaused = true;
  game.wallHp = 0;
  recordRunToLeaderboard(true);
  syncLeaderboardToCloud();
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  setTxt(
    "gameover-text",
    reasonText || `Your walls fell and you got overrun! Your kingdom survived ${game.day} day(s) and defeated ${game.enemiesDefeated || 0} enemies.`
  );
  const goModal = document.getElementById("modal-gameover");
  if (goModal) goModal.classList.remove("hidden");
  updateNumbersOnly();
}

// ZOMBIE & BOSS DROP HELPERS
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

let autoSaveCounter = 0, mineRollTimer = 0, combatFxTimer = 0, smithClankTimer = 0, musicSaveTimer = 0;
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
    if (game.smithBuilt && game.workers.smith > 0) {
      smithClankTimer += simDt;
      if (smithClankTimer >= 6.5) { smithClankTimer = 0; playHammerClankSfx(); }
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
          game.lastLog = `🚨 THE WALL BROKE! You got overrun by the horde!`;
          playZombieGroanSfx();
          triggerScreenShake();
          triggerKingdomFallen(
            `The ${WALL_TIERS[game.wallIndex].tier} Wall broke and you got overrun! Your kingdom survived ${game.day} day(s) and defeated ${game.enemiesDefeated || 0} enemies.`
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

// =========================================================
// 2-MINUTE GLOBAL SYNC (WORKS WHETHER WORLD EXISTS OR NOT)
// =========================================================
setInterval(() => {
  if (game) {
    recordRunToLeaderboard(false);
  }
  syncLeaderboardToCloud();
  const lbScreen = document.getElementById("screen-leaderboard");
  if (lbScreen && lbScreen.classList.contains("active")) {
    renderLeaderboardScreen();
  }
}, 120000); // 120,000 ms = 2 minutes

// =========================================================
// REAL-PLAYER LEADERBOARD RENDERER
// =========================================================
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

  // LEFT SUB-COLUMN: YOURS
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

  // RIGHT SUB-COLUMN: REAL SUPABASE PLAYERS ONLY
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
    const uModal = document.getElementById("modal-username");
    const mModal = document.getElementById("modal-merchant");
    const cModal = document.getElementById("modal-camp");
    if (uModal && !uModal.classList.contains("hidden")) { playClickSfx(); uModal.classList.add("hidden"); }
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
  ["modal-gameover", "modal-merchant", "modal-camp"].forEach((id) => { const el = document.getElementById(id); if (el) el.classList.add("hidden"); });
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

// =========================================================
// USERNAME GATE & LEADERBOARD BUTTON HANDLERS
// =========================================================
function openLeaderboardWithGate() {
  const lb = loadLeaderboardData();
  if (!lb.playerName || !lb.playerName.trim()) {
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
    game = s;
    if ((!game.merchantTrades || !game.merchantTrades.length) && typeof rollMerchantTrades === "function") game.merchantTrades = rollMerchantTrades();
    isPaused = false;
    buildRightSidebarDOM();
    showScreen("screen-play");
    startInGameMusic();
  }
});

bindClick("btn-settings", () => { playClickSfx(); syncAllSettingsUI(); showScreen("screen-settings"); });
bindClick("btn-confirm-overwrite", () => { playClickSfx(); triggerScreenShake(); const ovM = document.getElementById("modal-overwrite"); if (ovM) ovM.classList.add("hidden"); launchNewKingdom(); });
bindClick("btn-cancel-overwrite", () => { playClickSfx(); const ovM = document.getElementById("modal-overwrite"); if (ovM) ovM.classList.add("hidden"); });
bindClick("btn-gameover-restart", () => { playClickSfx(); launchNewKingdom(); });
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
