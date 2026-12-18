// ============================================================================
// render-part1.js - Canvas Setup, Camera Zoom/Pan, Visual Agents & 16-Bit Art
// ============================================================================

const canvas = document.getElementById("kingdom-canvas");
const ctx = canvas ? canvas.getContext("2d") : null;

let visualCivilians = [];
let visualSoldiers = [];
let particles = [];
let floatingTexts = [];
let selectedCampId = null;

window.cameraPan = window.cameraPan || { x: 0, y: 0 };
window.cameraZoomOverride = window.cameraZoomOverride || null;
let isDraggingCanvas = false;
let dragMoved = false;
let dragStart = { x: 0, y: 0 };

function resizeCanvas() {
  if (!canvas) return;
  const wrap = canvas.parentElement;
  if (wrap) {
    canvas.width = Math.max(300, wrap.clientWidth);
    canvas.height = Math.max(300, wrap.clientHeight);
  } else {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
}
window.addEventListener("resize", resizeCanvas);

function getWallBounds() {
  const cw = canvas ? canvas.width || 800 : 800;
  const ch = canvas ? canvas.height || 600 : 600;
  const tier = game ? Math.min(10, game.wallIndex || 0) : 0;
  const scale = 1 + tier * 0.22;
  const baseW = Math.min(cw * 0.72, 620) * scale;
  const baseH = Math.min(ch * 0.72, 480) * scale;
  const cx = cw / 2;
  const cy = ch / 2;
  return {
    x: cx - baseW / 2,
    y: cy - baseH / 2,
    w: baseW,
    h: baseH,
    cx: cx,
    cy: cy,
    left: cx - baseW / 2,
    right: cx + baseW / 2,
    top: cy - baseH / 2,
    bottom: cy + baseH / 2
  };
}

function getCameraZoom() {
  if (window.cameraZoomOverride) return window.cameraZoomOverride;
  if (!game) return 1;
  const tier = Math.min(10, game.wallIndex || 0);
  return Math.max(0.35, 1 / (1 + tier * 0.14));
}

function screenToWorld(sx, sy) {
  const wb = getWallBounds();
  const zoom = getCameraZoom();
  const pan = window.cameraPan || { x: 0, y: 0 };
  return {
    x: (sx - wb.cx) / zoom - pan.x + wb.cx,
    y: (sy - wb.cy) / zoom - pan.y + wb.cy
  };
}

function getNeighborWorldPos(idx, total) {
  const wb = getWallBounds();
  const angle = (idx / Math.max(1, total)) * Math.PI * 2 + 0.45;
  const dist = Math.hypot(wb.w, wb.h) * 0.65 + 420 + (idx % 3) * 180;
  return {
    x: wb.cx + Math.cos(angle) * dist,
    y: wb.cy + Math.sin(angle) * dist
  };
}

function spawnParticles(x, y, color, count = 6) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 25 + Math.random() * 55;
    particles.push({
      x: x,
      y: y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      color: color,
      size: 2 + Math.random() * 2,
      life: 0.35 + Math.random() * 0.3
    });
  }
}

function spawnFloatingText(x, y, text, color = "#fde047") {
  const s = typeof settings !== "undefined" ? settings : { showFloatingText: true };
  if (s.showFloatingText === false) return;
  floatingTexts.push({
    x: x,
    y: y,
    text: text,
    color: color,
    life: 1.0
  });
}

function syncVisualAgents(dt) {
  if (!game) return;
  const safeDt = isPaused || game.gameOver ? 0 : Math.min(dt || 0.016, 0.1);
  const wb = getWallBounds();

  // 1. Sync Civilians
  const desiredCivs = Math.min(60, game.civilians || 0);
  while (visualCivilians.length < desiredCivs) {
    visualCivilians.push({
      x: wb.cx + (Math.random() - 0.5) * (wb.w * 0.5),
      y: wb.cy + (Math.random() - 0.5) * (wb.h * 0.5),
      tx: wb.cx,
      ty: wb.cy,
      role: "idle",
      dir: 1,
      sheltered: false,
      waitTimer: Math.random() * 2
    });
  }
  while (visualCivilians.length > desiredCivs) {
    visualCivilians.pop();
  }

  const rolesPool = [];
  const w = game.workers || {};
  Object.entries(w).forEach(([role, count]) => {
    for (let i = 0; i < (Number(count) || 0); i++) {
      rolesPool.push(role);
    }
  });

  const stationTargets = {
    lumberjack: { x: wb.left + 70, y: wb.top + 52 },
    mine: { x: wb.right - 70, y: wb.top + 52 },
    butcher: { x: wb.left + 70, y: wb.bottom - 52 },
    kitchen: { x: wb.right - 70, y: wb.bottom - 52 },
    camp: { x: wb.left + 70, y: wb.cy },
    smith: { x: wb.right - 70, y: wb.cy }
  };

  visualCivilians.forEach((c, idx) => {
    c.role = rolesPool[idx] || "idle";
    c.sheltered = Boolean(game.isNight);
    if (c.sheltered || safeDt <= 0) return;

    const st = stationTargets[c.role];
    if (st) {
      c.tx = st.x + Math.cos(idx * 1.7 + game.time) * 26;
      c.ty = st.y + Math.sin(idx * 1.7 + game.time) * 22;
    } else {
      c.waitTimer -= safeDt;
      if (c.waitTimer <= 0) {
        c.waitTimer = 2 + Math.random() * 3;
        c.tx = wb.cx + (Math.random() - 0.5) * (wb.w * 0.65);
        c.ty = wb.cy + (Math.random() - 0.5) * (wb.h * 0.65);
      }
    }

    const dx = c.tx - c.x;
    const dy = c.ty - c.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 2) {
      const spd = 34;
      c.x += (dx / dist) * spd * safeDt;
      c.y += (dy / dist) * spd * safeDt;
      c.dir = dx >= 0 ? 1 : -1;
    }
  });

  // 2. Sync Soldiers & Outside Wall Perimeter Patrol
  const desiredSoldiers = Math.min(60, game.soldiers || 0);
  const wallHalfThickness = (10 + Math.min(6, game.wallIndex || 0) * 2) / 2;
  const outset = wallHalfThickness + 16;
  const pLeft = wb.left - outset;
  const pRight = wb.right + outset;
  const pTop = wb.top - outset;
  const pBottom = wb.bottom + outset;
  const pW = Math.max(40, pRight - pLeft);
  const pH = Math.max(40, pBottom - pTop);
  const perim = 2 * (pW + pH);

  while (visualSoldiers.length < desiredSoldiers) {
    const idx = visualSoldiers.length;
    const dist = (idx / Math.max(1, desiredSoldiers)) * perim;
    visualSoldiers.push({
      x: pLeft + Math.min(pW, dist),
      y: pTop,
      dir: 1,
      patrolDist: dist
    });
  }
  while (visualSoldiers.length > desiredSoldiers) {
    visualSoldiers.pop();
  }

  const raid = game.activeRaid && game.activeRaid.active ? game.activeRaid : null;
  const patrolSpeed = game.isNight ? 52 : 28;

  visualSoldiers.forEach((s, idx) => {
    if (raid) {
      // March to Abandoned Camp during active raid
      const angle = (idx / Math.max(1, visualSoldiers.length)) * Math.PI * 2;
      const rx = raid.x + Math.cos(angle) * 24;
      const ry = raid.y + Math.sin(angle) * 24;
      const dx = rx - s.x;
      const dy = ry - s.y;
      const d = Math.hypot(dx, dy);
      if (d > 3 && safeDt > 0) {
        const spd = 68;
        s.x += (dx / d) * spd * safeDt;
        s.y += (dy / d) * spd * safeDt;
        s.dir = dx >= 0 ? 1 : -1;
      }
      return;
    }

    // Smoothly space and march clockwise around the OUTSIDE of the walls
    const targetSpacingDist = (idx / Math.max(1, visualSoldiers.length)) * perim;
    if (typeof s.patrolDist !== "number") s.patrolDist = targetSpacingDist;
    s.patrolDist = (s.patrolDist + patrolSpeed * safeDt) % perim;

    // Gently nudge spacing so newly trained soldiers fall into formation
    const idealDist = (targetSpacingDist + (game.time || 0) * patrolSpeed) % perim;
    let diff = idealDist - s.patrolDist;
    if (diff > perim / 2) diff -= perim;
    if (diff < -perim / 2) diff += perim;
    s.patrolDist = (s.patrolDist + diff * Math.min(1, safeDt * 2) + perim) % perim;

    const d = s.patrolDist;
    let tx = pLeft;
    let ty = pTop;
    let facing = 1;

    if (d < pW) {
      // Top outer wall: left -> right
      tx = pLeft + d;
      ty = pTop;
      facing = 1;
    } else if (d < pW + pH) {
      // Right outer wall: top -> bottom
      tx = pRight;
      ty = pTop + (d - pW);
      facing = 1;
    } else if (d < 2 * pW + pH) {
      // Bottom outer wall: right -> left
      tx = pRight - (d - (pW + pH));
      ty = pBottom;
      facing = -1;
    } else {
      // Left outer wall: bottom -> top
      tx = pLeft;
      ty = pBottom - (d - (2 * pW + pH));
      facing = -1;
    }

    const dx = tx - s.x;
    const dy = ty - s.y;
    const stepDist = Math.hypot(dx, dy);
    if (stepDist > 120 || safeDt <= 0) {
      s.x = tx;
      s.y = ty;
      s.dir = facing;
    } else if (stepDist > 0.5) {
      const moveSpd = Math.max(patrolSpeed * 1.4, stepDist * 4);
      s.x += (dx / stepDist) * Math.min(stepDist, moveSpd * safeDt);
      s.y += (dy / stepDist) * Math.min(stepDist, moveSpd * safeDt);
      s.dir = Math.abs(dx) > 0.5 ? (dx >= 0 ? 1 : -1) : facing;
    }
  });
}

// ============================================================================
// 16-BIT PIXEL ART STRUCTURE RENDERERS
// ============================================================================

function draw16BitHouse(ctx, x, y, variant = 0) {
  const roofs = ["#991b1b", "#9a3412", "#1e40af", "#5b21b6"];
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x + 2, y + 24, 34, 6);
  ctx.fillStyle = "#78350f";
  ctx.fillRect(x + 4, y + 12, 30, 16);
  ctx.fillStyle = roofs[variant % roofs.length];
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 13);
  ctx.lineTo(x + 19, y + 1);
  ctx.lineTo(x + 37, y + 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#451a03";
  ctx.fillRect(x + 16, y + 18, 6, 10);
  ctx.fillStyle = game && game.isNight ? "#fde047" : "#38bdf8";
  ctx.fillRect(x + 8, y + 16, 5, 5);
  ctx.fillRect(x + 25, y + 16, 5, 5);
}

function draw16BitTower(ctx, x, y) {
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(x + 2, y + 24, 26, 6);
  ctx.fillStyle = "#475569";
  ctx.fillRect(x + 4, y + 6, 20, 22);
  ctx.fillStyle = "#64748b";
  ctx.fillRect(x + 2, y + 2, 24, 6);
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(x + 11, y + 11, 6, 8);
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(x + 12, y - 2, 4, 4);
}

function draw16BitShrine(ctx, x, y) {
  ctx.fillStyle = "#334155";
  ctx.fillRect(x + 4, y + 18, 20, 6);
  ctx.fillStyle = "#d97706";
  ctx.fillRect(x + 8, y + 6, 12, 12);
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(x + 11, y + 2, 6, 5);
}

function draw16BitStation(ctx, key, x, y, w, h) {
  const colors = {
    lumberjack: ["#713f12", "#92400e"],
    mine: ["#334155", "#1e293b"],
    butcher: ["#7f1d1d", "#991b1b"],
    kitchen: ["#78350f", "#b45309"],
    camp: ["#1e3a8a", "#1d4ed8"],
    smith: ["#4c1d95", "#6d28d9"]
  };
  const [bg, roof] = colors[key] || ["#334155", "#475569"];
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x + 3, y + 4, w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = roof;
  ctx.fillRect(x, y, w, 10);
}

function draw16BitSupport(ctx, key, x, y, w, h, active) {
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x + 3, y + 4, w, h);
  if (key === "hospital") {
    ctx.fillStyle = "#065f46";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(x + w / 2 - 2, y + 6, 4, 12);
    ctx.fillRect(x + w / 2 - 6, y + 10, 12, 4);
  } else if (key === "reactor") {
    ctx.fillStyle = "#164e63";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = active ? "#22d3ee" : "#475569";
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 12, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === "telescope") {
    ctx.fillStyle = "#312e81";
    ctx.fillRect(x + 12, y + 4, w - 24, h - 18);
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(x + w / 2 - 2, y + 2, 16, 5);
  }
}

function draw16BitMerchantWagon(ctx, x, y) {
  ctx.fillStyle = "#78350f";
  ctx.fillRect(x - 16, y - 6, 32, 14);
  ctx.fillStyle = "#9333ea";
  ctx.fillRect(x - 14, y - 14, 28, 9);
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(x - 10, y + 9, 5, 0, Math.PI * 2);
  ctx.arc(x + 10, y + 9, 5, 0, Math.PI * 2);
  ctx.fill();
}

function draw16BitOutpost(ctx, x, y, w, h, tier, isRaided) {
  ctx.fillStyle = "#451a03";
  ctx.fillRect(x + 6, y + 8, w - 12, h - 16);
  ctx.strokeStyle = isRaided ? "#ef4444" : "#92400e";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 6, y + 8, w - 12, h - 16);
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 5, 0, Math.PI * 2);
  ctx.fill();
}

// ============================================================================
// CANVAS PAN & ZOOM HANDLERS
// ============================================================================

if (canvas) {
  canvas.addEventListener("mousedown", (e) => {
    isDraggingCanvas = true;
    dragMoved = false;
    dragStart = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener("mousemove", (e) => {
    if (!isDraggingCanvas) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    if (Math.hypot(dx, dy) > 4) dragMoved = true;
    const zoom = getCameraZoom();
    window.cameraPan.x += dx / zoom;
    window.cameraPan.y += dy / zoom;
    dragStart = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener("mouseup", () => {
    isDraggingCanvas = false;
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const cur = getCameraZoom();
    const scopeInfo = typeof getTelescopeTierInfo === "function"
      ? getTelescopeTierInfo(game ? game.telescopeLevel || 1 : 1)
      : { zoomMin: 0.35 };
    const minZ = Math.min(0.35, scopeInfo.zoomMin || 0.35);
    const next = Math.max(minZ, Math.min(1.6, cur * (e.deltaY < 0 ? 1.1 : 0.9)));
    window.cameraZoomOverride = next;
  }, { passive: false });
}
