// ==========================================
// KINGDOM OF THE DAMNED - MAIN PART 2A (HUD, CONSTRUCTION & RAIDS)
// ==========================================

function formatTimeLeft(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function getBuildingRateSummary(bKey) {
  const workers = game.workers[bKey] || 0;
  const lvl = game.levels[bKey] || 1;
  if (bKey === 'lumber') {
    const w = (workers * 1.4 * (1 + (lvl - 1) * 0.25)).toFixed(1);
    return `${w} Wood/s (${workers} assigned)`;
  }
  if (bKey === 'mine') {
    const s = (workers * 1.2 * (1 + (lvl - 1) * 0.25)).toFixed(1);
    const c = (workers * 0.7 * (1 + (lvl - 1) * 0.2)).toFixed(1);
    return `${s} Stone/s, ${c} Coal/s`;
  }
  if (bKey === 'butcher') {
    const m = (workers * 1.1 * (1 + (lvl - 1) * 0.25)).toFixed(1);
    return `${m} Raw Meat/s`;
  }
  if (bKey === 'kitchen') {
    const f = (workers * 0.9 * (1 + (lvl - 1) * 0.25)).toFixed(1);
    return `${f} Meals/s (consumes Raw Meat)`;
  }
  if (bKey === 'camp') {
    const dmg = getSoldierStats().dmg;
    return `${game.soldiers} Soldiers (${dmg} DMG each)`;
  }
  if (bKey === 'smith') {
    const bonusPct = Math.round(((lvl - 1) * 15) + (workers * 5));
    const repairPerSec = (workers * (0.6 + lvl * 0.25)).toFixed(1);
    return `+${bonusPct}% Raid/Night DMG • +${repairPerSec} Wall HP/s`;
  }
  return '';
}

function getBuildingUpgradeCost(bKey) {
  const lvl = game.levels[bKey] || 1;
  const mult = Math.pow(1.65, lvl - 1);
  if (bKey === 'lumber') return { wood: Math.round(45 * mult), stone: Math.round(20 * mult) };
  if (bKey === 'mine') return { wood: Math.round(50 * mult), stone: Math.round(35 * mult) };
  if (bKey === 'butcher') return { wood: Math.round(40 * mult), stone: Math.round(25 * mult) };
  if (bKey === 'kitchen') return { wood: Math.round(45 * mult), stone: Math.round(30 * mult), iron: Math.round(5 * mult) };
  if (bKey === 'camp') return { wood: Math.round(60 * mult), stone: Math.round(45 * mult), iron: Math.round(12 * mult) };
  if (bKey === 'smith') return { wood: Math.round(55 * mult), stone: Math.round(55 * mult), iron: Math.round(18 * mult) };
  return { wood: 50 };
}

function canAfford(cost) {
  for (const [res, amt] of Object.entries(cost)) {
    if ((game.res[res] || 0) < amt) return false;
  }
  return true;
}

function payCost(cost) {
  for (const [res, amt] of Object.entries(cost)) {
    game.res[res] = Math.max(0, (game.res[res] || 0) - amt);
  }
}

function formatCostStr(cost) {
  const icons = {
    wood: '🪵', stone: '🪨', coal: '⚫', iron: '⚙️',
    gold: '🪙', copper: '🟠', diamond: '💎', uranium: '☢️', plutonium: '⚛️',
    meat: '🥩', food: '🍲'
  };
  return Object.entries(cost)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${icons[k] || k} ${Math.floor(v)}`)
    .join('  ');
}

function updateTopHUD() {
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt('res-wood', Math.floor(game.res.wood));
  setTxt('res-stone', Math.floor(game.res.stone));
  setTxt('res-coal', Math.floor(game.res.coal));
  setTxt('res-iron', Math.floor(game.res.iron));
  setTxt('res-gold', Math.floor(game.res.gold));
  setTxt('res-copper', Math.floor(game.res.copper));
  setTxt('res-diamond', Math.floor(game.res.diamond));
  setTxt('res-uranium', Math.floor(game.res.uranium));
  setTxt('res-plutonium', Math.floor(game.res.plutonium));
  setTxt('res-meat', Math.floor(game.res.meat));
  setTxt('res-food', Math.floor(game.res.food));

  const maxPop = getMaxPop();
  const popEl = document.getElementById('hud-pop');
  if (popEl) popEl.textContent = `${game.pop}/${maxPop} (${game.babies}👶)`;

  const wallTier = WALL_TIERS[game.wallIndex] || WALL_TIERS[0];
  setTxt('hud-wall-tier', wallTier.name);
  setTxt('hud-wall-hp', `${Math.ceil(game.wallHp)}/${game.wallMaxHp}`);
  const wallFill = document.getElementById('hud-wall-fill');
  if (wallFill) {
    const pct = Math.max(0, Math.min(100, (game.wallHp / Math.max(1, game.wallMaxHp)) * 100));
    wallFill.style.width = `${pct}%`;
  }

  const phaseIcon = document.getElementById('hud-phase-icon');
  const phaseText = document.getElementById('hud-phase-text');
  const dayNum = document.getElementById('hud-day');
  const timerEl = document.getElementById('hud-timer');
  const bossWarn = document.getElementById('hud-boss-warning');

  if (dayNum) dayNum.textContent = `Day ${game.day}`;
  if (game.isNight) {
    if (phaseIcon) phaseIcon.textContent = '🌙';
    if (phaseText) phaseText.textContent = 'NIGHT HORDE';
    if (timerEl) timerEl.textContent = `${game.zombies.length} Left`;
  } else {
    if (phaseIcon) phaseIcon.textContent = '☀️';
    if (phaseText) phaseText.textContent = 'DAYLIGHT';
    if (timerEl) timerEl.textContent = formatTimeLeft(game.phaseTimer);
  }

  if (bossWarn) {
    const isBossDay = game.day % 5 === 0;
    bossWarn.classList.toggle('hidden', !isBossDay);
  }
}

function buildRightSidebarDOM() {
  const container = document.getElementById('workstations-list');
  if (!container) return;

  const stations = [
    { key: 'lumber', icon: '🪓', name: 'Lumberjack Hut' },
    { key: 'mine', icon: '⛏️', name: 'Deep Quarry Mine' },
    { key: 'butcher', icon: '🥩', name: 'Butcher Block' },
    { key: 'kitchen', icon: '🍲', name: 'Royal Kitchen' },
    { key: 'camp', icon: '⚔️', name: 'War Barracks' },
    { key: 'smith', icon: '🔨', name: 'Blacksmith Forge' }
  ];

  const idle = getIdleWorkers();
  const idleBanner = document.getElementById('idle-workers-count');
  if (idleBanner) idleBanner.textContent = idle;

  container.innerHTML = '';
  stations.forEach(st => {
    const lvl = game.levels[st.key] || 1;
    const assigned = game.workers[st.key] || 0;
    const upgCost = getBuildingUpgradeCost(st.key);
    const affordable = canAfford(upgCost);

    const card = document.createElement('div');
    card.className = 'station-card';
    card.innerHTML = `
      <div class="station-header">
        <span>${st.icon} <strong>${st.name}</strong></span>
        <span class="station-lvl">Lv.${lvl}</span>
      </div>
      <div class="station-rate">${getBuildingRateSummary(st.key)}</div>
      <div class="station-controls">
        <div class="worker-stepper">
          <button class="btn-step" data-act="sub" data-key="${st.key}">−</button>
          <span class="worker-val">${assigned}</span>
          <button class="btn-step" data-act="add" data-key="${st.key}">+</button>
        </div>
        <button class="btn-upg ${affordable ? '' : 'disabled'}" data-act="upg" data-key="${st.key}">
          ⬆ Upgrade (${formatCostStr(upgCost)})
        </button>
      </div>
    `;
    container.appendChild(card);
  });

  container.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      const key = btn.dataset.key;
      if (act === 'add') {
        if (getIdleWorkers() > 0) {
          game.workers[key] = (game.workers[key] || 0) + 1;
          buildRightSidebarDOM();
        }
      } else if (act === 'sub') {
        if ((game.workers[key] || 0) > 0) {
          game.workers[key] -= 1;
          buildRightSidebarDOM();
        }
      } else if (act === 'upg') {
        const cost = getBuildingUpgradeCost(key);
        if (canAfford(cost)) {
          payCost(cost);
          game.levels[key] = (game.levels[key] || 1) + 1;
          addLog(`Upgraded ${key.toUpperCase()} to Level ${game.levels[key]}!`, 'good');
          buildRightSidebarDOM();
          updateTopHUD();
        }
      }
    });
  });
}

function buildLeftSidebarDOM() {
  const container = document.getElementById('construction-list');
  if (!container) return;

  const homeCost = {
    wood: Math.round(35 * Math.pow(1.38, game.homes - 2)),
    stone: Math.round(15 * Math.pow(1.38, game.homes - 2))
  };

  const nextWall = WALL_TIERS[game.wallIndex + 1];
  const repairNeeded = Math.max(0, game.wallMaxHp - Math.ceil(game.wallHp));
  const repairCost = {
    wood: Math.max(5, Math.ceil(repairNeeded * 0.08)),
    stone: Math.max(3, Math.ceil(repairNeeded * 0.05))
  };

  const towerCost = {
    wood: Math.round(55 * Math.pow(1.45, game.towers)),
    stone: Math.round(45 * Math.pow(1.45, game.towers)),
    iron: Math.round(10 * Math.pow(1.4, game.towers))
  };

  const shrineCost = {
    stone: Math.round(50 * Math.pow(1.5, game.shrines)),
    copper: Math.round(12 * Math.pow(1.45, game.shrines)),
    gold: Math.round(8 * Math.pow(1.45, game.shrines))
  };

  const scopeInfo = getTelescopeTierInfo(game.telescopeLevel);
  const nextScopeInfo = getTelescopeTierInfo(game.telescopeLevel + 1);
  const scopeCost = nextScopeInfo.cost;

  const armorTier = ARMOR_TIERS[game.armorIndex] || ARMOR_TIERS[0];
  const nextArmor = ARMOR_TIERS[game.armorIndex + 1];

  const items = [
    {
      id: 'build-home',
      title: `🏠 Build Timber Home (${game.homes})`,
      desc: `+4 Max Population capacity. Spreads cleanly inside expanded walls.`,
      cost: homeCost,
      btnText: 'Build Home',
      onClick: () => {
        if (!canAfford(homeCost)) return;
        payCost(homeCost);
        game.homes += 1;
        addLog(`Built a new Home! Max population is now ${getMaxPop()}.`, 'good');
      }
    },
    {
      id: 'repair-wall',
      title: `🧱 Repair Perimeter Wall`,
      desc: repairNeeded > 0 ? `Restore ${repairNeeded} missing Wall HP.` : `Wall is at full integrity.`,
      cost: repairCost,
      disabled: repairNeeded <= 0,
      btnText: repairNeeded > 0 ? 'Repair Wall' : 'Full HP',
      onClick: () => {
        if (repairNeeded <= 0 || !canAfford(repairCost)) return;
        payCost(repairCost);
        game.wallHp = game.wallMaxHp;
        addLog('Perimeter wall repaired to 100%!', 'good');
      }
    },
    {
      id: 'upgrade-wall',
      title: nextWall ? `🏰 Upgrade to ${nextWall.name}` : `🏰 Max Wall Tier Reached`,
      desc: nextWall
        ? `Increases Wall HP to ${nextWall.hp} & expands inner courtyard space so buildings spread out!`
        : `Plutonium Bastion stands unbreakable.`,
      cost: nextWall ? nextWall.cost : null,
      disabled: !nextWall,
      btnText: nextWall ? 'Expand & Upgrade' : 'Maxed',
      onClick: () => {
        if (!nextWall || !canAfford(nextWall.cost)) return;
        payCost(nextWall.cost);
        game.wallIndex += 1;
        game.wallMaxHp = nextWall.hp;
        game.wallHp = nextWall.hp;
        addLog(`Wall upgraded to ${nextWall.name}! Inner courtyard expanded!`, 'good');
      }
    },
    {
      id: 'build-tower',
      title: `🗼 Build Watchtower (${game.towers})`,
      desc: `Auto-fires bolts at zombies near your walls every 1.4s.`,
      cost: towerCost,
      btnText: 'Build Tower',
      onClick: () => {
        if (!canAfford(towerCost)) return;
        payCost(towerCost);
        game.towers += 1;
        addLog(`Constructed Watchtower #${game.towers}!`, 'good');
      }
    },
    {
      id: 'build-shrine',
      title: `🗿 Copper Shrine (${game.shrines})`,
      desc: `Increases Birth Rate speed & civilian morale.`,
      cost: shrineCost,
      btnText: 'Build Shrine',
      onClick: () => {
        if (!canAfford(shrineCost)) return;
        payCost(shrineCost);
        game.shrines += 1;
        addLog(`Erected Copper Shrine #${game.shrines}!`, 'good');
      }
    },
    {
      id: 'upgrade-scope',
      title: `🔭 ${scopeInfo.name} (Lv.${game.telescopeLevel} → ∞)`,
      desc: `Zooms camera out further across the wilderness, reveals higher-tier camps & spots online friends' kingdoms!`,
      cost: scopeCost,
      btnText: `Upgrade to Lv.${game.telescopeLevel + 1}`,
      onClick: () => {
        if (!canAfford(scopeCost)) return;
        payCost(scopeCost);
        game.telescopeLevel += 1;
        const upgraded = getTelescopeTierInfo(game.telescopeLevel);
        addLog(`Telescope upgraded to ${upgraded.name}! Wilderness view expanded!`, 'good');
      }
    },
    {
      id: 'train-soldier',
      title: `🛡️ Train Soldier (${game.soldiers})`,
      desc: `Converts 1 Idle Worker into an armored Soldier (${getSoldierStats().hp} HP, ${getSoldierStats().dmg} DMG).`,
      cost: { food: 18, iron: 6 },
      disabled: getIdleWorkers() <= 0,
      btnText: 'Train Soldier',
      onClick: () => {
        if (getIdleWorkers() <= 0 || !canAfford({ food: 18, iron: 6 })) return;
        payCost({ food: 18, iron: 6 });
        game.soldiers += 1;
        addLog('Trained a new Soldier at the War Barracks!', 'good');
      }
    },
    {
      id: 'upgrade-armor',
      title: nextArmor ? `⚔️ Forge ${nextArmor.name}` : `⚔️ Max Armor (${armorTier.name})`,
      desc: nextArmor
        ? `Upgrades all Soldiers to ${nextArmor.hp} HP & ${nextArmor.dmg} DMG.`
        : `Soldiers wear peak Plutonium Plate.`,
      cost: nextArmor ? nextArmor.cost : null,
      disabled: !nextArmor,
      btnText: nextArmor ? 'Forge Armor' : 'Maxed',
      onClick: () => {
        if (!nextArmor || !canAfford(nextArmor.cost)) return;
        payCost(nextArmor.cost);
        game.armorIndex += 1;
        addLog(`Forged ${nextArmor.name} for your army!`, 'good');
      }
    },
    {
      id: 'build-hospital',
      title: game.hasHospital ? `🏥 Field Hospital (Built)` : `🏥 Build Field Hospital`,
      desc: `Heals wounded Soldiers between waves & slows infection spread.`,
      cost: game.hasHospital ? null : { wood: 90, stone: 80, iron: 25 },
      disabled: game.hasHospital,
      btnText: game.hasHospital ? 'Built' : 'Construct',
      onClick: () => {
        const c = { wood: 90, stone: 80, iron: 25 };
        if (game.hasHospital || !canAfford(c)) return;
        payCost(c);
        game.hasHospital = true;
        addLog('Field Hospital constructed!', 'good');
      }
    },
    {
      id: 'build-reactor',
      title: game.hasReactor ? `☢️ Nuclear Reactor (Built)` : `☢️ Build Nuclear Reactor`,
      desc: `Enables Uranium & Plutonium refining in the Deep Quarry Mine.`,
      cost: game.hasReactor ? null : { stone: 220, iron: 90, gold: 45, diamond: 12 },
      disabled: game.hasReactor,
      btnText: game.hasReactor ? 'Online' : 'Construct',
      onClick: () => {
        const c = { stone: 220, iron: 90, gold: 45, diamond: 12 };
        if (game.hasReactor || !canAfford(c)) return;
        payCost(c);
        game.hasReactor = true;
        addLog('Nuclear Reactor online! Rare radioactive ores unlocked!', 'good');
      }
    }
  ];

  container.innerHTML = '';
  items.forEach(item => {
    const affordable = item.cost ? canAfford(item.cost) : false;
    const isDisabled = item.disabled || (item.cost && !affordable);
    const card = document.createElement('div');
    card.className = 'build-card';
    card.innerHTML = `
      <div class="build-title">${item.title}</div>
      <div class="build-desc">${item.desc}</div>
      ${item.cost ? `<div class="build-cost">${formatCostStr(item.cost)}</div>` : ''}
      <button class="btn-build ${isDisabled ? 'disabled' : ''}" ${isDisabled ? 'disabled' : ''}>
        ${item.btnText}
      </button>
    `;
    const btn = card.querySelector('button');
    if (btn && !isDisabled) {
      btn.addEventListener('click', () => {
        item.onClick();
        buildLeftSidebarDOM();
        buildRightSidebarDOM();
        updateTopHUD();
      });
    }
    container.appendChild(card);
  });
}

// ==========================================
// ANIMATED CAMP RAIDS & LOOT POPUP
// ==========================================
function openCampModal(campId) {
  const camp = game.camps.find(c => c.id === campId);
  if (!camp || camp.cleared) return;
  game.selectedCampId = campId;

  const modal = document.getElementById('modal-camp');
  if (!modal) return;

  const title = document.getElementById('camp-modal-title');
  const desc = document.getElementById('camp-modal-desc');
  const stats = document.getElementById('camp-modal-stats');
  const sendBtn = document.getElementById('btn-send-raid');

  if (title) title.textContent = `⛺ ${camp.name} (Tier ${camp.tier})`;
  if (desc) desc.textContent = `Send your soldiers across the wilderness to wipe out the undead garrison and scavenge supplies.`;
  if (stats) {
    stats.innerHTML = `
      <div>🧟 Undead Garrison: <strong>${camp.zombies} Zombies</strong> (${Math.ceil(camp.hp)}/${camp.maxHp} HP)</div>
      <div>🛡️ Your Army Ready: <strong>${game.soldiers} Soldiers</strong> (${getSoldierStats().dmg} DMG each)</div>
      <div>🎁 Estimated Loot: <strong>${formatCostStr(camp.loot)}</strong>${camp.survivors > 0 ? ` + ${camp.survivors} Survivor(s)` : ''}</div>
    `;
  }

  if (sendBtn) {
    const busy = Boolean(game.activeRaid);
    const noArmy = game.soldiers <= 0;
    sendBtn.disabled = busy || noArmy;
    sendBtn.textContent = busy
      ? '⚔️ Raid Already In Progress...'
      : noArmy
        ? '❌ Train Soldiers First'
        : `⚔️ March ${game.soldiers} Soldiers to Scavenge`;
  }

  modal.classList.remove('hidden');
}

function startAnimatedCampRaid() {
  const camp = game.camps.find(c => c.id === game.selectedCampId);
  const modal = document.getElementById('modal-camp');
  if (modal) modal.classList.add('hidden');

  if (!camp || camp.cleared || game.activeRaid || game.soldiers <= 0) return;

  game.activeRaid = {
    campId: camp.id,
    campName: camp.name,
    phase: 'marching',
    soldiersSent: game.soldiers,
    combatTimer: 0,
    casualties: 0
  };

  addLog(`⚔️ ${game.soldiers} Soldiers are marching to ${camp.name}!`, 'warn');
}

function tickActiveCampRaid(dt) {
  const raid = game.activeRaid;
  if (!raid) return;

  const camp = game.camps.find(c => c.id === raid.campId);
  if (!camp || camp.cleared) {
    game.activeRaid = null;
    return;
  }

  if (game.soldiers <= 0) {
    addLog(`💀 Your raid party at ${camp.name} was wiped out!`, 'bad');
    game.activeRaid = null;
    return;
  }

  if (raid.phase === 'marching') {
    const soldierAgents = visualAgents.filter(a => a.role === 'soldier');
    if (soldierAgents.length === 0) {
      raid.phase = 'fighting';
      return;
    }
    const arrivedCount = soldierAgents.filter(a => Math.hypot(a.x - camp.x, a.y - camp.y) < 34).length;
    if (arrivedCount >= Math.max(1, Math.floor(soldierAgents.length * 0.6))) {
      raid.phase = 'fighting';
      addLog(`⚔️ Soldiers engaged the undead at ${camp.name}!`, 'warn');
    }
    return;
  }

  if (raid.phase === 'fighting') {
    raid.combatTimer += dt;
    if (raid.combatTimer >= 0.75) {
      raid.combatTimer = 0;
      const stats = getSoldierStats();
      const smithMult = 1 + ((game.levels.smith - 1) * 0.15) + ((game.workers.smith || 0) * 0.05);
      const totalDps = game.soldiers * stats.dmg * smithMult;

      camp.hp = Math.max(0, camp.hp - totalDps);
      addFloatingText(camp.x, camp.y - 24, `-${Math.round(totalDps)}`, '#fbbf24');

      // Camp counter-attack
      const campDmg = camp.zombies * (4 + camp.tier * 2.5);
      const mitigation = Math.max(0.25, 1 - (game.armorIndex * 0.14));
      if (Math.random() < 0.28 * mitigation && camp.hp > 0) {
        game.soldiers = Math.max(0, game.soldiers - 1);
        raid.casualties += 1;
        addFloatingText(camp.x + 12, camp.y - 10, `-1 Soldier`, '#f87171');
      }

      if (camp.hp <= 0) {
        camp.cleared = true;
        game.enemiesDefeated += camp.zombies;

        const lootLines = [];
        for (const [res, amt] of Object.entries(camp.loot)) {
          if (amt > 0) {
            game.res[res] = (game.res[res] || 0) + amt;
            lootLines.push(`${formatCostStr({ [res]: amt })}`);
          }
        }

        let rescued = 0;
        if (camp.survivors > 0) {
          const space = Math.max(0, getMaxPop() - game.pop);
          rescued = Math.min(space, camp.survivors);
          if (rescued > 0) {
            game.pop += rescued;
            lootLines.push(`🧑 +${rescued} Rescued Survivor(s)`);
          }
        }

        showRaidReportPopup(camp.name, lootLines, raid.casualties);
        addLog(`🏆 Cleared ${camp.name}! Scavenged ${lootLines.join(', ')}.`, 'good');
        game.activeRaid = null;
        updateTopHUD();
        buildRightSidebarDOM();
      }
    }
  }
}

function showRaidReportPopup(campName, lootLines, casualties) {
  const modal = document.getElementById('modal-raid-report');
  const msg = document.getElementById('raid-report-msg');
  const list = document.getElementById('raid-report-loot');
  if (!modal || !msg || !list) return;

  msg.textContent = `Your soldiers scavenged ${campName} and got the following loot:`;
  list.innerHTML = lootLines.length > 0
    ? lootLines.map(line => `<div class="raid-loot-item">✨ ${line}</div>`).join('')
    : `<div class="raid-loot-item">No usable supplies remained in the ruins.</div>`;

  if (casualties > 0) {
    list.innerHTML += `<div class="raid-loot-item" style="color:#f87171;margin-top:6px;">💀 Casualties: ${casualties} Soldier(s) fell in battle.</div>`;
  }

  modal.classList.remove('hidden');
}

// ==========================================
// ALLIED NEIGHBOR KINGDOM INSPECT POPUP
// ==========================================
function openNeighborKingdomPopup(neighbor) {
  if (!neighbor) return;
  const wallName = (WALL_TIERS[neighbor.wall_index] || WALL_TIERS[0]).name;
  addLog(
    `🏰 Allied Kingdom "${neighbor.name}" — Day ${neighbor.day} | ${wallName} | Pop: ${neighbor.pop} | Soldiers: ${neighbor.soldiers} | Towers: ${neighbor.towers} (${neighbor.is_night ? '🌙 Night' : '☀️ Day'})`,
    'good'
  );
}
