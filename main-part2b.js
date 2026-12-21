// ============================================================================
// main-part2b.js - Core Game Loop, Might-Scaled Hordes, Telescope Scouting & LB
// ============================================================================

let lastFrameTime = performance.now();
let uiSyncTimer = 0;
let autoSaveTimer = 0;
let leaderboardSyncTimer = 0;
let neighborSyncTimer = 0;
let chatPollTimer = 0;
let chatSessionStartMs = Date.now();
window.lastChatMessageId = window.lastChatMessageId || 0;
const renderedChatIds = new Set();
let isSendingChat = false;
let lastTrackedTelescopeLv = -1;

function formatOrdinalRank(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 100] || s[v] || s[0]);
}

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

  chatPollTimer += dt;
  if (chatPollTimer >= 3.5) {
    chatPollTimer = 0;
    if (game && game.started) {
      pollRealmChatMessages(false);
    }
  }

  requestAnimationFrame(gameLoop);
}

function updateSimulation(dt) {
  game.time = (game.time || 0) + dt;
  game.happiness = typeof calculateHappiness === "function" ? calculateHappiness() : 80;
  if (typeof calculateKingdomMight === "function") {
    calculateKingdomMight();
  }

  if (!game.isNight && game.day >= 5 && game.day % 5 === 0) {
    if (game.merchantLastDay !== game.day) {
      game.merchantLastDay = game.day;
      game.merchantActive = true;
      if (typeof MERCHANT_TRADES !== "undefined") {
        const shuffled = MERCHANTS_SHUFFLE(MERCHANT_TRADES);
        game.merchantOfferedIds = shuffled.slice(0, 6).map(function (t) { return t.id; });
      }
      if (typeof addLog === "function") {
        addLog("🛒 Day " + game.day + ": The Wandering Merchant arrived by the campfire for the day!", "good");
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
      game.currentHordeMight = 0;
      game.initialHordeMight = 0;
      game.phaseTimer = typeof DAY_DURATION !== "undefined" ? DAY_DURATION : 600;
      game.day += 1;

      const curMight = typeof calculateKingdomMight === "function" ? calculateKingdomMight() : 0;
      const peakMight = game.peakMight || curMight;

      if (typeof addLog === "function") {
        if (curMight < peakMight) {
          addLog(
            "🔥 Dawn breaks on Day " + game.day + "! Rebuild Rally active (2x Training, Births & Repairs) until you surpass " + peakMight.toLocaleString() + " Peak Might!",
            "good"
          );
        } else {
          addLog("Dawn breaks! Day " + game.day + " begins.", "good");
        }
      }
      if (typeof recordRunToLeaderboard === "function") {
        recordRunToLeaderboard(false);
      }
      if (typeof persistSaveGame === "function") {
        persistSaveGame();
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

function MERCHANTS_SHUFFLE(list) {
  return list.slice().sort(function () { return Math.random() - 0.5; });
}

function updateEconomyAndSpoilage(dt) {
  const res = game.resources;
  const w = game.workers || {};
  const lv = game.levels || {};
  const eff = typeof getEfficiencyMult === "function" ? getEfficiencyMult() : 1;
  const rally = typeof getRebuildRallyMult === "function"
    ? getRebuildRallyMult()
    : { active: false, gather: 1, train: 1, repair: 1, birth: 1 };

  if (!game.isNight) {
    res.wood += (w.lumberjack || 0) * 0.25 * (1 + ((lv.lumberjack || 1) - 1) * 0.25) * eff * dt;

    if ((w.mine || 0) > 0) {
      const m = typeof getMineRatesPerSec === "function"
        ? getMineRatesPerSec(w.mine, lv.mine || 1, eff)
        : { stone: w.mine * 0.18 * eff, coal: w.mine * 0.20 * eff, iron: 0, copper: 0, diamond: 0, uranium: 0, plutonium: 0 };
      res.stone += m.stone * dt;
      res.coal += m.coal * dt;
      res.iron += m.iron * dt;
      res.copper += m.copper * dt;
      res.diamond += m.diamond * dt;
      res.uranium += m.uranium * dt;
      res.plutonium += m.plutonium * dt;
    }

    if ((w.butcher || 0) > 0 && (res.rawMeat || 0) < 180) {
      const meatGain = (w.butcher || 0) * 0.40 * (1 + ((lv.butcher || 1) - 1) * 0.28) * eff * dt;
      res.rawMeat = Math.min(180, (res.rawMeat || 0) + meatGain);
    }

    const cooks = w.kitchen || 0;
    if (cooks > 0 && res.rawMeat > 0 && res.coal > 0 && (res.meals || 0) < 220) {
      const rate = cooks * 0.44 * (1 + ((lv.kitchen || 1) - 1) * 0.28) * eff * dt;
      const cooked = Math.min(res.rawMeat, res.coal / 0.65, rate);
      res.rawMeat -= cooked;
      res.coal -= cooked * 0.65;
      res.meals = Math.min(220, (res.meals || 0) + cooked * 1.45);
    }

    if (game.campBuilt && (w.camp || 0) > 0 && res.meals >= 15 && res.iron >= 5) {
      game.trainTimer = (game.trainTimer || 0) + (w.camp || 0) * (1 + ((lv.camp || 1) - 1) * 0.25) * rally.train * dt;
      if (game.trainTimer >= 12) {
        game.trainTimer = 0;
        res.meals -= 15;
        res.iron -= 5;
        w.camp = Math.max(0, (w.camp || 0) - 1);
        game.civilians = Math.max(0, (game.civilians || 0) - 1);
        game.soldiers += 1;
        if (typeof addLog === "function") {
          addLog("⚔️ A Training Camp trainee graduated into a Soldier! (" + w.camp + " left in camp)", "good");
        }
        if (typeof spawnFloatingText === "function" && typeof getWallBounds === "function") {
          const wb = getWallBounds();
          spawnFloatingText(wb.x + 70, wb.cy - 18, "+1 Soldier Trained!", "#86efac");
        }
        if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
        if (typeof buildLeftSidebarDOM === "function") buildLeftSidebarDOM();
        if (typeof updateTopHUD === "function") updateTopHUD();
      }
    }

    const wallTierObj = typeof getWallTierInfo === "function" ? getWallTierInfo(game.wallIndex) : (WALL_TIERS[game.wallIndex] || WALL_TIERS[0]);
    const wallMax = wallTierObj.maxHp;
    if (game.smithBuilt && (w.smith || 0) > 0 && game.wallHp < wallMax) {
      const repairAmt = (w.smith || 0) * (0.6 + (lv.smith || 1) * 0.25) * rally.repair * dt;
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

function createWildernessCamp(tier, wb) {
  const t = Math.max(1, Number(tier) || 1);
  const halfDiag = Math.hypot(wb.w || 620, wb.h || 500) * 0.5;
  const minDist = halfDiag + 200 + (t - 1) * 280;
  const dist = minDist + Math.random() * 160;
  const angle = Math.random() * Math.PI * 2;
  const hp = 60 + t * 55;
  const enemiesCount = 3 + t * 2;
  const campMight = Math.round(hp * 3.5 + enemiesCount * 45 + t * 120);

  const tierNames = [
    "Ruined Outpost",
    "Forsaken Watchpost",
    "Cursed Garrison",
    "Shadow Bastion",
    "Abyssal Stronghold"
  ];
  const campName = tierNames[Math.min(tierNames.length - 1, t - 1)];

  return {
    id: "camp_" + Date.now() + "_" + Math.floor(Math.random() * 99999),
    name: campName,
    tier: t,
    might: campMight,
    angle: angle,
    dist: dist,
    x: wb.cx + Math.cos(angle) * dist,
    y: wb.cy + Math.sin(angle) * dist,
    enemies: enemiesCount,
    zombieHp: hp,
    maxZombieHp: hp,
    survivors: Math.random() < 0.55 ? 1 : 0,
    loot: {
      wood: 25 * t,
      stone: 20 * t,
      iron: t >= 2 ? 8 * t : 0,
      copper: t >= 2 ? 6 * t : 0,
      diamond: t >= 3 ? 3 * t : 0,
      uranium: t >= 5 ? Math.floor(t / 2) : 0,
      plutonium: t >= 7 ? 1 : 0,
      meals: 8 * t
    },
    cleared: false
  };
}

function scanWildernessWithTelescope(forceImmediate = false) {
  if (!game) return;
  const teleLv = game.telescopeLevel || 0;
  if (teleLv <= 0) return;

  const wb = typeof getWallBounds === "function"
    ? getWallBounds()
    : { w: 620, h: 500, cx: 400, cy: 300 };
  const scope = typeof window.getTelescopeScopeStats === "function"
    ? window.getTelescopeScopeStats(teleLv)
    : { sightRadius: 750 + teleLv * 340, maxVisibleCamps: Math.min(12, 2 + teleLv), name: "Telescope" };

  game.abandonedCamps = (game.abandonedCamps || []).filter(function (c) { return !c.cleared; });

  if (forceImmediate) {
    const frontierTier = Math.max(1, teleLv);
    const frontierCamp = createWildernessCamp(frontierTier, wb);
    frontierCamp.dist = Math.max(frontierCamp.dist, Math.round(scope.sightRadius * 0.84));
    frontierCamp.x = wb.cx + Math.cos(frontierCamp.angle) * frontierCamp.dist;
    frontierCamp.y = wb.cy + Math.sin(frontierCamp.angle) * frontierCamp.dist;
    game.abandonedCamps.push(frontierCamp);

    if (typeof addLog === "function") {
      addLog(
        "🔭 " + scope.name + " (Lv." + teleLv + ") scanned " + scope.sightRadius + "m out and spotted a Tier " + frontierTier + " " + frontierCamp.name + "!",
        "good"
      );
    }
    return;
  }

  if (game.abandonedCamps.length < scope.maxVisibleCamps) {
    const maxTier = Math.max(1, teleLv);
    const rolledTier = 1 + Math.floor(Math.random() * maxTier);
    const newCamp = createWildernessCamp(rolledTier, wb);
    if (newCamp.dist > scope.sightRadius - 50) {
      newCamp.dist = Math.max(380, scope.sightRadius - 60 - Math.random() * 140);
      newCamp.x = wb.cx + Math.cos(newCamp.angle) * newCamp.dist;
      newCamp.y = wb.cy + Math.sin(newCamp.angle) * newCamp.dist;
    }
    game.abandonedCamps.push(newCamp);
    if (typeof addLog === "function") {
      addLog("🔭 Telescope lookouts spotted a Tier " + newCamp.tier + " " + newCamp.name + " in the wilderness!", "good");
    }
  }
}
window.scanWildernessWithTelescope = scanWildernessWithTelescope;

function updatePopulationAndCamps(dt) {
  const pop = getTotalPop();
  game.peakPop = Math.max(game.peakPop || 5, pop);
  const rally = typeof getRebuildRallyMult === "function"
    ? getRebuildRallyMult()
    : { active: false, gather: 1, train: 1, repair: 1, birth: 1 };

  if (Array.isArray(game.babyGrowList) && game.babyGrowList.length > 0) {
    let grewCount = 0;
    for (let i = game.babyGrowList.length - 1; i >= 0; i--) {
      game.babyGrowList[i] -= dt * rally.birth;
      if (game.babyGrowList[i] <= 0) {
        game.babyGrowList.splice(i, 1);
        game.babies = Math.max(0, (game.babies || 0) - 1);
        game.civilians = (game.civilians || 0) + 1;
        grewCount += 1;
        if (typeof addLog === "function") addLog("🧑 A child grew into an adult villager! (" + getIdleWorkers() + " idle)", "good");
      }
    }
    if (grewCount > 0) {
      if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
      if (typeof buildLeftSidebarDOM === "function") buildLeftSidebarDOM();
      if (typeof updateTopHUD === "function") updateTopHUD();
    }
  }

  if (game.hospitalBuilt && !game.isNight && game.civilians >= 2 && pop < getMaxPop() && (game.resources.meals || 0) >= 8) {
    const reproSpeed = (1 + ((game.hospitalLevel || 1) - 1) * 0.25) * rally.birth;
    game.reproTimer = (game.reproTimer || 0) + dt * reproSpeed;
    if (game.reproTimer >= 45) {
      game.reproTimer = 0;
      game.babies = (game.babies || 0) + 1;
      game.babyGrowList.push(90);
      if (typeof addLog === "function") addLog("👶 A baby was born at the Field Hospital!", "good");
      if (typeof updateTopHUD === "function") updateTopHUD();
    }
  }

  const curTeleLv = game.telescopeLevel || 0;
  if (lastTrackedTelescopeLv === -1) {
    lastTrackedTelescopeLv = curTeleLv;
  } else if (curTeleLv > lastTrackedTelescopeLv) {
    lastTrackedTelescopeLv = curTeleLv;
    scanWildernessWithTelescope(true);
    if (window._telescopeZoomedOut) {
      window.cameraZoomOverride = null;
    }
  } else if (curTeleLv < lastTrackedTelescopeLv) {
    lastTrackedTelescopeLv = curTeleLv;
  }

  game.abandonedCamps = (game.abandonedCamps || []).filter(function (c) { return !c.cleared; });
  game.campSpawnTimer = (game.campSpawnTimer || 0) - dt;
  if (game.campSpawnTimer <= 0) {
    game.campSpawnTimer = Math.max(25, 50 - curTeleLv * 3);
    if (curTeleLv > 0) {
      scanWildernessWithTelescope(false);
    }
  }
}

function startNightWave() {
  const curMight = typeof calculateKingdomMight === "function" ? calculateKingdomMight() : 100;
  const effectiveMight = Math.max(curMight, game.peakMight || 0, 120);
  game.peakMight = Math.max(game.peakMight || 0, effectiveMight);

  const isBossNight = game.day >= 5 && game.day % 5 === 0;
  const ratio = isBossNight ? 0.60 : 0.50;
  const targetHordeMight = Math.max(50, Math.round(effectiveMight * ratio));

  game.initialHordeMight = targetHordeMight;
  game.currentHordeMight = targetHordeMight;
  game.nightMightToDrain = targetHordeMight;
  game.nightMightDrained = 0;
  game.nightAttritionCarry = 0;

  const count = Math.min(85, Math.max(6, Math.floor(6 + game.day * 2.0 + Math.sqrt(targetHordeMight) * 0.25)));
  const stats = typeof getSoldierStats === "function" ? getSoldierStats() : { dmg: 8 };
  const soldierDps = (game.soldiers || 0) * stats.dmg + 2;
  const wallTierInfo = typeof getWallTierInfo === "function" ? getWallTierInfo(game.wallIndex) : { maxHp: 250 };
  const wallMaxHp = wallTierInfo.maxHp || 250;

  const totalWaveHp = Math.max(
    count * 24,
    Math.round(soldierDps * 22 * (effectiveMight / Math.max(100, curMight)) * ratio)
  );
  const weightSum = isBossNight ? (count - 1) + 3.8 : count;
  const baseHp = Math.max(24, Math.round(totalWaveHp / weightSum));

  const totalWaveWallDps = Math.max(
    count * 1.2,
    (wallMaxHp * 0.025) * (effectiveMight / Math.max(100, curMight)) * ratio
  );
  const baseDmg = Math.max(1.2, Number((totalWaveWallDps / (weightSum * 0.26)).toFixed(1)));

  game.enemies = [];
  for (let i = 0; i < count; i++) {
    const isBoss = isBossNight && i === 0;
    const hp = Math.round(isBoss ? baseHp * 3.8 : baseHp);
    const dmg = Number((isBoss ? baseDmg * 2.1 : baseDmg).toFixed(1));
    game.enemies.push({
      id: i,
      hp: hp,
      maxHp: hp,
      dmg: dmg,
      isBoss: isBoss,
      atWall: false
    });
  }

  const remainingEdge = curMight - targetHordeMight;
  const edgeStr = (remainingEdge >= 0 ? "+" : "") + remainingEdge.toLocaleString();
  if (typeof playZombieGroanSfx === "function") playZombieGroanSfx();
  if (typeof addLog === "function") {
    addLog(
      "🌙 Night falls! " + count + " undead (⚔️ " + targetHordeMight.toLocaleString() + " Horde Might — 50% scale) attack! Remaining Might: " + edgeStr,
      "bad"
    );
  }
}

function applyHordeAssetAttrition(mightLoss) {
  if (!game || mightLoss <= 0) return;
  const b = typeof getMightBreakdown === "function" ? getMightBreakdown() : null;
  const boostMult = b && b.boostMult ? b.boostMult : 1;

  if ((game.soldiers || 0) > 0 && b && b.soldiers > 0) {
    const perSoldierMight = (b.soldiers * boostMult) / game.soldiers;
    if (perSoldierMight > 0) {
      game.nightAttritionCarry = (game.nightAttritionCarry || 0) + mightLoss;
      const killed = Math.min(game.soldiers, Math.floor(game.nightAttritionCarry / perSoldierMight));
      if (killed > 0) {
        game.soldiers -= killed;
        game.nightAttritionCarry -= killed * perSoldierMight;
        mightLoss = Math.max(0, mightLoss - killed * perSoldierMight);
        if (typeof spawnFloatingText === "function" && typeof getWallBounds === "function") {
          const wb = getWallBounds();
          spawnFloatingText(wb.cx, wb.y - 12, "-" + killed + " Soldier" + (killed > 1 ? "s" : ""), "#f87171");
        }
      }
    }
  }

  if (mightLoss > 0) {
    const wallInfo = typeof getWallTierInfo === "function" ? getWallTierInfo(game.wallIndex) : { maxHp: 250 };
    const wallMaxHp = wallInfo.maxHp || 250;
    const mightPerWallHp = Math.max(0.25, 0.45 * boostMult);
    const extraWallDmg = mightLoss / mightPerWallHp;
    const minWallFloor = Math.ceil(wallMaxHp * 0.15);

    if ((game.wallHp || 0) > minWallFloor) {
      const actualWallTake = Math.min(game.wallHp - minWallFloor, extraWallDmg);
      game.wallHp -= actualWallTake;
      mightLoss = Math.max(0, mightLoss - actualWallTake * mightPerWallHp);
    }

    if (mightLoss > 0 && (game.towers || 0) > 0 && b && b.towers > 0) {
      const perTowerMight = (b.towers * boostMult) / game.towers;
      game.nightTowerCarry = (game.nightTowerCarry || 0) + mightLoss;
      const destroyedTowers = Math.min(game.towers, Math.floor(game.nightTowerCarry / Math.max(1, perTowerMight)));
      if (destroyedTowers > 0) {
        game.towers -= destroyedTowers;
        game.nightTowerCarry -= destroyedTowers * perTowerMight;
        if (typeof addLog === "function") {
          addLog("💥 The horde tore down " + destroyedTowers + " Watchtower" + (destroyedTowers > 1 ? "s" : "") + "!", "bad");
        }
      }
    }
  }
}

function updateNightCombat(dt) {
  if (!game.enemies || game.enemies.length === 0) {
    game.currentHordeMight = 0;
    return;
  }

  let totalCurHp = 0;
  let totalMaxHp = 0;
  for (const e of game.enemies) {
    totalCurHp += Math.max(0, e.hp || 0);
    totalMaxHp += Math.max(1, e.maxHp || 1);
  }
  if ((game.initialHordeMight || 0) > 0 && totalMaxHp > 0) {
    game.currentHordeMight = Math.max(1, Math.round(game.initialHordeMight * (totalCurHp / totalMaxHp)));
  }

  const stats = typeof getSoldierStats === "function" ? getSoldierStats() : { dmg: 8 };
  const soldierDps = (game.soldiers || 0) * stats.dmg;
  const totalDps = (soldierDps + 2) * dt;

  const target = game.enemies[0];
  target.hp -= totalDps;
  if (target.hp <= 0) {
    game.enemies.shift();
    game.enemiesDefeated = (game.enemiesDefeated || 0) + 1;
    if (target.isBoss) {
      game.bossesDefeated = (game.bossesDefeated || 0) + 1;
    }
    if (game.enemies.length === 0) {
      game.currentHordeMight = 0;
    }
  }

  let hordeDmg = 0;
  let attackingCount = 0;
  for (const e of game.enemies) {
    if (e.atWall) {
      hordeDmg += e.dmg * dt * 0.26;
      attackingCount += 1;
    }
  }

  const targetDrainTotal = game.nightMightToDrain || game.initialHordeMight || 0;
  const alreadyDrained = game.nightMightDrained || 0;
  const remainingDrain = Math.max(0, targetDrainTotal - alreadyDrained);

  if (remainingDrain > 0) {
    const activeFactor = attackingCount > 0 ? 1.0 : 0.45;
    const stepDrain = game.enemies.length === 0
      ? remainingDrain
      : Math.min(remainingDrain, (targetDrainTotal / 14) * activeFactor * dt);
    if (stepDrain > 0) {
      game.nightMightDrained = alreadyDrained + stepDrain;
      applyHordeAssetAttrition(stepDrain);
    }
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
    const peakM = (game.peakMight || 0).toLocaleString();
    goDesc.textContent = "The perimeter wall broke! Your kingdom survived " + game.day + " day(s), reached " + peakM + " Peak Might, and slew " + (game.enemiesDefeated || 0) + " undead.";
  }
  if (goScreen) {
    goScreen.classList.remove("hidden");
    goScreen.classList.add("active");
  }
}

function resetRealmChatSession() {
  chatSessionStartMs = Date.now();
  window.lastChatMessageId = 0;
  renderedChatIds.clear();
  const listEl = document.getElementById("realm-chat-messages");
  if (listEl) listEl.innerHTML = "";
}

function ensureRealmChatUI() {
  const mountParent = document.body || document.documentElement;
  if (!mountParent) return;

  let box = document.getElementById("realm-chat-box");
  if (!box) {
    if (!document.getElementById("realm-chat-style")) {
      const style = document.createElement("style");
      style.id = "realm-chat-style";
      style.textContent =
        "#realm-chat-box { position: fixed; left: 282px; bottom: 14px; width: 320px; z-index: 25; font-family: 'Segoe UI', sans-serif; font-size: 12px; pointer-events: none; }" +
        "#realm-chat-box.open { pointer-events: auto; }" +
        "#realm-chat-messages { max-height: 150px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; margin-bottom: 6px; padding: 6px 8px; border-radius: 8px; background: rgba(10, 12, 18, 0.72); border: 1px solid rgba(201, 154, 69, 0.35); transition: opacity 0.25s ease; }" +
        "#realm-chat-messages:empty { display: none; }" +
        ".rc-msg { color: #e2e8f0; line-height: 1.35; word-break: break-word; text-shadow: 0 1px 2px #000; }" +
        ".rc-msg .rc-sender { color: #f7d788; font-weight: 700; margin-right: 5px; }" +
        ".rc-msg.rc-me .rc-sender { color: #86efac; }" +
        "#realm-chat-input-row { display: none; gap: 6px; }" +
        "#realm-chat-box.open #realm-chat-input-row { display: flex; }" +
        "#realm-chat-input { flex: 1; padding: 7px 10px; border-radius: 6px; border: 1px solid #c99a45; background: rgba(12, 14, 22, 0.96); color: #fff; font-size: 12px; outline: none; }" +
        "#realm-chat-hint { font-size: 11px; color: rgba(243, 233, 210, 0.65); padding: 2px 6px; text-shadow: 0 1px 2px #000; }" +
        "#realm-chat-box.open #realm-chat-hint { display: none; }";
      (document.head || mountParent).appendChild(style);
    }

    box = document.createElement("div");
    box.id = "realm-chat-box";
    box.innerHTML =
      '<div id="realm-chat-messages"></div>' +
      '<div id="realm-chat-hint">Press / to chat</div>' +
      '<div id="realm-chat-input-row">' +
      '<input id="realm-chat-input" type="text" maxlength="140" placeholder="Send message to realm (Enter)..." />' +
      "</div>";
    mountParent.appendChild(box);
  }

  const input = document.getElementById("realm-chat-input");
  if (!input || input._chatBound) return;
  input._chatBound = true;

  input.addEventListener("keydown", async function (e) {
    e.stopPropagation();
    if (e.key === "Escape") {
      box.classList.remove("open");
      input.blur();
      return;
    }
    if (e.key === "Enter") {
      const txt = input.value.trim();
      if (!txt || isSendingChat) return;
      isSendingChat = true;
      input.value = "";
      if (typeof sendRealmChatMessage === "function") {
        const res = await sendRealmChatMessage(txt);
        if (!res.ok && typeof addLog === "function") {
          addLog(res.error || "Failed to send message.", "warn");
        } else if (res.row) {
          appendRealmChatRow(res.row);
        }
      }
      isSendingChat = false;
      box.classList.remove("open");
      input.blur();
    }
  });
}

function appendRealmChatRow(row) {
  if (!row) return;
  if (row.id != null) {
    if (renderedChatIds.has(row.id)) return;
    renderedChatIds.add(row.id);
    if (row.id > window.lastChatMessageId) window.lastChatMessageId = row.id;
  }

  const listEl = document.getElementById("realm-chat-messages");
  if (!listEl) return;

  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { playerName: "" };
  const isMe = lb.playerName && row.sender_name && lb.playerName.toLowerCase() === row.sender_name.toLowerCase();

  const div = document.createElement("div");
  div.className = "rc-msg" + (isMe ? " rc-me" : "");

  const senderSpan = document.createElement("span");
  senderSpan.className = "rc-sender";
  senderSpan.textContent = "[" + (row.sender_name || "Ruler") + "]:";
  div.appendChild(senderSpan);
  div.appendChild(document.createTextNode(row.message || ""));

  listEl.appendChild(div);
  while (listEl.children.length > 30) {
    listEl.removeChild(listEl.firstChild);
  }
  listEl.scrollTop = listEl.scrollHeight;
}

async function pollRealmChatMessages(initial) {
  if (typeof fetchRecentRealmChat !== "function") return;
  const rows = await fetchRecentRealmChat(window.lastChatMessageId || 0);
  if (!Array.isArray(rows)) return;
  rows.forEach(function (r) {
    const createdMs = r.created_at ? Date.parse(r.created_at) : Date.now();
    if (!isNaN(createdMs) && createdMs < chatSessionStartMs) return;
    if (r.id && r.id <= (window.lastChatMessageId || 0)) return;
    appendRealmChatRow(r);
  });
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
    rulerEl.textContent = lb.nameClaimed && lb.playerName ? "Ruler: " + lb.playerName : "Ruler: Unclaimed";
  }
}

function launchNewKingdom() {
  if (typeof defaultGameState === "function") {
    game = defaultGameState();
  }
  game.started = true;
  isPaused = false;
  game.gameOver = false;
  lastTrackedTelescopeLv = game.telescopeLevel || 0;
  resetRealmChatSession();
  showScreen("screen-play");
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
  lastTrackedTelescopeLv = game.telescopeLevel || 0;
  resetRealmChatSession();
  showScreen("screen-play");
  if (typeof resizeCanvas === "function") resizeCanvas();
  if (typeof buildLeftSidebarDOM === "function") buildLeftSidebarDOM();
  if (typeof buildRightSidebarDOM === "function") buildRightSidebarDOM();
  if (typeof updateTopHUD === "function") updateTopHUD();
  if (typeof persistSaveGame === "function") persistSaveGame();
  if (typeof syncOnlineKingdomPresence === "function") syncOnlineKingdomPresence();
  if (typeof startInGameMusic === "function") startInGameMusic();

  if (offline && offline.gains) {
    const modal = document.getElementById("modal-offline");
    const list = document.getElementById("offline-gains-list");
    if (list && typeof formatCostStr === "function") {
      list.textContent = "While away (" + Math.floor(offline.elapsedSec / 60) + "m): " + formatCostStr(offline.gains);
    }
    if (modal) modal.classList.remove("hidden");
  }
}

function ensureMightLeaderboardTab() {
  const existingTab = document.querySelector('#screen-leaderboard [data-cat="days"], .lb-tabs button, .btn-lb-tab, .lb-tab');
  const tabsWrap = existingTab ? existingTab.parentElement : (document.querySelector(".lb-tabs") || document.querySelector(".lb-controls"));
  if (!tabsWrap) return;
  if (tabsWrap.querySelector('[data-cat="might"]')) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = existingTab ? existingTab.className.replace(/ active /g, "").trim() : "btn-lb-tab";
  btn.dataset.cat = "might";
  btn.textContent = "⚔️ Kingdom Might";
  btn.addEventListener("click", function () {
    document.querySelectorAll(".lb-tab, .btn-lb-tab, [data-cat]").forEach(function (t) { t.classList.remove("active"); });
    btn.classList.add("active");
    renderLeaderboardScreen("might");
  });
  tabsWrap.appendChild(btn);
}

function renderLeaderboardScreen(category = "days") {
  ensureMightLeaderboardTab();
  const listEl = document.getElementById("lb-global-list");
  const personalEl = document.getElementById("lb-personal-list");
  const signedEl = document.getElementById("lb-signed-in-name");
  const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { playerName: "" };
  const curMight = game && typeof calculateKingdomMight === "function" ? calculateKingdomMight() : 0;
  const bestMight = Math.max(lb.bestMight || 0, game ? Math.max(game.peakMight || 0, curMight) : 0);

  if (signedEl) {
    signedEl.textContent = lb.playerName ? "Signed in as: " + lb.playerName : "Not signed in";
  }

  if (personalEl) {
    personalEl.innerHTML =
      '<div class="lb-row"><span>Peak Kingdom Might</span><strong>⚔️ ' + bestMight.toLocaleString() + "</strong></div>" +
      '<div class="lb-row"><span>Personal Best (Days)</span><strong>' + (lb.bestDays || (game ? game.day : 1)) + " Days</strong></div>" +
      '<div class="lb-row"><span>Total Horde Slain</span><strong>' + (lb.bestEnemies || (game ? game.enemiesDefeated || 0 : 0)) + " Enemies</strong></div>" +
      '<div class="lb-row"><span>Bosses Slain</span><strong>' + (lb.bestBosses || (game ? game.bossesDefeated || 0 : 0)) + " Bosses</strong></div>" +
      '<div class="lb-row"><span>Peak Population</span><strong>' + (lb.bestPop || (game ? game.peakPop || 5 : 5)) + " Citizens</strong></div>";
  }

  if (listEl && typeof fetchGlobalLeaderboard === "function") {
    listEl.scrollTop = 0;
    listEl.innerHTML = '<div class="lb-row">Loading Top 100 rankings...</div>';
    fetchGlobalLeaderboard(category).then(function (rows) {
      if (!rows || rows.length === 0) {
        listEl.innerHTML = '<div class="lb-row">No players ranked yet.</div>';
        return;
      }

      const sorted = rows
        .slice()
        .sort(function (a, b) {
          return (Number(b[category]) || 0) - (Number(a[category]) || 0);
        })
        .slice(0, 100);

      listEl.innerHTML = sorted
        .map(function (r, idx) {
          const rank = idx + 1;
          const isMe = lb.playerName && r.name && lb.playerName.toLowerCase() === r.name.toLowerCase();
          const topClass = rank === 1 ? " lb-top1" : rank === 2 ? " lb-top2" : rank === 3 ? " lb-top3" : "";
          const daysVal = Number(r.days) || 1;
          const enemiesVal = Number(r.enemies) || 0;
          const bossesVal = Number(r.bosses) || 0;
          const popVal = Number(r.pop) || 5;
          const mightVal = Number(r.might) || 0;

          const metric =
            category === "might"
              ? "⚔️ " + mightVal.toLocaleString()
              : category === "enemies"
              ? enemiesVal + " Slain"
              : category === "bosses"
              ? bossesVal + " Bosses"
              : category === "pop"
              ? popVal + " Pop"
              : daysVal + (daysVal === 1 ? " Day" : " Days");

          const subParts = [];
          if (category !== "might") subParts.push("⚔️ " + mightVal.toLocaleString() + " Might");
          if (category !== "days") subParts.push(daysVal + (daysVal === 1 ? " Day" : " Days"));
          if (category !== "enemies") subParts.push(enemiesVal + " Slain");
          if (category !== "bosses") subParts.push(bossesVal + " Bosses");
          if (category !== "pop") subParts.push(popVal + " Pop");

          return (
            '<div class="lb-row' + topClass + (isMe ? " lb-you lb-me" : "") + '">' +
            '<span class="lb-rank">' + formatOrdinalRank(rank) + "</span>" +
            '<span class="lb-name">' +
            (r.name || "Unknown") + (isMe ? " (You)" : "") +
            '<span class="lb-sub">' + subParts.join(" • ") + "</span>" +
            "</span>" +
            '<span class="lb-score">' + metric + "</span>" +
            "</div>"
          );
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

function setupCustomHoverTooltips() {
  let tooltip = document.getElementById("custom-res-tooltip");
  if (!tooltip) {
    tooltip = document.createElement("div");
    tooltip.id = "custom-res-tooltip";
    tooltip.className = "hover-tooltip hidden";
    (document.body || document.documentElement).appendChild(tooltip);
  }

  function attachTooltip(el, getHtmlFn) {
    if (!el || el._hasCustomTip) return;
    el._hasCustomTip = true;
    el.style.cursor = "help";
    el.removeAttribute("title");
    el.addEventListener("mouseenter", function () {
      tooltip.innerHTML = getHtmlFn();
      tooltip.classList.remove("hidden");
    });
    el.addEventListener("mousemove", function (e) {
      const x = Math.min(window.innerWidth - 280, e.clientX + 12);
      const y = Math.min(window.innerHeight - 140, e.clientY + 14);
      tooltip.style.left = x + "px";
      tooltip.style.top = y + "px";
    });
    el.addEventListener("mouseleave", function () {
      tooltip.classList.add("hidden");
    });
  }

  const resourceDescriptions = {
    "res-wood": { name: "🪵 Wood", desc: "Chopped at the Lumberjack Hut. Used for homes, walls, watchtowers, and early upgrades." },
    "res-stone": { name: "🪨 Stone", desc: "Mined at the Deep Quarry Mine (Lv.1+). Used for walls, workstations, and shrines." },
    "res-coal": { name: "⚫ Coal", desc: "Mined at the Deep Quarry Mine (Lv.1+). Fuels the Royal Kitchen and Blacksmith." },
    "res-iron": { name: "⚙️ Iron", desc: "Unlocks at Deep Quarry Mine Lv.2+. Used to train Soldiers, forge Armor, and upgrade Walls." },
    "res-copper": { name: "🟠 Copper", desc: "Unlocks at Deep Quarry Mine Lv.3+. Used for Copper Plate Armor, Shrines, and Relics." },
    "res-diamond": { name: "💎 Diamond", desc: "Unlocks at Deep Quarry Mine Lv.4+. Rare gem for high-tier Walls, Armor, and Relics." },
    "res-uranium": { name: "☢️ Uranium", desc: "Unlocks at Deep Quarry Mine Lv.5+. Fuels the Nuclear Reactor (+35% efficiency & Might) and endgame gear." },
    "res-plutonium": { name: "⚛️ Plutonium", desc: "Unlocks at Deep Quarry Mine Lv.6+. Ultra-rare isotope for Aegis Walls and Isotope Exosuits." },
    "res-meat": { name: "🥩 Raw Meat", desc: "Harvested at the Butcher Block. Spoils over time unless cooked into Meals!" },
    "res-food": { name: "🍲 Cooked Meals", desc: "Cooked at the Royal Kitchen (Raw Meat + Coal). Feeds citizens and boosts Happiness." }
  };

  Object.entries(resourceDescriptions).forEach(function ([id, info]) {
    const valEl = document.getElementById(id);
    const pill = valEl ? (valEl.closest(".res-item, .hud-pill") || valEl.parentElement) : null;
    if (pill) {
      attachTooltip(pill, function () {
        return "<strong>" + info.name + "</strong>" + info.desc;
      });
    }
  });

  document.addEventListener("mouseover", function (e) {
    const mightPill = e.target && e.target.closest ? e.target.closest("#hud-might") : null;
    if (mightPill && !mightPill._hasCustomTip) {
      attachTooltip(mightPill, function () {
        const b = typeof getMightBreakdown === "function"
          ? getMightBreakdown()
          : { total: 0, soldiers: 0, armor: 0, walls: 0, towers: 0, boosts: 0 };
        const peak = game ? Math.max(game.peakMight || 0, b.total) : b.total;
        const rally = typeof isRebuildRallyActive === "function" && isRebuildRallyActive();
        let html =
          "<strong>⚔️ Kingdom Might: " + b.total.toLocaleString() + "</strong>" +
          "<div>Peak Might: " + peak.toLocaleString() + "</div>" +
          "<div>• Soldiers & Dmg: " + b.soldiers.toLocaleString() + "</div>" +
          "<div>• Armor & Smithy: " + b.armor.toLocaleString() + "</div>" +
          "<div>• Perimeter Wall: " + b.walls.toLocaleString() + "</div>" +
          "<div>• Watchtowers: " + b.towers.toLocaleString() + "</div>" +
          "<div>• Active Boosts: " + b.boosts.toLocaleString() + "</div>";
        if (game && game.isNight && (game.currentHordeMight || 0) > 0) {
          const rem = b.total - game.currentHordeMight;
          html += '<div class="tip-cost' + (rem < 0 ? " missing" : "") + '">Horde: ' + game.currentHordeMight.toLocaleString() + " | Remaining: " + (rem >= 0 ? "+" : "") + rem.toLocaleString() + "</div>";
        } else if (rally) {
          html += '<div class="tip-cost">🔥 Rebuild Rally Active (2x Training, Births & Repairs)</div>';
        }
        return html;
      });
      mightPill.dispatchEvent(new MouseEvent("mouseenter"));
    }
  });
}

function bindAllUIEvents() {
  ensureRealmChatUI();
  ensureMightLeaderboardTab();
  setupCustomHoverTooltips();

  const goMenuFromTitle = function () {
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

  document.addEventListener("keydown", function (e) {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key === "/" && game && game.started && !game.gameOver) {
      e.preventDefault();
      ensureRealmChatUI();
      const lb = typeof loadLeaderboardData === "function" ? loadLeaderboardData() : { playerName: "", nameClaimed: false };
      if (!lb.playerName || !lb.nameClaimed) {
        if (typeof addLog === "function") {
          addLog("Claim a Ruler name in Hall of the Damned before using Realm Chat!", "warn");
        }
        const gateModal = document.getElementById("modal-claim-name");
        if (gateModal) gateModal.classList.remove("hidden");
        return;
      }
      const box = document.getElementById("realm-chat-box");
      const input = document.getElementById("realm-chat-input");
      if (box && input) {
        box.classList.add("open");
        input.focus();
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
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
  if (btnInstr) btnInstr.addEventListener("click", function () { showScreen("screen-instructions"); });

  const btnSettings = document.getElementById("btn-settings");
  if (btnSettings) btnSettings.addEventListener("click", function () { showScreen("screen-settings"); });

  const backIds = ["btn-lb-back", "btn-instr-back", "btn-settings-back", "btn-gameover-menu", "btn-play-menu"];
  backIds.forEach(function (id) {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", function () {
        if (typeof persistSaveGame === "function" && game && !game.gameOver) persistSaveGame();
        resetRealmChatSession();
        refreshMainMenuButtons();
        showScreen("screen-menu");
        if (typeof startMenuMusic === "function") startMenuMusic();
      });
    }
  });

  const btnPause = document.getElementById("btn-pause");
  if (btnPause) {
    btnPause.addEventListener("click", function () {
      isPaused = !isPaused;
      btnPause.textContent = isPaused ? "▶ Resume" : "⏸ Pause";
      const pauseModal = document.getElementById("modal-pause");
      if (pauseModal) pauseModal.classList.toggle("hidden", !isPaused);
    });
  }

  document.querySelectorAll(".lb-tab, .btn-lb-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      document.querySelectorAll(".lb-tab, .btn-lb-tab").forEach(function (t) { t.classList.remove("active"); });
      tab.classList.add("active");
      renderLeaderboardScreen(tab.dataset.cat || "days");
    });
  });

  const btnClaimSubmit = document.getElementById("btn-claim-submit");
  if (btnClaimSubmit) {
    btnClaimSubmit.addEventListener("click", async function () {
      const input = document.getElementById("input-claim-name");
      const passInput = document.getElementById("input-claim-password");
      const errEl = document.getElementById("claim-error-msg");
      const rawName = input ? input.value.trim() : "";
      const rawPass = passInput ? passInput.value : "";

      if (!rawName || rawName.length < 2) {
        if (errEl) errEl.textContent = "Name must be at least 2 characters.";
        return;
      }
      if (errEl) errEl.textContent = "Connecting...";

      if (typeof claimUniqueUsername === "function") {
        const res = await claimUniqueUsername(rawName, rawPass);
        if (!res.ok) {
          if (errEl) errEl.textContent = res.error || "Name unavailable.";
          return;
        }
      }
      if (errEl) errEl.textContent = "";
      const gateModal = document.getElementById("modal-claim-name");
      if (gateModal) gateModal.classList.add("hidden");
      refreshMainMenuButtons();
      showScreen("screen-leaderboard");
      renderLeaderboardScreen("days");
    });
  }

  const btnClaimCancel = document.getElementById("btn-claim-cancel");
  if (btnClaimCancel) {
    btnClaimCancel.addEventListener("click", function () {
      const gateModal = document.getElementById("modal-claim-name");
      if (gateModal) gateModal.classList.add("hidden");
    });
  }

  const btnSendRaid = document.getElementById("btn-send-raid");
  if (btnSendRaid && typeof startAnimatedCampRaid === "function") {
    btnSendRaid.addEventListener("click", startAnimatedCampRaid);
  }

  const closeIds = ["btn-close-raid-report", "btn-close-offline", "btn-close-neighbor", "btn-close-camp", "btn-close-merchant"];
  closeIds.forEach(function (id) {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener("click", function () {
        const modal = btn.closest(".modal-overlay, .modal");
        if (modal) modal.classList.add("hidden");
      });
    }
  });

  const saveBeforeLeave = function () {
    if (game && game.started && !game.gameOver && typeof persistSaveGame === "function") {
      persistSaveGame();
    }
    if (typeof window.saveMusicProgress === "function") {
      window.saveMusicProgress();
    }
  };
  window.addEventListener("beforeunload", saveBeforeLeave);
  window.addEventListener("pagehide", saveBeforeLeave);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      saveBeforeLeave();
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", function () {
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
