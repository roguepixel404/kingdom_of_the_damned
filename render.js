// render.js - Kingdom renderer with Telescope zoom-out, Abandoned Camps, 16-bit sprites & combat FX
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

function getCameraZoom() {
  if (!game) return 1.0;
  const wallFactor = 1.0 - (game.wallIndex || 0) * 0.04;
  const teleLvl = game.telescopeLevel || 0;
  const teleFactor = 1.0 - teleLvl * 0.125;
  return Math.max(0.42, wallFactor * teleFactor);
}

function getWallBounds(W, H) {
  const zoom = getCameraZoom();
  const baseFrac = (0.72 + (game ? (game.wallIndex || 0) * 0.03 : 0)) * zoom;
  const ww = W * Math.min(0.86, baseFrac);
  const wh = H * Math.min(0.84, baseFrac);
  const wx = (W - ww) * 0.5;
  const wy = (H - wh) * 0.5;
  return { wx, wy, ww, wh, zoom };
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
    lumberjack: { x: (wx + ww * 0.18) / W, y: (wy + wh * 0.24) / H },
    mine: { x: (wx + ww * 0.82) / W, y: (wy + wh * 0.24) / H },
    butcher: { x: (wx + ww * 0.18) / W, y: (wy + wh * 0.76) / H },
    kitchen: { x: (wx + ww * 0.82) / W, y: (wy + wh * 0.76) / H },
    camp: { x: (wx + ww * 0.36) / W, y: (wy + wh * 0.80) / H },
    smith: { x: (wx + ww * 0.64) / W, y: (wy + wh * 0.80) / H }
  };

  visualCivs.forEach((c, i) => {
    c.role = roles[i];
    c.phase += simDt * 4;
    let tx, ty;
    if (game.isNight) {
      const homeIdx = i % Math.max(1, game.homes);
      const col = homeIdx % 4;
      const row = Math.floor(homeIdx / 4);
      tx = (wx + ww * 0.5 + (col - 1.5) * (ww * 0.16)) / W;
      ty = (wy + wh * 0.42 + row * (wh * 0.15)) / H;
      c.sheltered = Math.hypot(tx - c.x, ty - c.y) < 0.025;
    } else {
      c.sheltered = false;
      const t = stationTargets[c.role] || stationTargets.idle;
      tx = t.x + Math.cos(c.phase * 0.5 + i) * 0.015;
      ty = t.y + Math.sin(c.phase * 0.4 + i) * 0.015;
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
    b.x = 0.5 + Math.cos(b.phase + i) * 0.02;
    b.y = (wy + wh * 0.14) / H + Math.sin(b.phase + i) * 0.012;
  });

  while (visualSoldiers.length < game.soldiers) visualSoldiers.push({ t: Math.random(), dir: 1, x: 0.5, y: 0.1 });
  while (visualSoldiers.length > game.soldiers) visualSoldiers.pop();
  visualSoldiers.forEach((s, idx) => {
    const baseT = (idx / Math.max(1, visualSoldiers.length)) + performance.now() * 0.000035;
    const pt = getPerimeterPoint(baseT, wx, wy, ww, wh, 16);
    s.x = pt.x / W;
    s.y = pt.y / H;
    s.dir = pt.dir;
  });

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

function drawSpriteScaled(img, cx, cy, size, flipX) {
  if (!img || !ctx) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(cx, cy);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function drawHpBarAbove(cx, cy, hp, maxHp, barW, fillColor) {
  if (!ctx || maxHp <= 0) return;
  const pct = Math.max(0, Math.min(1, hp / maxHp));
  const x = cx - barW / 2;
  const y = cy;
  ctx.fillStyle = "rgba(10, 8, 14, 0.85)";
  ctx.fillRect(x - 1, y - 1, barW + 2, 5);
  ctx.fillStyle = fillColor;
  ctx.fillRect(x, y, barW * pct, 3);
}

function drawBuilding(x, y, w, h, roofColor, wallColor, label, active, tip, litWindows, onClick) {
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.fillRect(x - w / 2 + 3, y - h / 2 + 4, w, h);

  ctx.fillStyle = wallColor;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.strokeStyle = active ? "#d4af37" : "#4a3f38";
  ctx.lineWidth = active ? 2 : 1.4;
  ctx.strokeRect(x - w / 2, y - h / 2, w, h);

  ctx.fillStyle = roofColor;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 4, y - h / 2 + 2);
  ctx.lineTo(x, y - h / 2 - 11);
  ctx.lineTo(x + w / 2 + 4, y - h / 2 + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = litWindows ? "#ffd54f" : "#1c1821";
  ctx.fillRect(x - w * 0.28, y - 2, 5, 5);
  ctx.fillRect(x + w * 0.28 - 5, y - 2, 5, 5);

  ctx.fillStyle = "rgba(16, 12, 20, 0.88)";
  ctx.fillRect(x - 46, y + h / 2 + 2, 92, 14);
  ctx.fillStyle = active ? "#ffe28a" : "#c5bcc2";
  ctx.font = "bold 8.5px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + h / 2 + 12);

  if (tip || onClick) {
    canvasHitboxes.push({ x: x - w / 2 - 5, y: y - h / 2 - 12, w: w + 10, h: h + 28, tip, onClick });
  }
}

function renderKingdomCanvas() {
  if (!canvas || !ctx || !game) return;
  canvasHitboxes = [];
  const sprites = buildLocalSprites();

  const parent = canvas.parentElement;
  const r = parent ? parent.getBoundingClientRect() : { width: 900, height: 620 };
  const targetW = Math.max(480, Math.floor(r.width || 900));
  const targetH = Math.max(360, Math.floor(r.height || 620));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const W = canvas.width;
  const H = canvas.height;
  const { wx, wy, ww, wh, zoom } = getWallBounds(W, H);
  const teleLvl = game.telescopeLevel || 0;

  // Wilderness background
  ctx.fillStyle = game.isNight ? "#0f1413" : "#22261b";
  ctx.fillRect(0, 0, W, H);

  // Telescope scan radius ring in wilderness
  if (teleLvl > 0) {
    const scanRad = Math.min(W, H) * (0.36 + teleLvl * 0.045);
    ctx.strokeStyle = "rgba(100, 181, 246, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, scanRad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Abandoned Camps revealed by Telescope in outer wilderness
  if (teleLvl > 0 && Array.isArray(game.abandonedCamps)) {
    game.abandonedCamps.forEach((camp) => {
      if (camp.cleared || camp.tier > teleLvl) return;
      const campX = W * 0.5 + Math.cos(camp.angle) * (W * camp.dist);
      const campY = H * 0.5 + Math.sin(camp.angle) * (H * camp.dist);

      drawBuilding(
        campX,
        campY,
        36,
        22,
        "#6d4c41",
        "#3e2723",
        `🏕️ Camp T${camp.tier} (${camp.enemies}🧟)`,
        true,
        `<strong>${camp.name} (Tier ${camp.tier})</strong>Guarded by <b>${camp.enemies} Camp Zombies</b> (${Math.ceil(camp.enemyHp)} HP).<br/>Loot: <b>${formatCost(camp.loot)}</b>${camp.survivors > 0 ? `<br/>Stranded Survivors: <b>+${camp.survivors}</b>` : ""}<br/><em>Click during Day to send Soldiers on a raid!</em>`,
        false,
        () => {
          if (typeof raidAbandonedCamp === "function") raidAbandonedCamp(camp.id);
        }
      );

      drawHpBarAbove(campX, campY - 22, camp.enemyHp, camp.enemyMaxHp, 38, "#ff7043");

      const animF = Math.floor(performance.now() / 280) % 2;
      drawSpriteScaled(sprites[`zombie_${animF}`], campX - 22, campY + 4, 20, false);

      if (camp.survivors > 0) {
        drawSpriteScaled(sprites.idle_0, campX + 22, campY + 4, 18, true);
      }
    });
  }

  // Inner courtyard floor
  ctx.fillStyle = game.isNight ? "#19211e" : "#383b2c";
  ctx.fillRect(wx, wy, ww, wh);

  // Perimeter Wall
  const wallDef = WALL_TIERS[game.wallIndex] || WALL_TIERS[0];
  const wallColors = ["#8d5b34", "#9099a2", "#cfd8dc", "#4dd0e1", "#76ff03"];
  const wColor = wallColors[game.wallIndex] || "#8d5b34";
  ctx.strokeStyle = game.wallHp > 0 ? wColor : "#5c1d1d";
  ctx.lineWidth = Math.max(3, (7 + game.wallIndex * 1.4) * zoom);
  if (game.wallHp <= 0) ctx.setLineDash([8, 8]);
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.setLineDash([]);

  drawHpBarAbove(wx + ww * 0.5, wy - 10, game.wallHp, wallDef.maxHp, Math.max(70, 120 * zoom), wColor);

  // Corner Watchtowers
  const towerCorners = [
    [wx, wy],
    [wx + ww, wy],
    [wx, wy + wh],
    [wx + ww, wy + wh]
  ];
  towerCorners.forEach(([tx, ty], i) => {
    const sz = Math.max(16, 26 * zoom);
    if (i < game.towers) {
      ctx.fillStyle = "#d4af37";
      ctx.fillRect(tx - sz / 2, ty - sz / 2, sz, sz);
      ctx.strokeStyle = "#120e16";
      ctx.lineWidth = 2;
      ctx.strokeRect(tx - sz / 2, ty - sz / 2, sz, sz);
      canvasHitboxes.push({
        x: tx - sz / 2 - 2,
        y: ty - sz / 2 - 2,
        w: sz + 4,
        h: sz + 4,
        tip: `<strong>Watchtower #${i + 1}</strong>Fires golden arrows at zombies at night.`
      });
    } else {
      ctx.fillStyle = wColor;
      ctx.fillRect(tx - 6, ty - 6, 12, 12);
    }
  });

  // Central Campfire
  const cx = W * 0.5;
  const cy = wy + wh * 0.52;
  ctx.fillStyle = "#4e342e";
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(7, 12 * zoom), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff7043";
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(4, 6.5 * zoom) + Math.sin(performance.now() / 110) * 1.5, 0, Math.PI * 2);
  ctx.fill();

  const bw = Math.max(32, 48 * zoom);
  const bh = Math.max(18, 26 * zoom);

  // Homes
  for (let i = 0; i < game.homes; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const hx = cx + (col - 1.5) * (ww * 0.16);
    const hy = wy + wh * 0.42 + row * (wh * 0.15);
    drawBuilding(
      hx,
      hy,
      Math.max(26, 36 * zoom),
      Math.max(16, 22 * zoom),
      "#8e2430",
      "#5d4037",
      `Home #${i + 1}`,
      true,
      `<strong>Home #${i + 1}</strong>Houses 4 people & shelters civilians at night.`,
      game.isNight
    );
  }

  // Hospital
  if (game.hospitalBuilt) {
    drawBuilding(
      cx,
      wy + wh * 0.14,
      bw,
      bh,
      "#eceff1",
      "#b71c1c",
      `Hospital Lv.${game.hospitalLevel}`,
      true,
      `<strong>Kingdom Hospital</strong>Nursery for Babies (${game.babies} growing).`,
      true
    );
  }

  // Nuclear Reactor
  if (game.reactorBuilt) {
    const active = (game.reactorFuelTimer || 0) > 0;
    drawBuilding(
      cx + ww * 0.22,
      wy + wh * 0.14,
      bw,
      bh,
      active ? "#76ff03" : "#546e7a",
      "#263238",
      active ? `Reactor (${Math.ceil(game.reactorFuelTimer)}s)` : "Reactor (Empty)",
      active,
      `<strong>Nuclear Power Reactor</strong>Fueled by Uranium or Plutonium (+30% Work Speed & +50% Tower DPS).`,
      active
    );
  }

  // Telescope Tower
  if (teleLvl > 0) {
    drawBuilding(
      cx - ww * 0.22,
      wy + wh * 0.14,
      bw,
      bh,
      "#42a5f5",
      "#283593",
      `🔭 Scope Lv.${teleLvl}`,
      true,
      `<strong>Telescope Tower (Lv.${teleLvl})</strong>Zooms out camera & reveals Tier ${teleLvl} Abandoned Camps in the wilderness.`,
      true
    );
  }

  // Copper Shrines
  const shrineSpots = [
    [wx + ww * 0.14, cy],
    [wx + ww * 0.86, cy],
    [cx - ww * 0.14, wy + wh * 0.88],
    [cx + ww * 0.14, wy + wh * 0.88]
  ];
  for (let s = 0; s < (game.shrines || 0); s++) {
    const [sx, sy] = shrineSpots[s];
    drawBuilding(
      sx,
      sy,
      Math.max(24, 34 * zoom),
      Math.max(15, 20 * zoom),
      "#ff8a65",
      "#6d4c41",
      `Shrine #${s + 1}`,
      true,
      `<strong>Copper Shrine #${s + 1}</strong>Boosts Kingdom Happiness & Work Efficiency by +6%.`,
      true
    );
  }

  // Work Stations
  const stations = [
    { key: "lumberjack", x: wx + ww * 0.18, y: wy + wh * 0.24, roof: "#558b2f", wall: "#4e342e", title: `Lumberjack (${game.workers.lumberjack})` },
    { key: "mine", x: wx + ww * 0.82, y: wy + wh * 0.24, roof: "#546e7a", wall: "#37474f", title: `Mine Lv.${game.levels.mine} (${game.workers.mine})` },
    { key: "butcher", x: wx + ww * 0.18, y: wy + wh * 0.76, roof: "#c62828", wall: "#5d4037", title: `Butcher (${game.workers.butcher})` },
    { key: "kitchen", x: wx + ww * 0.82, y: wy + wh * 0.76, roof: "#ef6c00", wall: "#6d4c41", title: `Kitchen (${game.workers.kitchen})` }
  ];
  if (game.campBuilt) {
    stations.push({ key: "camp", x: wx + ww * 0.36, y: wy + wh * 0.80, roof: "#6a1b9a", wall: "#37474f", title: `Camp (${game.workers.camp})` });
  }
  if (game.smithBuilt) {
    stations.push({ key: "smith", x: wx + ww * 0.64, y: wy + wh * 0.80, roof: "#d84315", wall: "#3e2723", title: `Blacksmith (${game.workers.smith})` });
  }

  stations.forEach((st) => {
    const active = (game.workers[st.key] || 0) > 0 && !game.isNight;
    drawBuilding(
      st.x,
      st.y,
      bw,
      bh,
      st.roof,
      st.wall,
      st.title,
      active,
      `<strong>${st.title}</strong>${BUILDING_DEFS[st.key].desc}`,
      active
    );
  });

  // Wandering Merchant outside South Gate
  if (!game.isNight && game.merchantHere) {
    const mx = cx;
    const my = Math.min(H - 22, wy + wh + 22);
    drawSpriteScaled(sprites.merchant, mx, my, Math.max(20, 28 * zoom), false);
    ctx.fillStyle = "rgba(18, 12, 24, 0.9)";
    ctx.fillRect(mx - 48, my + 12, 96, 14);
    ctx.fillStyle = "#ffd54f";
    ctx.font = "bold 8.5px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🐪 Merchant (Click)", mx, my + 22);
    canvasHitboxes.push({
      x: mx - 48,
      y: my - 16,
      w: 96,
      h: 44,
      tip: "<strong>Wandering Merchant</strong>Click to trade Copper, Diamond, Uranium & Plutonium!",
      onClick: () => { if (typeof openMerchantModal === "function") openMerchantModal(); }
    });
  }

  const animFrame = Math.floor(performance.now() / 260) % 2;
  const unitSize = Math.max(16, 23 * zoom);

  // Civilians
  visualCivs.forEach((c) => {
    if (c.sheltered) return;
    const px = c.x * W;
    const py = c.y * H;
    const spr = sprites[`${c.role}_${animFrame}`] || sprites.idle_0;
    drawSpriteScaled(spr, px, py, unitSize, c.dir < 0);
    drawHpBarAbove(px, py - unitSize * 0.68, 25, 25, 16, "#66bb6a");
  });

  // Babies
  visualBabies.forEach((b) => {
    const px = b.x * W;
    const py = b.y * H;
    drawSpriteScaled(sprites[`baby_${animFrame}`], px, py, Math.max(13, 17 * zoom), false);
    drawHpBarAbove(px, py - 11, 10, 10, 12, "#f48fb1");
  });

  // Soldiers
  const armorTier = Math.min(4, game.armorIndex || 0);
  const armorDef = ARMOR_TIERS[armorTier] || ARMOR_TIERS[0];
  const perSoldierHp = game.soldiers > 0 ? Math.max(1, game.soldierHpPool / game.soldiers) : armorDef.hp;
  visualSoldiers.forEach((s) => {
    const px = s.x * W;
    const py = s.y * H;
    const spr = sprites[`soldier_${armorTier}_${animFrame}`] || sprites.soldier_0_0;
    drawSpriteScaled(spr, px, py, unitSize + 2, s.dir < 0);
    drawHpBarAbove(px, py - unitSize * 0.72, perSoldierHp, armorDef.hp, 20, "#29b6f6");
  });

  // Night Zombies & Boss Overlord
  const perZombieHp = visualZombies.length > 0 ? Math.max(1, game.nightZombieHp / visualZombies.length) : 15;
  visualZombies.forEach((z) => {
    const px = z.x * W;
    const py = z.y * H + Math.sin(z.wobble) * 2;
    drawSpriteScaled(sprites[`zombie_${animFrame}`], px, py, unitSize + 1, z.dir < 0);
    drawHpBarAbove(px, py - unitSize * 0.68, perZombieHp, 15, 16, "#ef5350");
  });

  if (game.isNight && game.isBossNight && game.bossHp > 0) {
    const bx = cx;
    const by = Math.max(26, wy - 30);
    drawSpriteScaled(sprites.boss, bx, by, Math.max(28, 42 * zoom), false);
    drawHpBarAbove(bx, by - 24, game.bossHp, game.bossMaxHp || 300, 60, "#ab47bc");
  }

  if (game.isNight) {
    ctx.fillStyle = "rgba(8, 12, 26, 0.28)";
    ctx.fillRect(0, 0, W, H);
  }

  visualProjectiles.forEach((p) => {
    const t = 1 - p.life / p.maxLife;
    const ax = p.x + (p.tx - p.x) * t;
    const ay = p.y + (p.ty - p.y) * t;
    ctx.strokeStyle = "#ffd54f";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - (p.tx - p.x) * 0.06, ay - (p.ty - p.y) * 0.06);
    ctx.stroke();
  });

  visualSlashes.forEach((sl) => {
    ctx.strokeStyle = "#4dd0e1";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sl.x, sl.y, 15, -0.8, 1.1);
    ctx.stroke();
  });

  floatingNumbers.forEach((fn) => {
    ctx.fillStyle = fn.color;
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(fn.text, fn.x, fn.y);
  });
}

if (canvas) {
  canvas.addEventListener("mousemove", (e) => {
    if (!game) return;
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    for (let i = canvasHitboxes.length - 1; i >= 0; i--) {
      const hb = canvasHitboxes[i];
      if (mx >= hb.x && mx <= hb.x + hb.w && my >= hb.y && my <= hb.y + hb.h) {
        if (hb.tip && typeof showTooltip === "function") showTooltip(hb.tip, e.clientX, e.clientY);
        canvas.style.cursor = hb.onClick ? "pointer" : "default";
        return;
      }
    }
    canvas.style.cursor = "default";
    if (typeof hideTooltip === "function") hideTooltip();
  });

  canvas.addEventListener("mouseleave", () => {
    canvas.style.cursor = "default";
    if (typeof hideTooltip === "function") hideTooltip();
  });

  canvas.addEventListener("click", (e) => {
    if (!game) return;
    const r = canvas.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    for (let i = canvasHitboxes.length - 1; i >= 0; i--) {
      const hb = canvasHitboxes[i];
      if (mx >= hb.x && mx <= hb.x + hb.w && my >= hb.y && my <= hb.y + hb.h && hb.onClick) {
        hb.onClick();
        return;
      }
    }
  });
}
