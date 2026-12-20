// render-part1.js - 16-Bit Pixel Art Sprite Renderer, +100% Wall Expansion, Night Shelter & Drag/Scroll Zoom
const canvas = document.getElementById("world-canvas") || document.getElementById("gameCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

window.selectedCampId = window.selectedCampId || null;
window.selectedNeighborId = window.selectedNeighborId || null;
window.hoveredEntity = window.hoveredEntity || null;
window.userZoomMult = window.userZoomMult || 1.0;
window.cameraPan = window.cameraPan || { x: 0, y: 0 };

let isDraggingCanvas = false;
let dragMoved = false;
let dragLastPos = { x: 0, y: 0 };

let clickHitboxes = new Array();
let visualCivilians = new Array();
let visualSoldiers = new Array();
let visualZombies = new Array();
let visualBoss = null;
let floatingTexts = new Array();
let particles = new Array();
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

// Computes telescope sight radius in world units & zoom level for any telescope level (1 to infinity)
window.getTelescopeScopeStats = function(teleLv) {
  const lv = Math.max(0, Number(teleLv) || 0);
  const wb = typeof getWallBounds === "function"
    ? getWallBounds()
    : { w: 620, h: 500, cx: 400, cy: 300 };
  const wallOuterRadius = Math.hypot(wb.w, wb.h) * 0.5;

  if (lv <= 0) {
    return {
      level: 0,
      name: "Unbuilt Telescope",
      sightRadius: wallOuterRadius + 240,
      zoomMin: 0.72,
      maxVisibleCamps: 0
    };
  }

  let baseName = "Brass Spyglass";
  if (lv >= 10) baseName = "Astral Void-Lens";
  else if (lv >= 7) baseName = "Celestial Observatory";
  else if (lv >= 5) baseName = "Aether Refractor";
  else if (lv >= 3) baseName = "Far-Sight Scope";
  else if (lv === 2) baseName = "Reinforced Spyglass";

  // Sight radius expands further into the wilderness with every single upgrade
  const sightRadius = Math.round(wallOuterRadius + 460 + lv * 340);
  // Zooms out wider on each upgrade so the full revealed horizon fits comfortably on screen
  const zoomMin = Math.max(0.08, Number((0.64 / (1 + lv * 0.24)).toFixed(3)));
  const maxVisibleCamps = Math.min(12, 2 + lv);

  return {
    level: lv,
    name: baseName,
    sightRadius: sightRadius,
    zoomMin: zoomMin,
    maxVisibleCamps: maxVisibleCamps
  };
};

if (canvas) {
  canvas.style.cursor = "grab";

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    window.userZoomMult = Math.max(0.18, Math.min(3.5, (window.userZoomMult || 1.0) * factor));
  }, { passive: false });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    isDraggingCanvas = true;
    dragMoved = false;
    dragLastPos = { x: e.clientX, y: e.clientY };
    canvas.style.cursor = "grabbing";
  });

  window.addEventListener("mousemove", (e) => {
    if (!isDraggingCanvas) return;
    const dx = e.clientX - dragLastPos.x;
    const dy = e.clientY - dragLastPos.y;
    if (Math.hypot(dx, dy) > 4) dragMoved = true;
    dragLastPos = { x: e.clientX, y: e.clientY };

    const zoom = getEffectiveZoom();
    window.cameraPan.x += dx / zoom;
    window.cameraPan.y += dy / zoom;
  });

  window.addEventListener("mouseup", () => {
    if (!isDraggingCanvas) return;
    isDraggingCanvas = false;
    if (canvas) canvas.style.cursor = "grab";
  });

  canvas.addEventListener("dblclick", () => {
    window.cameraPan = { x: 0, y: 0 };
  });
}

function getWallBounds() {
  const w = (canvas && canvas.width > 50) ? canvas.width : window.innerWidth;
  const h = (canvas && canvas.height > 50) ? canvas.height : window.innerHeight;
  const tier = (typeof game !== "undefined" && game) ? (game.wallIndex || 0) : 0;
  const expansion = 1 + tier * 1.0;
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
  if (typeof game === "undefined" || !game) return window.userZoomMult || 1.0;
  const wallTier = game.wallIndex || 0;
  const wallScale = 1 / (1 + wallTier * 0.65);

  if (window._telescopeZoomedOut) {
    const teleLv = game.telescopeLevel || (game.levels && game.levels.telescope) || 1;
    const scope = window.getTelescopeScopeStats(teleLv);
    const scopeZoom = scope.zoomMin * wallScale;
    return Math.max(0.05, Math.min(3.5, scopeZoom * (window.userZoomMult || 1.0)));
  }

  return Math.max(0.06, Math.min(3.5, wallScale * (window.userZoomMult || 1.0)));
}

function getEffectiveZoom() {
  if (typeof window.cameraZoomOverride === "number" && window.cameraZoomOverride > 0) {
    const wallTier = (typeof game !== "undefined" && game) ? (game.wallIndex || 0) : 0;
    const wallScale = 1 / (1 + wallTier * 0.65);
    return Math.max(0.05, Math.min(3.5, window.cameraZoomOverride * wallScale * (window.userZoomMult || 1.0)));
  }
  return getCameraZoom();
}
window.getEffectiveZoom = getEffectiveZoom;

function screenToWorld(sx, sy) {
  if (!canvas) return { x: sx, y: sy };
  const zoom = getEffectiveZoom();
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const pan = window.cameraPan || { x: 0, y: 0 };
  return {
    x: (sx - cx) / zoom + cx - pan.x,
    y: (sy - cy) / zoom + cy - pan.y
  };
}

function getNeighborWorldPos(index, total) {
  const wb = getWallBounds();
  const angle = (index / Math.max(1, total)) * Math.PI * 2 + 0.65;
  const dist = Math.max(wb.w, wb.h) * 0.72 + 320 + (index % 3) * 180;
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

function getHomePosForIndex(i, wb) {
  const cols = Math.max(3, Math.floor((wb.w - 260) / 48));
  const row = Math.floor(i / cols);
  const col = i % cols;
  const hx = wb.cx - ((cols - 1) * 48) / 2 + col * 48 - 18;
  const hy = wb.cy + 46 + row * 42;
  return { x: hx + 18, y: hy + 20 };
}

function getStationAnchor(job, wb) {
  const pad = 22;
  const bw = 96;
  const bh = 52;
  if (job === "lumberjack") return { x: wb.x + pad + bw / 2, y: wb.y + pad + bh + 18 };
  if (job === "mine")       return { x: wb.x + wb.w - pad - bw / 2, y: wb.y + pad + bh + 18 };
  if (job === "butcher")    return { x: wb.x + pad + bw / 2, y: wb.y + wb.h - pad - bh - 16 };
  if (job === "kitchen")    return { x: wb.x + wb.w - pad - bw / 2, y: wb.y + wb.h - pad - bh - 16 };
  if (job === "camp")       return { x: wb.x + pad + bw + 20, y: wb.cy };
  if (job === "smith")      return { x: wb.x + wb.w - pad - bw - 20, y: wb.cy };
  return { x: wb.cx, y: wb.cy };
}

function syncVisualAgents(dt) {
  if (typeof game === "undefined" || !game) return;
  const wb = getWallBounds();
  const w = game.workers || {};

  const roles = new Array();
  const jobKeys = ["lumberjack", "mine", "butcher", "kitchen", "camp", "smith"];
  jobKeys.forEach(k => {
    const count = Math.max(0, Math.floor(w[k] || 0));
    for (let i = 0; i < count; i++) roles.push(k);
  });

  const assignedTotal = roles.length;
  const idleAdults = Math.max(0, Math.floor((game.civilians || 0) - assignedTotal));
  for (let i = 0; i < idleAdults; i++) roles.push("idle");

  const babies = Math.max(0, Math.floor(game.babies || 0));
  for (let i = 0; i < babies; i++) roles.push("baby");

  const cappedRoles = roles.slice(0, 80);

  while (visualCivilians.length < cappedRoles.length) {
    visualCivilians.push({
      x: wb.cx + (Math.random() - 0.5) * (wb.w * 0.4),
      y: wb.cy + (Math.random() - 0.5) * (wb.h * 0.4),
      tx: wb.cx,
      ty: wb.cy,
      timer: Math.random() * 1.5,
      dir: 1,
      role: "idle",
      sheltered: false
    });
  }
  while (visualCivilians.length > cappedRoles.length) visualCivilians.pop();

  visualCivilians.forEach((c, idx) => {
    c.role = cappedRoles[idx] || "idle";
    if (game.isNight) {
      const homeIdx = Math.min(Math.max(0, (game.homes || 1) - 1), Math.floor(idx / 4));
      const homeDoor = getHomePosForIndex(homeIdx, wb);
      c.tx = homeDoor.x;
      c.ty = homeDoor.y;
      const dx = c.tx - c.x;
      const dy = c.ty - c.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        c.sheltered = false;
        if (Math.abs(dx) > 0.5) c.dir = dx >= 0 ? 1 : -1;
        c.x += (dx / d) * 44 * dt;
        c.y += (dy / d) * 44 * dt;
      } else {
        c.sheltered = true;
      }
      return;
    }

    c.sheltered = false;
    c.timer -= dt;
    if (c.timer <= 0) {
      if (c.role !== "idle" && c.role !== "baby") {
        const anchor = getStationAnchor(c.role, wb);
        c.tx = anchor.x + (Math.random() - 0.5) * 48;
        c.ty = anchor.y + (Math.random() - 0.5) * 30;
        c.timer = 1.2 + Math.random() * 2.2;
      } else {
        c.tx = wb.x + 34 + Math.random() * Math.max(20, wb.w - 68);
        c.ty = wb.y + 34 + Math.random() * Math.max(20, wb.h - 68);
        c.timer = 1.8 + Math.random() * 3.0;
      }
    }
    const dx = c.tx - c.x;
    const dy = c.ty - c.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      if (Math.abs(dx) > 0.5) c.dir = dx >= 0 ? 1 : -1;
      const speed = c.role === "baby" ? 20 : 34;
      c.x += (dx / d) * speed * dt;
      c.y += (dy / d) * speed * dt;
    }
  });

  const solCount = Math.max(0, Math.floor(game.soldiers || 0));
  const wallHalfThick = (10 + Math.min(6, game.wallIndex || 0) * 2) * 0.5;
  const outset = wallHalfThick + 16;
  const pLeft = wb.x - outset;
  const pRight = wb.x + wb.w + outset;
  const pTop = wb.y - outset;
  const pBottom = wb.y + wb.h + outset;
  const pW = Math.max(40, pRight - pLeft);
  const pH = Math.max(40, pBottom - pTop);
  const perim = 2 * (pW + pH);

  while (visualSoldiers.length < Math.min(solCount, 50)) {
    const idx = visualSoldiers.length;
    const startDist = (idx / Math.max(1, Math.min(solCount, 50))) * perim;
    visualSoldiers.push({
      x: pLeft,
      y: pTop,
      patrolDist: startDist,
      dir: 1
    });
  }
  while (visualSoldiers.length > Math.min(solCount, 50)) visualSoldiers.pop();

  const raid = game.activeRaid;
  const totalVisSoldiers = visualSoldiers.length;
  const speedScale = typeof gameSpeed === "number" ? gameSpeed : 1;

  visualSoldiers.forEach((s, i) => {
    let tx, ty;
    if (raid && raid.active) {
      const a = (i / Math.max(1, totalVisSoldiers)) * Math.PI * 2;
      tx = raid.x + Math.cos(a) * 22;
      ty = raid.y + Math.sin(a) * 22;
    } else {
      const patrolSpeed = game.isNight ? 75 : 46;
      if (typeof s.patrolDist !== "number") {
        s.patrolDist = (i / Math.max(1, totalVisSoldiers)) * perim;
      }
      s.patrolDist = (s.patrolDist + patrolSpeed * dt) % perim;
      const targetSpacing = (i / Math.max(1, totalVisSoldiers)) * perim;
      const actualDist = (s.patrolDist + targetSpacing) % perim;

      if (actualDist < pW) {
        tx = pLeft + actualDist;
        ty = pTop;
      } else if (actualDist < pW + pH) {
        tx = pRight;
        ty = pTop + (actualDist - pW);
      } else if (actualDist < 2 * pW + pH) {
        tx = pRight - (actualDist - (pW + pH));
        ty = pBottom;
      } else {
        tx = pLeft;
        ty = pBottom - (actualDist - (2 * pW + pH));
      }
    }
    const dx = tx - s.x;
    const dy = ty - s.y;
    const d = Math.hypot(dx, dy);
    if (d > 1) {
      if (Math.abs(dx) > 0.3) s.dir = dx >= 0 ? 1 : -1;
      const spd = (raid && raid.active) ? 240 * speedScale : Math.max(75, d * 4.5);
      const step = Math.min(d, spd * dt);
      s.x += (dx / d) * step;
      s.y += (dy / d) * step;
    }
  });
}

function pxRect(context, x, y, w, h, color) {
  context.fillStyle = color;
  context.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

window.draw16BitHouse = function(context, x, y, index = 0) {
  context.save();
  context.translate(Math.round(x), Math.round(y));

  pxRect(context, -2, 24, 40, 6, "rgba(0,0,0,0.42)");
  pxRect(context, 1, 21, 34, 5, "#475569");
  pxRect(context, 1, 21, 34, 1, "#94a3b8");

  pxRect(context, 2, 10, 32, 11, "#d6c7b2");
  pxRect(context, 2, 10, 3, 11, "#5c3a21");
  pxRect(context, 31, 10, 3, 11, "#5c3a21");
  pxRect(context, 16, 10, 2, 11, "#6b4423");

  pxRect(context, 13, 14, 6, 7, "#451a03");
  pxRect(context, 14, 15, 4, 6, "#78350f");
  pxRect(context, 17, 18, 1, 1, "#fbbf24");

  const isNightTime = (typeof game !== "undefined" && game && game.isNight);
  const hasResidents = (typeof game !== "undefined" && game) ? (index * 4 < (game.civilians || 0) + (game.babies || 0)) : true;
  const glow = (isNightTime && hasResidents) ? "#fde047" : "#1e293b";

  pxRect(context, 6, 13, 5, 5, "#451a03");
  pxRect(context, 7, 14, 3, 3, glow);
  pxRect(context, 23, 13, 5, 5, "#451a03");
  pxRect(context, 24, 14, 3, 3, glow);

  pxRect(context, 25, 0, 5, 8, "#64748b");
  pxRect(context, 24, 0, 7, 2, "#94a3b8");

  const roofMain = index % 3 === 1 ? "#7c2d12" : index % 3 === 2 ? "#334155" : "#991b1b";
  const roofHi   = index % 3 === 1 ? "#c2410c" : index % 3 === 2 ? "#64748b" : "#dc2626";
  const roofDark = "#1e1b18";

  pxRect(context, 0, 8, 36, 3, roofDark);
  pxRect(context, 1, 7, 34, 2, roofMain);
  pxRect(context, 3, 5, 30, 2, roofHi);
  pxRect(context, 5, 3, 26, 2, roofMain);
  pxRect(context, 8, 1, 20, 2, roofHi);
  pxRect(context, 11, 0, 14, 1, "#fca5a5");

  context.restore();
};

window.draw16BitShrine = function(context, x, y) {
  context.save();
  context.translate(Math.round(x), Math.round(y));
  pxRect(context, 0, 22, 28, 5, "rgba(0,0,0,0.4)");
  pxRect(context, 2, 20, 24, 4, "#475569");
  pxRect(context, 4, 17, 20, 3, "#64748b");
  pxRect(context, 6, 6, 3, 11, "#b45309");
  pxRect(context, 19, 6, 3, 11, "#b45309");
  pxRect(context, 12, 10, 4, 4, "#22d3ee");
  pxRect(context, 13, 11, 2, 2, "#ecfeff");
  pxRect(context, 2, 4, 24, 3, "#d97706");
  pxRect(context, 4, 2, 20, 2, "#f59e0b");
  pxRect(context, 1, 3, 2, 2, "#fbbf24");
  pxRect(context, 25, 3, 2, 2, "#fbbf24");
  context.restore();
};

window.draw16BitTower = function(context, x, y) {
  context.save();
  context.translate(Math.round(x), Math.round(y));
  pxRect(context, 2, 24, 24, 5, "rgba(0,0,0,0.45)");
  pxRect(context, 5, 6, 18, 20, "#475569");
  pxRect(context, 7, 6, 4, 20, "#64748b");
  pxRect(context, 3, 2, 22, 5, "#78350f");
  pxRect(context, 3, 0, 4, 2, "#b45309");
  pxRect(context, 12, 0, 4, 2, "#b45309");
  pxRect(context, 21, 0, 4, 2, "#b45309");
  pxRect(context, 11, -3, 6, 3, "#f97316");
  pxRect(context, 12, -5, 4, 2, "#fde047");
  context.restore();
};

window.draw16BitStation = function(context, key, x, y, w, h) {
  context.save();
  context.translate(Math.round(x), Math.round(y));

  pxRect(context, 2, 3, w, h, "rgba(0,0,0,0.4)");
  pxRect(context, 0, 0, w, h, "#1e293b");
  pxRect(context, 2, 2, w - 4, h - 4, "#334155");

  if (key === "lumberjack") {
    pxRect(context, 0, 0, w, 12, "#78350f");
    pxRect(context, 2, 2, w - 4, 8, "#92400e");
    pxRect(context, 6, 16, 16, 4, "#b45309");
    pxRect(context, 6, 21, 16, 4, "#92400e");
    pxRect(context, 8, 12, 12, 4, "#d97706");
    pxRect(context, w - 22, 18, 10, 8, "#a16207");
    pxRect(context, w - 18, 12, 2, 7, "#e2e8f0");
  } else if (key === "mine") {
    pxRect(context, 4, 2, w - 8, 22, "#475569");
    pxRect(context, w / 2 - 14, 8, 28, 16, "#090d16");
    pxRect(context, w / 2 - 16, 6, 32, 3, "#78350f");
    pxRect(context, 10, 10, 3, 3, "#38bdf8");
    pxRect(context, w - 14, 14, 3, 3, "#fbbf24");
  } else if (key === "butcher") {
    pxRect(context, 0, 0, w, 10, "#991b1b");
    for (let sx = 4; sx < w - 6; sx += 12) pxRect(context, sx, 0, 6, 10, "#f8fafc");
    pxRect(context, 10, 16, w - 20, 8, "#b45309");
    pxRect(context, 18, 14, 10, 4, "#f87171");
  } else if (key === "kitchen") {
    pxRect(context, 4, 2, w - 8, 12, "#7f1d1d");
    pxRect(context, w / 2 - 10, 12, 20, 12, "#1e293b");
    pxRect(context, w / 2 - 8, 11, 16, 3, "#4ade80");
    pxRect(context, w / 2 - 6, 24, 12, 3, "#f97316");
  } else if (key === "camp") {
    pxRect(context, 4, 2, w - 8, 14, "#1d4ed8");
    pxRect(context, 8, 4, w - 16, 10, "#2563eb");
    pxRect(context, 12, 16, 3, 10, "#cbd5e1");
    pxRect(context, 18, 16, 3, 10, "#cbd5e1");
    pxRect(context, w - 20, 16, 8, 10, "#fbbf24");
  } else if (key === "smith") {
    pxRect(context, 6, 4, 26, 20, "#475569");
    pxRect(context, 10, 12, 18, 10, "#ea580c");
    pxRect(context, 12, 15, 14, 6, "#fde047");
    pxRect(context, w - 26, 16, 14, 8, "#94a3b8");
  }

  context.restore();
};

window.draw16BitOutpost = function(context, x, y, w, h, tier = 1, isBeingRaided = false) {
  context.save();
  context.translate(Math.round(x), Math.round(y));

  pxRect(context, 3, 4, w, h, "rgba(0,0,0,0.45)");
  pxRect(context, 4, 6, w - 8, h - 10, "#291d12");

  for (let sx = 0; sx < w; sx += 7) {
    const topH = (sx % 14 === 0) ? 7 : 5;
    pxRect(context, sx, 2, 5, topH, "#78350f");
    pxRect(context, sx + 1, 1, 3, 2, "#b45309");
    pxRect(context, sx, h - 7, 5, 6, "#5c2b0e");
  }

  pxRect(context, 10, 14, 28, 18, "#451a03");
  pxRect(context, 12, 12, 24, 4, "#991b1b");
  pxRect(context, 15, 10, 18, 3, "#dc2626");
  pxRect(context, 21, 20, 6, 12, "#0f172a");

  pxRect(context, w - 26, 16, 12, 11, "#a16207");
  pxRect(context, w - 25, 17, 10, 2, "#eab308");
  pxRect(context, w - 22, 28, 9, 9, "#78350f");
  if (tier >= 2) pxRect(context, w - 19, 25, 3, 3, "#38bdf8");

  const f = Math.floor(performance.now() / 180) % 2;
  pxRect(context, 14, h - 18, 12, 6, "#475569");
  pxRect(context, 17, h - 20 - f, 6, 4, isBeingRaided ? "#ef4444" : "#f97316");
  pxRect(context, 19, h - 19 - f, 2, 2, "#fde047");

  context.restore();
};

window.draw16BitSupport = function(context, key, x, y, w, h, active = false) {
  context.save();
  context.translate(Math.round(x), Math.round(y));

  pxRect(context, 2, 3, w, h, "rgba(0,0,0,0.4)");
  pxRect(context, 0, 0, w, h, "#1e293b");

  if (key === "hospital") {
    pxRect(context, 2, 2, w - 4, h - 4, "#e2e8f0");
    pxRect(context, 0, 0, w, 7, "#065f46");
    pxRect(context, w / 2 - 2, 9, 4, 12, "#ef4444");
    pxRect(context, w / 2 - 6, 13, 12, 4, "#ef4444");
  } else if (key === "reactor") {
    pxRect(context, 2, 2, w - 4, h - 4, "#334155");
    pxRect(context, 10, 4, 14, 18, "#475569");
    pxRect(context, w - 24, 4, 14, 18, "#475569");
    const glow = active ? "#22d3ee" : "#64748b";
    pxRect(context, w / 2 - 7, 7, 14, 12, glow);
    if (active) pxRect(context, w / 2 - 4, 9, 8, 8, "#ecfeff");
  } else if (key === "telescope") {
    const cx = Math.floor(w / 2);

    // Stone observatory base & wooden tripod legs
    pxRect(context, cx - 18, 18, 36, 4, "#475569");
    pxRect(context, cx - 12, 14, 3, 5, "#78350f");
    pxRect(context, cx + 9, 14, 3, 5, "#78350f");
    pxRect(context, cx - 1, 13, 3, 6, "#92400e");

    // Pivot yoke
    pxRect(context, cx - 3, 10, 6, 4, "#b45309");

    // Slanted 16-bit brass telescope tube pointing up-right
    pxRect(context, cx - 12, 11, 6, 3, "#92400e");
    pxRect(context, cx - 7, 9, 7, 4, "#d97706");
    pxRect(context, cx - 1, 7, 8, 5, "#f59e0b");
    pxRect(context, cx + 6, 5, 8, 6, "#fbbf24");
    pxRect(context, cx + 3, 6, 2, 6, "#fef08a");

    // Large glowing glass objective lens at the tip
    pxRect(context, cx + 14, 5, 3, 6, "#0284c7");
    pxRect(context, cx + 15, 6, 2, 4, "#38bdf8");
    pxRect(context, cx + 15, 6, 1, 2, "#e0f2fe");
  }

  context.restore();
};

window.draw16BitMerchantWagon = function(context, x, y) {
  context.save();
  context.translate(Math.round(x), Math.round(y));

  pxRect(context, -18, 6, 36, 4, "rgba(0,0,0,0.45)");
  pxRect(context, -16, -6, 32, 10, "#78350f");
  pxRect(context, -14, -15, 28, 10, "#6b21a8");
  pxRect(context, -14, -15, 28, 2, "#fbbf24");
  pxRect(context, -10, -13, 4, 8, "#9333ea");
  pxRect(context, 6, -13, 4, 8, "#9333ea");

  pxRect(context, -13, 2, 7, 7, "#451a03");
  pxRect(context, -11, 4, 3, 3, "#d97706");
  pxRect(context, 6, 2, 7, 7, "#451a03");
  pxRect(context, 8, 4, 3, 3, "#d97706");

  context.restore();
};

window.drawUnitSprite = function(context, type, frame, x, y, scale = 1, dir = 1) {
  if (!context) return;
  context.save();
  context.translate(Math.round(x), Math.round(y));
  context.scale(dir * scale, scale);

  if (type === "baby") context.scale(0.72, 0.72);

  const step = frame % 2;
  const bob = step === 0 ? 0 : -1;

  pxRect(context, -5, 7, 10, 3, "rgba(0,0,0,0.45)");

  const legColor = type.startsWith("soldier") ? "#1e293b" : "#3f2e21";
  if (step === 0) {
    pxRect(context, -3, 4, 2, 4, legColor);
    pxRect(context, 1, 4, 2, 4, legColor);
  } else {
    pxRect(context, -4, 3, 2, 4, legColor);
    pxRect(context, 2, 4, 2, 4, legColor);
  }

  let shirt = "#3b82f6";
  let trim = "#1d4ed8";
  let skin = "#fed7aa";
  let hair = "#78350f";

  if (type === "lumberjack") {
    shirt = "#dc2626";
    trim = "#7f1d1d";
    hair = "#451a03";
  } else if (type === "mine") {
    shirt = "#475569";
    trim = "#94a3b8";
    hair = "#1e293b";
  } else if (type === "butcher") {
    shirt = "#f8fafc";
    trim = "#ef4444";
    hair = "#713f12";
  } else if (type === "kitchen") {
    shirt = "#f8fafc";
    trim = "#fbbf24";
    hair = "#92400e";
  } else if (type === "smith") {
    shirt = "#78350f";
    trim = "#1e293b";
    hair = "#1c1917";
  } else if (type === "camp") {
    shirt = "#1e40af";
    trim = "#fbbf24";
  } else if (type === "baby") {
    shirt = "#fde047";
    trim = "#f59e0b";
  } else if (type === "merchant") {
    shirt = "#7e22ce";
    trim = "#fbbf24";
    hair = "#e2e8f0";
  } else if (type === "zombie") {
    shirt = "#365314";
    trim = "#1a2e05";
    skin = "#4ade80";
    hair = "#14532d";
  } else if (type === "boss") {
    shirt = "#7f1d1d";
    trim = "#450a0a";
    skin = "#22c55e";
    hair = "#090d16";
  } else if (type.startsWith("soldier")) {
    const p0 = { shirt: "#92400e", trim: "#fde68a", helm: "#78350f" };
    const p1 = { shirt: "#b45309", trim: "#fef3c7", helm: "#92400e" };
    const p2 = { shirt: "#94a3b8", trim: "#f8fafc", helm: "#cbd5e1" };
    const p3 = { shirt: "#06b6d4", trim: "#cffafe", helm: "#22d3ee" };
    const p4 = { shirt: "#9333ea", trim: "#f3e8ff", helm: "#c084fc" };
    const armorPalettes = new Array(p0, p1, p2, p3, p4);
    const idx = Math.min(4, parseInt(type.split("_")[1] || "0", 10));
    shirt = armorPalettes[idx].shirt;
    trim = armorPalettes[idx].trim;
    hair = armorPalettes[idx].helm;
  }

  pxRect(context, -4, -3 + bob, 8, 7, shirt);
  pxRect(context, -4, 0 + bob, 8, 2, trim);

  pxRect(context, -5, -2 + bob, 2, 5, skin);
  pxRect(context, 3, -2 + bob, 2, 5, skin);

  pxRect(context, -3, -9 + bob, 6, 6, skin);
  pxRect(context, 1, -7 + bob, 1, 1, type === "zombie" || type === "boss" ? "#ef4444" : "#0f172a");

  if (type === "mine") {
    pxRect(context, -4, -11 + bob, 8, 2, "#eab308");
    pxRect(context, 2, -11 + bob, 2, 2, "#fef08a");
  } else if (type === "kitchen") {
    pxRect(context, -3, -13 + bob, 6, 4, "#ffffff");
  } else if (type === "merchant") {
    pxRect(context, -5, -11 + bob, 10, 2, "#fbbf24");
    pxRect(context, -3, -13 + bob, 6, 2, "#6b21a8");
  } else if (type.startsWith("soldier")) {
    pxRect(context, -4, -11 + bob, 8, 3, hair);
    pxRect(context, -4, -8 + bob, 2, 3, hair);
  } else {
    pxRect(context, -3, -10 + bob, 6, 2, hair);
  }

  if (type === "lumberjack") {
    pxRect(context, 4, -8 + bob, 1, 10, "#92400e");
    pxRect(context, 4, -9 + bob, 4, 3, "#cbd5e1");
  } else if (type === "mine") {
    pxRect(context, 4, -7 + bob, 1, 9, "#92400e");
    pxRect(context, 2, -8 + bob, 6, 2, "#38bdf8");
  } else if (type === "butcher") {
    pxRect(context, 4, -5 + bob, 3, 4, "#e2e8f0");
  } else if (type === "smith") {
    pxRect(context, 4, -6 + bob, 1, 7, "#78350f");
    pxRect(context, 3, -7 + bob, 4, 3, "#475569");
  } else if (type.startsWith("soldier")) {
    pxRect(context, -6, -3 + bob, 3, 6, trim);
    pxRect(context, 5, -9 + bob, 2, 10, "#f8fafc");
    pxRect(context, 4, -1 + bob, 4, 1, "#fbbf24");
  } else if (type === "zombie" || type === "boss") {
    pxRect(context, 3, -3 + bob, 5, 2, skin);
  }
  context.restore();
};
