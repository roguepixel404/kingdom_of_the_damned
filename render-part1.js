// render-part1.js - Canvas sizing, sprites, expanded courtyard math & animated agents
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

let canvasWidth = 1280;
let canvasHeight = 720;
let visualAgents = [];
let visualZombies = [];
let visualBullets = [];
let visualDrops = [];
let cameraShakeTimer = 0;

const SPRITES = {};
const BUILDING_HITBOXES = {};
const CAMP_HITBOXES = [];
const NEIGHBOR_HITBOXES = [];
let selectedCampId = null;

function resizeCanvas() {
  if (!canvas) return;
  const parent = canvas.parentElement;
  if (!parent) return;
  canvasWidth = parent.clientWidth || window.innerWidth;
  canvasHeight = parent.clientHeight || window.innerHeight;
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
}
window.addEventListener("resize", resizeCanvas);

function createPixelCanvas(w, h, drawFn) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  drawFn(x, w, h);
  return c;
}

function buildLocalSprites() {
  SPRITES.adult = createPixelCanvas(16, 16, (x) => {
    x.fillStyle = "#f1c27d"; x.fillRect(5, 2, 6, 5);
    x.fillStyle = "#3b82f6"; x.fillRect(4, 7, 8, 5);
    x.fillStyle = "#1e293b"; x.fillRect(5, 12, 2, 4); x.fillRect(9, 12, 2, 4);
  });
  SPRITES.baby = createPixelCanvas(16, 16, (x) => {
    x.fillStyle = "#f1c27d"; x.fillRect(6, 5, 4, 4);
    x.fillStyle = "#a855f7"; x.fillRect(5, 9, 6, 4);
    x.fillStyle = "#334155"; x.fillRect(6, 13, 2, 2); x.fillRect(8, 13, 2, 2);
  });
  SPRITES.soldier = createPixelCanvas(16, 16, (x) => {
    x.fillStyle = "#94a3b8"; x.fillRect(5, 1, 6, 5);
    x.fillStyle = "#f1c27d"; x.fillRect(6, 3, 4, 3);
    x.fillStyle = "#dc2626"; x.fillRect(4, 6, 8, 6);
    x.fillStyle = "#e2e8f0"; x.fillRect(12, 3, 2, 9);
    x.fillStyle = "#0f172a"; x.fillRect(5, 12, 2, 4); x.fillRect(9, 12, 2, 4);
  });
  SPRITES.zombie = createPixelCanvas(16, 16, (x) => {
    x.fillStyle = "#4d7c0f"; x.fillRect(5, 2, 6, 5);
    x.fillStyle = "#dc2626"; x.fillRect(6, 4, 1, 1); x.fillRect(9, 4, 1, 1);
    x.fillStyle = "#365314"; x.fillRect(4, 7, 8, 5);
    x.fillStyle = "#1a2e05"; x.fillRect(5, 12, 2, 4); x.fillRect(9, 12, 2, 4);
  });
  SPRITES.boss = createPixelCanvas(24, 24, (x) => {
    x.fillStyle = "#581c87"; x.fillRect(6, 2, 12, 7);
    x.fillStyle = "#ef4444"; x.fillRect(8, 5, 2, 2); x.fillRect(14, 5, 2, 2);
    x.fillStyle = "#3b0764"; x.fillRect(4, 9, 16, 9);
    x.fillStyle = "#1e1b4b"; x.fillRect(6, 18, 4, 6); x.fillRect(14, 18, 4, 6);
  });
  SPRITES.merchant = createPixelCanvas(16, 16, (x) => {
    x.fillStyle = "#f59e0b"; x.fillRect(4, 1, 8, 2);
    x.fillStyle = "#f1c27d"; x.fillRect(5, 3, 6, 4);
    x.fillStyle = "#7c2d12"; x.fillRect(4, 7, 8, 5);
    x.fillStyle = "#1e293b"; x.fillRect(5, 12, 2, 4); x.fillRect(9, 12, 2, 4);
  });
}

function getCameraZoom() {
  if (!game) return 1;
  const scopeLvl = game.levels.telescope || 0;
  const info = typeof getTelescopeTierInfo === "function" ? getTelescopeTierInfo(scopeLvl) : null;
  const scopeZoom = info ? info.zoom : 1;
  const wallShrink = 1 - Math.min(0.24, (game.wallIndex || 0) * 0.055);
  return Math.max(0.18, scopeZoom * wallShrink);
}

function getWallBounds() {
  const cx = canvasWidth / 2;
  const cy = canvasHeight / 2;
  const wallIdx = game ? (game.wallIndex || 0) : 0;
  const scale = 0.72 + wallIdx * 0.14;
  const w = Math.min(canvasWidth * 1.35, Math.max(460, canvasWidth * 0.62) * scale);
  const h = Math.min(canvasHeight * 1.35, Math.max(320, canvasHeight * 0.64) * scale);
  return {
    cx,
    cy,
    left: cx - w / 2,
    right: cx + w / 2,
    top: cy - h / 2,
    bottom: cy + h / 2,
    w,
    h
  };
}

function getCampWorldPos(camp, wb) {
  const angle = camp.angle || 0;
  const dist = camp.dist || 260;
  const rx = (wb.w / 2) + dist;
  const ry = (wb.h / 2) + dist * 0.78;
  return {
    x: wb.cx + Math.cos(angle) * rx,
    y: wb.cy + Math.sin(angle) * ry
  };
}

function getNeighborWorldPos(idx, wb) {
  const angles = [-2.45, -0.68, 2.45, 0.68, -1.57, 1.57, -2.9, 0.25];
  const ang = angles[idx % angles.length] + Math.floor(idx / angles.length) * 0.35;
  const ring = Math.floor(idx / angles.length);
  const rx = (wb.w / 2) + 460 + ring * 240;
  const ry = (wb.h / 2) + 370 + ring * 190;
  return {
    x: wb.cx + Math.cos(ang) * rx,
    y: wb.cy + Math.sin(ang) * ry
  };
}

function triggerCameraShake(dur = 0.25) {
  if (settings && settings.screenShake) {
    cameraShakeTimer = Math.max(cameraShakeTimer, dur);
  }
}

function spawnLootDrops(x, y, resObj) {
  if (!resObj) return;
  const icons = {
    wood: "🪵", stone: "🪨", coal: "⚫", rawMeat: "🥩", meals: "🍲",
    iron: "⛓️", copper: "🥉", diamond: "💎", uranium: "☢️", plutonium: "⚛️"
  };
  let offset = 0;
  for (const [k, v] of Object.entries(resObj)) {
    if (v > 0) {
      visualDrops.push({
        x: x + offset * 14,
        y: y - 8,
        text: `+${Math.round(v)} ${icons[k] || k}`,
        life: 1.8
      });
      offset++;
    }
  }
}

function syncVisualAgents(dt) {
  if (!game) return;
  const wb = getWallBounds();
  const desiredCount = Math.min(85, (game.adults || 0) + (game.babies || 0) + (game.soldiers || 0));

  while (visualAgents.length < desiredCount) {
    visualAgents.push({
      x: wb.cx + (Math.random() - 0.5) * (wb.w * 0.5),
      y: wb.cy + (Math.random() - 0.5) * (wb.h * 0.5),
      tx: wb.cx,
      ty: wb.cy,
      role: "adult",
      timer: Math.random() * 2
    });
  }
  if (visualAgents.length > desiredCount) {
    visualAgents.length = desiredCount;
  }

  let sLeft = Math.min(35, game.soldiers || 0);
  let bLeft = Math.min(15, game.babies || 0);
  const raid = game.activeRaid;
  let raidTarget = null;
  if (raid && raid.campId) {
    const camp = (game.abandonedCamps || []).find(c => c.id === raid.campId);
    if (camp) raidTarget = getCampWorldPos(camp, wb);
  }

  for (let i = 0; i < visualAgents.length; i++) {
    const a = visualAgents[i];
    if (sLeft > 0) {
      a.role = "soldier";
      sLeft--;
    } else if (bLeft > 0) {
      a.role = "baby";
      bLeft--;
    } else {
      a.role = "adult";
    }

    a.timer -= dt;
    if (a.role === "soldier" && raidTarget && raid && raid.phase !== "done") {
      const ang = (i * 1.1) % (Math.PI * 2);
      const radius = raid.phase === "fighting" ? 26 : 18;
      a.tx = raidTarget.x + Math.cos(ang + performance.now() * 0.004) * radius;
      a.ty = raidTarget.y + Math.sin(ang + performance.now() * 0.004) * radius;
    } else if (a.timer <= 0) {
      a.timer = 1.8 + Math.random() * 2.5;
      if (a.role === "soldier") {
        const side = i % 4;
        const pad = 26;
        if (side === 0) { a.tx = wb.left + Math.random() * wb.w; a.ty = wb.top - pad; }
        else if (side === 1) { a.tx = wb.left + Math.random() * wb.w; a.ty = wb.bottom + pad; }
        else if (side === 2) { a.tx = wb.left - pad; a.ty = wb.top + Math.random() * wb.h; }
        else { a.tx = wb.right + pad; a.ty = wb.top + Math.random() * wb.h; }
      } else {
        a.tx = wb.left + 44 + Math.random() * Math.max(40, wb.w - 88);
        a.ty = wb.top + 44 + Math.random() * Math.max(40, wb.h - 88);
      }
    }

    const dx = a.tx - a.x;
    const dy = a.ty - a.y;
    const dist = Math.hypot(dx, dy);
    const speed = (a.role === "soldier" && raidTarget) ? 145 : 46;
    if (dist > 2) {
      a.x += (dx / dist) * Math.min(dist, speed * dt);
      a.y += (dy / dist) * Math.min(dist, speed * dt);
    }
  }

  for (let i = visualDrops.length - 1; i >= 0; i--) {
    visualDrops[i].y -= 18 * dt;
    visualDrops[i].life -= dt;
    if (visualDrops[i].life <= 0) visualDrops.splice(i, 1);
  }
  if (cameraShakeTimer > 0) cameraShakeTimer = Math.max(0, cameraShakeTimer - dt);
}
