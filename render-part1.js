const canvas = document.getElementById("world-canvas") || document.getElementById("gameCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

window.selectedCampId = window.selectedCampId || null;
window.campHitboxes = window.campHitboxes || [];
window.neighborHitboxes = window.neighborHitboxes || [];
window.buildingHitboxes = window.buildingHitboxes || [];

let visualAgents = [];
let visualZombies = [];
let visualParticles = [];
let visualPopups = [];
let merchantVisual = null;
let spriteCache = {};

function buildLocalSprites() {
  if (Object.keys(spriteCache).length > 0) return;
  const make = (w, h, drawFn) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    drawFn(g);
    return c;
  };

  spriteCache.civilian = make(12, 16, (g) => {
    g.fillStyle = "#f1c27d"; g.fillRect(4, 1, 4, 4);
    g.fillStyle = "#4a3525"; g.fillRect(4, 0, 4, 2);
    g.fillStyle = "#3b82f6"; g.fillRect(3, 5, 6, 6);
    g.fillStyle = "#1e3a8a"; g.fillRect(3, 11, 2, 5); g.fillRect(7, 11, 2, 5);
  });

  spriteCache.baby = make(10, 12, (g) => {
    g.fillStyle = "#f1c27d"; g.fillRect(3, 1, 4, 3);
    g.fillStyle = "#fbcfe8"; g.fillRect(2, 4, 6, 5);
    g.fillStyle = "#f1c27d"; g.fillRect(3, 9, 2, 3); g.fillRect(5, 9, 2, 3);
  });

  spriteCache.soldier = make(14, 18, (g) => {
    g.fillStyle = "#94a3b8"; g.fillRect(4, 0, 6, 3);
    g.fillStyle = "#f1c27d"; g.fillRect(5, 3, 4, 3);
    g.fillStyle = "#475569"; g.fillRect(3, 6, 8, 7);
    g.fillStyle = "#1e293b"; g.fillRect(4, 13, 2, 5); g.fillRect(8, 13, 2, 5);
    g.fillStyle = "#e2e8f0"; g.fillRect(11, 3, 2, 10);
    g.fillStyle = "#f59e0b"; g.fillRect(10, 11, 4, 2);
  });

  spriteCache.zombie = make(12, 16, (g) => {
    g.fillStyle = "#4ade80"; g.fillRect(4, 1, 4, 4);
    g.fillStyle = "#dc2626"; g.fillRect(5, 2, 1, 1); g.fillRect(7, 2, 1, 1);
    g.fillStyle = "#3f6212"; g.fillRect(3, 5, 6, 6);
    g.fillStyle = "#4ade80"; g.fillRect(1, 6, 2, 4); g.fillRect(9, 6, 2, 4);
    g.fillStyle = "#14532d"; g.fillRect(3, 11, 2, 5); g.fillRect(7, 11, 2, 5);
  });

  spriteCache.boss = make(24, 30, (g) => {
    g.fillStyle = "#7f1d1d"; g.fillRect(6, 2, 12, 7);
    g.fillStyle = "#facc15"; g.fillRect(8, 4, 2, 2); g.fillRect(14, 4, 2, 2);
    g.fillStyle = "#450a0a"; g.fillRect(4, 9, 16, 13);
    g.fillStyle = "#991b1b"; g.fillRect(1, 10, 3, 10); g.fillRect(20, 10, 3, 10);
    g.fillStyle = "#1c1917"; g.fillRect(6, 22, 4, 8); g.fillRect(14, 22, 4, 8);
  });

  spriteCache.merchant = make(14, 18, (g) => {
    g.fillStyle = "#7c2d12"; g.fillRect(3, 0, 8, 3);
    g.fillStyle = "#f1c27d"; g.fillRect(5, 3, 4, 3);
    g.fillStyle = "#b45309"; g.fillRect(3, 6, 8, 7);
    g.fillStyle = "#facc15"; g.fillRect(6, 6, 2, 7);
    g.fillStyle = "#451a03"; g.fillRect(4, 13, 2, 5); g.fillRect(8, 13, 2, 5);
  });
}

function getCameraZoom() {
  const scopeLvl = (game.levels && game.levels.telescope) || 1;
  const wallIdx = (game.levels && game.levels.wall) || 0;
  const scopeInfo = typeof getTelescopeTierInfo === "function"
    ? getTelescopeTierInfo(scopeLvl)
    : { zoom: Math.max(0.28, 1.0 - (scopeLvl - 1) * 0.14) };
  const wallFactor = 1 / (1 + wallIdx * 0.08);
  return Math.max(0.22, scopeInfo.zoom * wallFactor);
}

function getWallBounds() {
  const wallIdx = (game.levels && game.levels.wall) || 0;
  const baseHalfW = 240 + wallIdx * 48;
  const baseHalfH = 185 + wallIdx * 38;
  return {
    left: -baseHalfW,
    right: baseHalfW,
    top: -baseHalfH,
    bottom: baseHalfH,
    width: baseHalfW * 2,
    height: baseHalfH * 2,
    halfW: baseHalfW,
    halfH: baseHalfH
  };
}

function getBuildingPositions() {
  const wb = getWallBounds();
  const pad = 42;
  const list = [];

  // Central Campfire
  list.push({ id: "campfire", type: "campfire", label: "Campfire", x: 0, y: 0, w: 32, h: 32 });

  // Corner & Edge Work Stations (spread cleanly as wall expands)
  list.push({ id: "lumber", type: "lumber", label: "Lumber Camp", x: wb.left + pad + 18, y: wb.top + pad + 14, w: 36, h: 30 });
  list.push({ id: "mine", type: "mine", label: "Deep Mine", x: wb.right - pad - 18, y: wb.top + pad + 14, w: 38, h: 30 });
  list.push({ id: "butcher", type: "butcher", label: "Butcher", x: wb.left + pad + 18, y: wb.bottom - pad - 14, w: 34, h: 28 });
  list.push({ id: "kitchen", type: "kitchen", label: "Kitchen", x: wb.right - pad - 18, y: wb.bottom - pad - 14, w: 34, h: 28 });
  list.push({ id: "camp", type: "camp", label: "Barracks", x: 0, y: wb.bottom - pad - 10, w: 40, h: 30 });
  list.push({ id: "smith", type: "smith", label: "Blacksmith", x: wb.left + pad + 18, y: 0, w: 36, h: 30 });

  // North Lane Support Structures
  const northY = wb.top + pad + 16;
  if ((game.levels.telescope || 0) > 0) {
    list.push({ id: "telescope", type: "telescope", label: `Telescope Lv.${game.levels.telescope}`, x: -55, y: northY, w: 28, h: 28 });
  }
  if ((game.levels.hospital || 0) > 0) {
    list.push({ id: "hospital", type: "hospital", label: "Hospital", x: 0, y: northY, w: 36, h: 28 });
  }
  if ((game.levels.reactor || 0) > 0) {
    list.push({ id: "reactor", type: "reactor", label: "Reactor", x: 55, y: northY, w: 36, h: 30 });
  }

  // Copper Shrines along East Lane
  const shrineCount = game.buildings.shrines || 0;
  for (let i = 0; i < shrineCount; i++) {
    const sy = -65 + i * 34;
    list.push({ id: `shrine_${i}`, type: "shrine", label: "Copper Shrine", x: wb.right - pad - 18, y: sy, w: 24, h: 24 });
  }

  // Watchtowers on Wall Corners
  const towerCount = game.buildings.towers || 0;
  const towerSpots = [
    { x: wb.left, y: wb.top },
    { x: wb.right, y: wb.top },
    { x: wb.left, y: wb.bottom },
    { x: wb.right, y: wb.bottom },
    { x: 0, y: wb.top },
    { x: 0, y: wb.bottom },
    { x: wb.left, y: 0 },
    { x: wb.right, y: 0 }
  ];
  for (let i = 0; i < Math.min(towerCount, towerSpots.length); i++) {
    list.push({ id: `tower_${i}`, type: "tower", label: "Watchtower", x: towerSpots[i].x, y: towerSpots[i].y, w: 26, h: 32 });
  }

  // Homes arranged in an expanding non-overlapping courtyard grid
  const homeCount = game.buildings.homes || 0;
  const cols = Math.max(3, Math.floor((wb.width - 170) / 46));
  const startX = -((cols - 1) * 46) / 2;
  let placed = 0;
  let row = 0;
  while (placed < homeCount) {
    const yOffset = (row % 2 === 0 ? -1 : 1) * (46 + Math.floor(row / 2) * 42);
    if (Math.abs(yOffset) > wb.halfH - 68) break;
    for (let c = 0; c < cols && placed < homeCount; c++) {
      const hx = startX + c * 46;
      if (Math.abs(hx) < 34 && Math.abs(yOffset) < 34) continue;
      list.push({ id: `home_${placed}`, type: "home", label: "Home", x: hx, y: yOffset, w: 30, h: 26 });
      placed++;
    }
    row++;
  }

  return list;
}

function getNeighborWorldPos(index, total) {
  const wb = getWallBounds();
  const radiusX = wb.halfW + 360 + Math.floor(index / 6) * 240;
  const radiusY = wb.halfH + 290 + Math.floor(index / 6) * 200;
  const angle = (index / Math.max(1, total)) * Math.PI * 2 + 0.45;
  return {
    x: Math.cos(angle) * radiusX,
    y: Math.sin(angle) * radiusY
  };
}

function spawnParticle(x, y, color, text = null) {
  visualParticles.push({
    x,
    y,
    vx: (Math.random() - 0.5) * 28,
    vy: -18 - Math.random() * 20,
    life: 0.9,
    color,
    text
  });
}

function syncVisualAgents(dt) {
  buildLocalSprites();
  const wb = getWallBounds();
  const buildings = getBuildingPositions();
  const bMap = {};
  buildings.forEach((b) => { bMap[b.type] = b; });

  const totalAdults = Math.max(0, Math.floor(game.population || 0));
  const babies = Math.max(0, Math.floor(game.babies || 0));
  const soldiers = Math.max(0, Math.floor(game.soldiers || 0));
  const civCount = Math.max(0, totalAdults - soldiers);

  const desired = [];
  // Build worker assignments
  const roles = [];
  const pushRole = (role, count) => {
    for (let i = 0; i < count; i++) roles.push(role);
  };
  pushRole("lumber", game.workers.lumber || 0);
  pushRole("mine", game.workers.mine || 0);
  pushRole("butcher", game.workers.butcher || 0);
  pushRole("kitchen", game.workers.kitchen || 0);
  pushRole("smith", game.workers.smith || 0);
  pushRole("shrine", game.workers.shrine || 0);
  pushRole("hospital", game.workers.hospital || 0);

  for (let i = 0; i < civCount; i++) {
    desired.push({ kind: "civilian", role: roles[i] || "idle", idx: i });
  }
  for (let i = 0; i < babies; i++) {
    desired.push({ kind: "baby", role: "baby", idx: i });
  }
  for (let i = 0; i < soldiers; i++) {
    desired.push({ kind: "soldier", role: "soldier", idx: i });
  }

  while (visualAgents.length < desired.length) {
    visualAgents.push({
      x: (Math.random() - 0.5) * 80,
      y: (Math.random() - 0.5) * 80,
      tx: 0,
      ty: 0,
      timer: Math.random() * 2,
      kind: "civilian",
      role: "idle"
    });
  }
  if (visualAgents.length > desired.length) {
    visualAgents.length = desired.length;
  }

  const activeRaid = game.activeCampRaid;

  for (let i = 0; i < visualAgents.length; i++) {
    const a = visualAgents[i];
    const d = desired[i];
    a.kind = d.kind;
    a.role = d.role;
    a.timer -= dt;

    if (a.kind === "soldier" && activeRaid && activeRaid.camp) {
      // March to camp and fight zombies on the map
      const c = activeRaid.camp;
      const angle = (d.idx / Math.max(1, soldiers)) * Math.PI * 2;
      const offsetR = activeRaid.phase === "fighting" ? 18 + Math.sin(performance.now() * 0.012 + d.idx) * 8 : 22;
      a.tx = c.x + Math.cos(angle) * offsetR;
      a.ty = c.y + Math.sin(angle) * offsetR;
    } else if (a.kind === "soldier") {
      // Patrol inside or along the wall perimeter
      if (a.timer <= 0) {
        a.timer = 2.2 + Math.random() * 2.5;
        const side = d.idx % 4;
        if (side === 0) { a.tx = (Math.random() - 0.5) * (wb.width - 40); a.ty = wb.top + 18; }
        else if (side === 1) { a.tx = (Math.random() - 0.5) * (wb.width - 40); a.ty = wb.bottom - 18; }
        else if (side === 2) { a.tx = wb.left + 18; a.ty = (Math.random() - 0.5) * (wb.height - 40); }
        else { a.tx = wb.right - 18; a.ty = (Math.random() - 0.5) * (wb.height - 40); }
      }
    } else if (game.isNight) {
      // Civilians shelter near campfire at night
      if (a.timer <= 0) {
        a.timer = 1.8 + Math.random() * 2;
        const ang = Math.random() * Math.PI * 2;
        const rad = 20 + Math.random() * 48;
        a.tx = Math.cos(ang) * rad;
        a.ty = Math.sin(ang) * rad;
      }
    } else if (bMap[a.role]) {
      const targetB = bMap[a.role];
      if (a.timer <= 0) {
        a.timer = 1.5 + Math.random() * 2;
        a.tx = targetB.x + (Math.random() - 0.5) * 24;
        a.ty = targetB.y + (Math.random() - 0.5) * 20;
      }
    } else if (a.timer <= 0) {
      a.timer = 2.0 + Math.random() * 3.0;
      a.tx = (Math.random() - 0.5) * (wb.width - 70);
      a.ty = (Math.random() - 0.5) * (wb.height - 70);
    }

    const dx = a.tx - a.x;
    const dy = a.ty - a.y;
    const dist = Math.hypot(dx, dy);
    const speed = a.kind === "soldier" && activeRaid ? 115 : (a.kind === "soldier" ? 55 : 38);
    if (dist > 2) {
      a.x += (dx / dist) * Math.min(dist, speed * dt);
      a.y += (dy / dist) * Math.min(dist, speed * dt);
    }
  }

  // Update particles
  for (let i = visualParticles.length - 1; i >= 0; i--) {
    const p = visualParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) visualParticles.splice(i, 1);
  }
}
