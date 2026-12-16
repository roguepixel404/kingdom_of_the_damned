// render-part1.js - Canvas sizing, telescope zoom, particle/floating text helpers & agent movement
const canvas = document.getElementById("world-canvas") || document.getElementById("gameCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

window.selectedCampId = window.selectedCampId || null;
window.selectedNeighborId = window.selectedNeighborId || null;
window.hoveredEntity = window.hoveredEntity || null;
let clickHitboxes = [];
let visualCivilians = [];
let visualSoldiers = [];
let visualZombies = [];
let visualBoss = null;
let floatingTexts = [];
let particles = [];
let lastRenderTime = performance.now();

function resizeCanvas() {
  if (!canvas) return;
  const parent = canvas.parentElement;
  const rect = parent ? parent.getBoundingClientRect() : { width: 0, height: 0 };
  const targetW = rect.width > 50 ? rect.width : window.innerWidth;
  const targetH = rect.height > 50 ? rect.height : window.innerHeight;
  canvas.width = Math.max(300, Math.floor(targetW));
  canvas.height = Math.max(300, Math.floor(targetH));
  if (ctx) ctx.imageSmoothingEnabled = false;
}
window.addEventListener("resize", resizeCanvas);

function getWallBounds() {
  const w = (canvas && canvas.width > 50) ? canvas.width : window.innerWidth;
  const h = (canvas && canvas.height > 50) ? canvas.height : window.innerHeight;
  const tier = (typeof game !== "undefined" && game) ? (game.wallIndex || 0) : 0;
  const expansion = 1 + tier * 0.14;
  const baseW = Math.min(w * 0.62, 620) * expansion;
  const baseH = Math.min(h * 0.66, 500) * expansion;
  return {
    x: (w - baseW) / 2,
    y: (h - baseH) / 2,
    w: baseW,
    h: baseH,
    cx: w / 2,
    cy: h / 2
  };
}

function getCameraZoom() {
  if (typeof game === "undefined" || !game) return 1;
  const wallTier = game.wallIndex || 0;
  const teleLv = game.telescopeLevel || (game.levels && game.levels.telescope) || 0;
  let teleZoom = 1.0;
  if (teleLv > 0) {
    const info = typeof getTelescopeTierInfo === "function"
      ? getTelescopeTierInfo(teleLv)
      : { zoom: Math.max(0.18, 0.85 - teleLv * 0.08) };
    if (info && typeof info.zoom === "number") {
      teleZoom = info.zoom;
    }
  }
  const wallScale = 1 / (1 + wallTier * 0.11);
  return Math.max(0.18, Math.min(1.0, teleZoom * wallScale));
}

function screenToWorld(sx, sy) {
  if (!canvas) return { x: sx, y: sy };
  const zoom = getCameraZoom();
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  return {
    x: (sx - cx) / zoom + cx,
    y: (sy - cy) / zoom + cy
  };
}

function getNeighborWorldPos(index, total) {
  const wb = getWallBounds();
  const angle = (index / Math.max(1, total)) * Math.PI * 2 + 0.65;
  const dist = Math.max(wb.w, wb.h) * 0.72 + 240 + (index % 3) * 140;
  return {
    x: wb.cx + Math.cos(angle) * dist,
    y: wb.cy + Math.sin(angle) * dist
  };
}

function spawnFloatingText(x, y, text, color = "#fff") {
  floatingTexts.push({ x, y, text, color, life: 1.2, maxLife: 1.2 });
}

function spawnParticles(x, y, color, count = 6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 20 + Math.random() * 60;
    particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      color,
      life: 0.45 + Math.random() * 0.35,
      size: 2 + Math.random() * 2.5
    });
  }
}

function syncVisualAgents(dt) {
  if (typeof game === "undefined" || !game) return;
  const wb = getWallBounds();
  const pop = Math.max(0, Math.floor((game.civilians || 0) + (game.babies || 0)));

  while (visualCivilians.length < Math.min(pop, 60)) {
    visualCivilians.push({
      x: wb.cx + (Math.random() - 0.5) * (wb.w * 0.6),
      y: wb.cy + (Math.random() - 0.5) * (wb.h * 0.6),
      tx: wb.cx,
      ty: wb.cy,
      timer: Math.random() * 2
    });
  }
  while (visualCivilians.length > Math.min(pop, 60)) visualCivilians.pop();

  visualCivilians.forEach(c => {
    c.timer -= dt;
    if (c.timer <= 0) {
      c.tx = wb.x + 28 + Math.random() * Math.max(20, wb.w - 56);
      c.ty = wb.y + 28 + Math.random() * Math.max(20, wb.h - 56);
      c.timer = 1.5 + Math.random() * 3;
    }
    const dx = c.tx - c.x;
    const dy = c.ty - c.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      c.x += (dx / d) * 28 * dt;
      c.y += (dy / d) * 28 * dt;
    }
  });

  const solCount = Math.max(0, Math.floor(game.soldiers || 0));
  while (visualSoldiers.length < Math.min(solCount, 40)) {
    const a = Math.random() * Math.PI * 2;
    visualSoldiers.push({
      x: wb.cx + Math.cos(a) * (wb.w * 0.45),
      y: wb.cy + Math.sin(a) * (wb.h * 0.45),
      angle: a
    });
  }
  while (visualSoldiers.length > Math.min(solCount, 40)) visualSoldiers.pop();

  const raid = game.activeRaid;
  visualSoldiers.forEach((s, i) => {
    let tx, ty;
    if (raid && raid.active) {
      const a = (i / Math.max(1, visualSoldiers.length)) * Math.PI * 2;
      tx = raid.x + Math.cos(a) * 22;
      ty = raid.y + Math.sin(a) * 22;
    } else {
      s.angle += dt * 0.35;
      const a = s.angle + (i / Math.max(1, visualSoldiers.length)) * Math.PI * 2;
      tx = wb.cx + Math.cos(a) * (wb.w * 0.54);
      ty = wb.cy + Math.sin(a) * (wb.h * 0.54);
    }
    const dx = tx - s.x;
    const dy = ty - s.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      const spd = (raid && raid.active) ? 95 : 42;
      s.x += (dx / d) * spd * dt;
      s.y += (dy / d) * spd * dt;
    }
  });
}

// Fallback pixel-art sprite renderer if drawUnitSprite is not defined elsewhere
if (typeof window.drawUnitSprite !== "function") {
  window.drawUnitSprite = function(context, type, frame, x, y, scale = 1, dir = 1) {
    if (!context) return;
    context.save();
    context.translate(x, y);
    context.scale(dir * scale, scale);
    const bob = frame % 2 === 0 ? 0 : -1.5;

    let bodyColor = "#38bdf8"; // civilian
    let headColor = "#fde68a";
    if (type.startsWith("soldier")) {
      const tierColors = ["#94a3b8", "#b45309", "#e2e8f0", "#22d3ee", "#c084fc"];
      const idx = parseInt(type.split("_")[1] || "0", 10);
      bodyColor = tierColors[idx] || "#94a3b8";
      headColor = "#cbd5e1";
    } else if (type === "zombie") {
      bodyColor = "#15803d";
      headColor = "#4ade80";
    } else if (type === "boss") {
      bodyColor = "#991b1b";
      headColor = "#f87171";
    } else if (type === "merchant") {
      bodyColor = "#d97706";
      headColor = "#fef08a";
    }

    // Shadow
    context.fillStyle = "rgba(0,0,0,0.45)";
    context.beginPath();
    context.ellipse(0, 7, 6, 3, 0, 0, Math.PI * 2);
    context.fill();

    // Torso
    context.fillStyle = bodyColor;
    context.fillRect(-4, -3 + bob, 8, 9);

    // Head
    context.fillStyle = headColor;
    context.fillRect(-3, -9 + bob, 6, 6);

    // Weapon / detail
    if (type.startsWith("soldier")) {
      context.fillStyle = "#f8fafc";
      context.fillRect(4, -5 + bob, 2, 8);
    } else if (type === "zombie" || type === "boss") {
      context.fillStyle = headColor;
      context.fillRect(3, -2 + bob, 5, 2);
    }

    context.restore();
  };
}
