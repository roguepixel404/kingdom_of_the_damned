// render-part1.js - Canvas setup, 16-bit sprites, wall space expansion, combat FX & agent pathing
const canvas = document.getElementById("kingdom-canvas");
const ctx = canvas ? canvas.getContext("2d") : null;

let visualCivs = [];
let visualBabies = [];
let visualSoldiers = [];
let visualZombies = [];
let visualProjectiles = [];
let visualSlashes = [];
let floatingNumbers = [];
let canvasHitboxes = [];
let localSpriteCache = null;

function buildLocalSprites() {
  if (localSpriteCache) return localSpriteCache;
  const cache = {};

  function makeSprite(drawFn) {
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 16;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    drawFn(g);
    return c;
  }

  function drawHumanBase(g, shirtColor, hatColor, toolType, frame) {
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(4, 14, 8, 2);
    g.fillStyle = "#2b1d14";
    if (frame === 0) {
      g.fillRect(5, 11, 2, 4);
      g.fillRect(9, 11, 2, 4);
    } else {
      g.fillRect(4, 11, 2, 3);
      g.fillRect(10, 12, 2, 3);
    }
    g.fillStyle = shirtColor;
    g.fillRect(5, 6, 6, 5);
    g.fillStyle = "#f2c6a0";
    g.fillRect(6, 2, 4, 4);
    g.fillStyle = "#1b1410";
    g.fillRect(8, 3, 1, 1);
    g.fillStyle = hatColor || "#4a2e1b";
    g.fillRect(5, 1, 6, 2);

    const swing = frame === 1 ? -1 : 0;
    if (toolType === "axe") {
      g.fillStyle = "#8a5a36";
      g.fillRect(11, 5 + swing, 1, 6);
      g.fillStyle = "#cfd8dc";
      g.fillRect(12, 4 + swing, 2, 3);
    } else if (toolType === "pickaxe") {
      g.fillStyle = "#8a5a36";
      g.fillRect(11, 5 + swing, 1, 6);
      g.fillStyle = "#64b5f6";
      g.fillRect(10, 4 + swing, 4, 1);
    } else if (toolType === "cleaver") {
      g.fillStyle = "#e0e0e0";
      g.fillRect(11, 5 + swing, 3, 3);
    } else if (toolType === "ladle") {
      g.fillStyle = "#d7ccc8";
      g.fillRect(11, 4 + swing, 1, 6);
      g.fillStyle = "#ffd54f";
      g.fillRect(11, 3 + swing, 2, 2);
    } else if (toolType === "wood_sword") {
      g.fillStyle = "#a1887f";
      g.fillRect(11, 3 + swing, 2, 7);
    } else if (toolType === "hammer") {
      g.fillStyle = "#8a5a36";
      g.fillRect(11, 5 + swing, 1, 6);
      g.fillStyle = "#90a4ae";
      g.fillRect(10, 3 + swing, 4, 3);
    }
  }

  const roles = [
    ["idle", "#d7ccc8", "#5d4037", null],
    ["lumberjack", "#43a047", "#2e7d32", "axe"],
    ["mine", "#1e88e5", "#fdd835", "pickaxe"],
    ["butcher", "#e53935", "#ffffff", "cleaver"],
    ["kitchen", "#ffb300", "#ffffff", "ladle"],
    ["camp", "#8e24aa", "#4a148c", "wood_sword"],
    ["smith", "#fb8c00", "#37474f", "hammer"]
  ];

  roles.forEach(([role, shirt, hat, tool]) => {
    cache[`${role}_0`] = makeSprite((g) => drawHumanBase(g, shirt, hat, tool, 0));
    cache[`${role}_1`] = makeSprite((g) => drawHumanBase(g, shirt, hat, tool, 1));
  });

  cache.baby_0 = makeSprite((g) => {
    g.fillStyle = "#f48fb1";
    g.fillRect(5, 9, 6, 5);
    g.fillStyle = "#f2c6a0";
    g.fillRect(6, 6, 4, 3);
    g.fillStyle = "#1b1410";
    g.fillRect(7, 7, 1, 1);
    g.fillRect(9, 7, 1, 1);
  });
  cache.baby_1 = cache.baby_0;

  const armorColors = ["#90a4ae", "#8d6e63", "#cfd8dc", "#4dd0e1", "#76ff03"];
  armorColors.forEach((col, tier) => {
    [0, 1].forEach((frame) => {
      cache[`soldier_${tier}_${frame}`] = makeSprite((g) => {
        g.fillStyle = "rgba(0,0,0,0.4)";
        g.fillRect(4, 14, 8, 2);
        g.fillStyle = "#263238";
        g.fillRect(frame === 0 ? 5 : 4, 11, 2, 4);
        g.fillRect(frame === 0 ? 9 : 10, 11, 2, 4);
        g.fillStyle = col;
        g.fillRect(5, 6, 6, 5);
        g.fillStyle = "#f2c6a0";
        g.fillRect(6, 3, 4, 3);
        g.fillStyle = col;
        g.fillRect(5, 1, 6, 2);
        g.fillStyle = "#ffd54f";
        g.fillRect(3, 6, 2, 5);
        g.fillStyle = "#eceff1";
        g.fillRect(12, 3 - frame, 2, 8);
      });
    });
  });

  [0, 1].forEach((frame) => {
    cache[`zombie_${frame}`] = makeSprite((g) => {
      g.fillStyle = "rgba(0,0,0,0.4)";
      g.fillRect(4, 14, 8, 2);
      g.fillStyle = "#2e3b2c";
      g.fillRect(frame === 0 ? 5 : 4, 11, 2, 4);
      g.fillRect(frame === 0 ? 9 : 10, 11, 2, 4);
      g.fillStyle = "#4a5d4e";
      g.fillRect(5, 6, 6, 5);
      g.fillStyle = "#689f38";
      g.fillRect(6, 2, 4, 4);
      g.fillRect(10, 6 + frame, 4, 2);
      g.fillStyle = "#ff1744";
      g.fillRect(8, 3, 1, 1);
    });
  });

  cache.boss = makeSprite((g) => {
    g.fillStyle = "rgba(0,0,0,0.5)";
    g.fillRect(2, 14, 12, 2);
    g.fillStyle = "#311b92";
    g.fillRect(3, 5, 10, 9);
    g.fillStyle = "#558b2f";
    g.fillRect(5, 2, 6, 4);
    g.fillStyle = "#ffd600";
    g.fillRect(5, 0, 6, 2);
    g.fillStyle = "#ff1744";
    g.fillRect(6, 3, 1, 1);
    g.fillRect(9, 3, 1, 1);
    g.fillStyle = "#b388ff";
    g.fillRect(13, 3, 2, 10);
  });

  cache.merchant = makeSprite((g) => {
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(4, 14, 8, 2);
    g.fillStyle = "#6a1b9a";
    g.fillRect(4, 5, 8, 10);
    g.fillStyle = "#ffb300";
    g.fillRect(5, 1, 6, 4);
    g.fillStyle = "#f2c6a0";
    g.fillRect(6, 3, 4, 2);
    g.fillStyle = "#8d6e63";
    g.fillRect(13, 3, 1, 12);
    g.fillStyle = "#ffee58";
    g.fillRect(12, 2, 3, 3);
  });

  localSpriteCache = cache;
  return cache;
}

// =========================================================
// WALL EXPANSION & CAMERA ZOOM MATH
// =========================================================
function getCameraZoom() {
  if (!game) return 1.0;
  const wallTier = game.wallIndex || 0;
  const teleLvl = game.telescopeLevel || 0;
  const wallZoom = 1.0 - wallTier * 0.045;
  const teleZoom = 1.0 - teleLvl * 0.115;
  return Math.max(0.42, wallZoom * teleZoom);
}

function getWallBounds(W, H) {
  const zoom = getCameraZoom();
  const wallTier = game ? (game.wallIndex || 0) : 0;
  // Each wall upgrade genuinely expands the courtyard footprint (+6% per tier)
  const baseFrac = 0.64 + wallTier * 0.06;
  const effFrac = Math.min(0.88, baseFrac * Math.max(0.56, zoom));
  const ww = W * effFrac;
  const wh = H * effFrac;
  const wx = (W - ww) * 0.5;
  const wy = (H - wh) * 0.5;
  return { wx, wy, ww, wh, zoom, wallTier };
}

function getCampWorldCoords(camp, W, H) {
  const { ww, wh } = getWallBounds(W, H);
  const minRadX = ww * 0.5 + 56;
  const minRadY = wh * 0.5 + 48;
  const extraTier = (camp.tier || 1) * 18;
  const campX = Math.max(46, Math.min(W - 46, W * 0.5 + Math.cos(camp.angle) * (minRadX + extraTier)));
  const campY = Math.max(42, Math.min(H - 42, H * 0.5 + Math.sin(camp.angle) * (minRadY + extraTier)));
  return { campX, campY };
}

function getPerimeterPoint(t, wx, wy, ww, wh, offsetOut) {
  const x0 = wx - offsetOut;
  const y0 = wy - offsetOut;
  const w = ww + offsetOut * 2;
  const h = wh + offsetOut * 2;
  const perim = 2 * (w + h);
  let d = (((t % 1) + 1) % 1) * perim;
  if (d < w) return { x: x0 + d, y: y0, dir: 1 };
  d -= w;
  if (d < h) return { x: x0 + w, y: y0 + d, dir: 1 };
  d -= h;
  if (d < w) return { x: x0 + w - d, y: y0 + h, dir: -1 };
  d -= w;
  return { x: x0, y: y0 + h - d, dir: -1 };
}

function spawnCampRaidSlash(tx, ty, dmg, isPlayerHit) {
  visualSlashes.push({ x: tx + (Math.random() - 0.5) * 18, y: ty + (Math.random() - 0.5) * 14, life: 0.3, maxLife: 0.3 });
  floatingNumbers.push({
    x: tx + (Math.random() - 0.5) * 20,
    y: ty - 16,
    text: `-${Math.max(1, Math.round(dmg))}`,
    color: isPlayerHit ? "#4dd0e1" : "#ff5252",
    life: 0.9
  });
}

function spawnCombatVisuals(towerDps, soldierDps) {
  if (!canvas || !game || !game.isNight) return;
  const W = canvas.width || 900;
  const H = canvas.height || 620;
  const { wx, wy, ww, wh } = getWallBounds(W, H);

  const target = visualZombies.length > 0
    ? visualZombies[Math.floor(Math.random() * visualZombies.length)]
    : { x: 0.5, y: 0.08 };

  const tx = target.x * W;
  const ty = target.y * H;

  if (towerDps > 0 && game.towers > 0) {
    const corners = [
      [wx, wy],
      [wx + ww, wy],
      [wx, wy + wh],
      [wx + ww, wy + wh]
    ];
    const [sx, sy] = corners[Math.floor(Math.random() * Math.min(4, game.towers))];
    visualProjectiles.push({ x: sx, y: sy, tx, ty, life: 0.35, maxLife: 0.35 });
    floatingNumbers.push({
      x: tx + (Math.random() - 0.5) * 16,
      y: ty - 14,
      text: `-${Math.max(1, Math.round(towerDps * 0.75))}`,
      color: "#ffd54f",
      life: 0.85
    });
  }

  if (soldierDps > 0 && visualSoldiers.length > 0) {
    const s = visualSoldiers[Math.floor(Math.random() * visualSoldiers.length)];
    visualSlashes.push({ x: s.x * W, y: s.y * H, life: 0.28, maxLife: 0.28 });
    floatingNumbers.push({
      x: tx + (Math.random() - 0.5) * 18,
      y: ty - 22,
      text: `-${Math.max(1, Math.round(soldierDps * 0.75))}`,
      color: "#4dd0e1",
      life: 0.85
    });
  }
}

function syncVisualAgents(dt) {
  if (!game) return;
  const simDt = isPaused ? 0 : dt * gameSpeed;
  const W = canvas && canvas.width ? canvas.width : 900;
  const H = canvas && canvas.height ? canvas.height : 620;
  const { wx, wy, ww, wh } = getWallBounds(W, H);

  while (visualCivs.length < game.civilians) {
    visualCivs.push({ x: 0.5, y: 0.5, role: "idle", phase: Math.random() * 6, dir: 1, sheltered: false });
  }
  while (visualCivs.length > game.civilians) visualCivs.pop();

  const roles = [];
  ["lumberjack", "mine", "butcher", "kitchen", "camp", "smith"].forEach((r) => {
    for (let i = 0; i < (game.workers[r] || 0); i++) roles.push(r);
  });
  while (roles.length < visualCivs.length) roles.push("idle");

  const stationTargets = {
    idle: { x: 0.5, y: (wy + wh * 0.54) / H },
    lumberjack: { x: (wx + ww * 0.13) / W, y: (wy + wh * 0.18) / H },
    mine: { x: (wx + ww * 0.87) / W, y: (wy + wh * 0.18) / H },
    butcher: { x: (wx + ww * 0.13) / W, y: (wy + wh * 0.82) / H },
    kitchen: { x: (wx + ww * 0.87) / W, y: (wy + wh * 0.82) / H },
    camp: { x: (wx + ww * 0.34) / W, y: (wy + wh * 0.85) / H },
    smith: { x: (wx + ww * 0.66) / W, y: (wy + wh * 0.85) / H }
  };

  visualCivs.forEach((c, i) => {
    c.role = roles[i];
    c.phase += simDt * 4;
    let tx, ty;
    if (game.isNight) {
      const homeIdx = i % Math.max(1, game.homes);
      const cols = Math.min(5, 3 + (game.wallIndex || 0));
      const col = homeIdx % cols;
      const row = Math.floor(homeIdx / cols);
      tx = (wx + ww * 0.5 + (col - (cols - 1) * 0.5) * (ww * 0.13)) / W;
      ty = (wy + wh * 0.36 + row * (wh * 0.12)) / H;
      c.sheltered = Math.hypot(tx - c.x, ty - c.y) < 0.025;
    } else {
      c.sheltered = false;
      const t = stationTargets[c.role] || stationTargets.idle;
      tx = t.x + Math.cos(c.phase * 0.5 + i) * 0.012;
      ty = t.y + Math.sin(c.phase * 0.4 + i) * 0.012;
    }
    const dx = tx - c.x;
    if (Math.abs(dx) > 0.001) c.dir = dx >= 0 ? 1 : -1;
    c.x += dx * Math.min(1, simDt * 2.5);
    c.y += (ty - c.y) * Math.min(1, simDt * 2.5);
  });

  while (visualBabies.length < game.babies) visualBabies.push({ phase: Math.random() * 6, x: 0.5, y: 0.28 });
  while (visualBabies.length > game.babies) visualBabies.pop();
  visualBabies.forEach((b, i) => {
    b.phase += simDt * 2.5;
    b.x = 0.5 + Math.cos(b.phase + i) * 0.018;
    b.y = (wy + wh * 0.13) / H + Math.sin(b.phase + i) * 0.01;
  });

  // Soldiers: patrol perimeter OR march to active camp raid
  while (visualSoldiers.length < game.soldiers) {
    visualSoldiers.push({ t: Math.random(), dir: 1, x: 0.5, y: (wy - 16) / H });
  }
  while (visualSoldiers.length > game.soldiers) visualSoldiers.pop();

  const raid = game.activeRaid;
  const targetCamp = raid ? (game.abandonedCamps || []).find((c) => c.id === raid.campId) : null;

  if (raid && targetCamp && !game.isNight && visualSoldiers.length > 0) {
    const { campX, campY } = getCampWorldCoords(targetCamp, W, H);
    const goalX = campX / W;
    const goalY = (campY + 10) / H;
    let arrivedCount = 0;

    visualSoldiers.forEach((s, idx) => {
      const spreadAngle = (idx / Math.max(1, visualSoldiers.length)) * Math.PI * 2;
      const tx = goalX + Math.cos(spreadAngle) * 0.022;
      const ty = goalY + Math.sin(spreadAngle) * 0.018;
      const dx = tx - s.x;
      const dy = ty - s.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.014) {
        s.dir = dx >= 0 ? 1 : -1;
        const step = Math.min(dist, simDt * 0.16);
        s.x += (dx / dist) * step;
        s.y += (dy / dist) * step;
      } else {
        s.dir = campX >= s.x * W ? 1 : -1;
        arrivedCount++;
      }
    });

    if (raid.phase === "marching" && arrivedCount >= Math.max(1, Math.ceil(visualSoldiers.length * 0.7))) {
      raid.phase = "fighting";
      raid.combatTick = 0;
      game.lastLog = `⚔ Soldiers reached ${targetCamp.name} and engaged the zombies!`;
    }
  } else {
    visualSoldiers.forEach((s, idx) => {
      const baseT = (idx / Math.max(1, visualSoldiers.length)) + performance.now() * 0.000035;
      const pt = getPerimeterPoint(baseT, wx, wy, ww, wh, 16);
      const tx = pt.x / W;
      const ty = pt.y / H;
      const dx = tx - s.x;
      const dy = ty - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.04) {
        s.dir = dx >= 0 ? 1 : -1;
        s.x += (dx / dist) * Math.min(dist, simDt * 0.22);
        s.y += (dy / dist) * Math.min(dist, simDt * 0.22);
      } else {
        s.x = tx;
        s.y = ty;
        s.dir = pt.dir;
      }
    });
  }

  const desiredZ = game.isNight ? Math.min(35, Math.ceil(game.nightZombieHp / 15)) : 0;
  while (visualZombies.length < desiredZ) {
    const side = Math.floor(Math.random() * 4);
    visualZombies.push({
      x: side === 2 ? 0.02 : side === 3 ? 0.98 : 0.1 + Math.random() * 0.8,
      y: side === 0 ? 0.02 : side === 1 ? 0.98 : 0.1 + Math.random() * 0.8,
      wobble: Math.random() * 6,
      dir: 1
    });
  }
  while (visualZombies.length > desiredZ) visualZombies.pop();

  const marginOut = game.wallHp > 0 ? 28 : 0;
  const minX = Math.max(0.02, (wx - marginOut) / W);
  const maxX = Math.min(0.98, (wx + ww + marginOut) / W);
  const minY = Math.max(0.02, (wy - marginOut) / H);
  const maxY = Math.min(0.98, (wy + wh + marginOut) / H);

  visualZombies.forEach((z) => {
    z.wobble += simDt * 6;
    const tx = z.x < minX ? minX : z.x > maxX ? maxX : z.x;
    const ty = z.y < minY ? minY : z.y > maxY ? maxY : z.y;
    const dx = tx - z.x;
    const dy = ty - z.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.004) {
      z.dir = dx >= 0 ? 1 : -1;
      z.x += (dx / d) * simDt * 0.055;
      z.y += (dy / d) * simDt * 0.055;
    }
  });

  for (let i = visualProjectiles.length - 1; i >= 0; i--) {
    visualProjectiles[i].life -= simDt;
    if (visualProjectiles[i].life <= 0) visualProjectiles.splice(i, 1);
  }
  for (let i = visualSlashes.length - 1; i >= 0; i--) {
    visualSlashes[i].life -= simDt;
    if (visualSlashes[i].life <= 0) visualSlashes.splice(i, 1);
  }
  for (let i = floatingNumbers.length - 1; i >= 0; i--) {
    floatingNumbers[i].life -= simDt;
    floatingNumbers[i].y -= simDt * 24;
    if (floatingNumbers[i].life <= 0) floatingNumbers.splice(i, 1);
  }
}
