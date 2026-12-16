// render-part2.js - Canvas world rendering, 16-bit structures, expanded courtyard & drag/click handlers

const BUILDING_HITBOXES = {};
const NEIGHBOR_HITBOXES = [];
const CAMP_HITBOXES = [];

function getCampWorldPos(camp, wb) {
  if (typeof camp.angle === "number" && typeof camp.dist === "number") {
    return {
      x: wb.cx + Math.cos(camp.angle) * camp.dist,
      y: wb.cy + Math.sin(camp.angle) * camp.dist
    };
  }
  return { x: camp.x || wb.cx + 320, y: camp.y || wb.cy };
}

function drawBuildingBox(key, label, x, y, w, h, color, borderColor, levelText = "") {
  BUILDING_HITBOXES[key] = { x, y, w, h, label };

  if (typeof draw16BitStation === "function" && ["lumberjack", "mine", "butcher", "kitchen", "camp", "smith"].includes(key)) {
    draw16BitStation(ctx, key, x, y, w, h);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  } else if (typeof draw16BitSupport === "function" && ["hospital", "reactor", "telescope"].includes(key)) {
    draw16BitSupport(ctx, key, x, y, w, h, levelText === "ON");
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  } else {
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(x + 3, y + 4, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  ctx.fillStyle = "rgba(10, 12, 18, 0.82)";
  ctx.fillRect(x + 2, y + h - 18, w - 4, 16);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 10px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${label} ${levelText}`, x + w / 2, y + h - 6);
}

function drawNeighborKingdoms() {
  NEIGHBOR_HITBOXES.length = 0;
  if (!Array.isArray(onlineNeighbors) || onlineNeighbors.length === 0) return;

  const wallColors = ["#854d0e", "#64748b", "#94a3b8", "#38bdf8", "#a855f7"];
  const wallNames = ["Wood", "Stone", "Iron", "Diamond", "Plutonium"];

  onlineNeighbors.forEach((n, idx) => {
    const pos = typeof getNeighborWorldPos === "function"
      ? getNeighborWorldPos(idx, onlineNeighbors.length)
      : { x: 800 + idx * 240, y: 200 };
    const wIdx = Math.max(0, Math.min(4, Number(n.wall_index) || 0));
    const size = 140 + wIdx * 24;
    const left = pos.x - size / 2;
    const top = pos.y - size / 2;

    NEIGHBOR_HITBOXES.push({
      playerId: n.player_id,
      data: n,
      x: left - 16,
      y: top - 34,
      w: size + 32,
      h: size + 58
    });

    ctx.fillStyle = "rgba(30, 58, 138, 0.14)";
    ctx.fillRect(left - 18, top - 18, size + 36, size + 36);

    ctx.fillStyle = n.is_night ? "#0f172a" : "#14532d";
    ctx.fillRect(left, top, size, size);

    ctx.strokeStyle = wallColors[wIdx];
    ctx.lineWidth = 5;
    ctx.strokeRect(left, top, size, size);

    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 7, 0, Math.PI * 2);
    ctx.fill();

    const homesToDraw = Math.min(8, Math.max(1, Number(n.homes) || 2));
    for (let h = 0; h < homesToDraw; h++) {
      const ang = (h / homesToDraw) * Math.PI * 2;
      const hx = pos.x + Math.cos(ang) * (size * 0.28) - 18;
      const hy = pos.y + Math.sin(ang) * (size * 0.28) - 14;
      if (typeof draw16BitHouse === "function") {
        draw16BitHouse(ctx, hx, hy, h);
      }
    }

    const towersToDraw = Math.min(4, Math.max(0, Number(n.towers) || 0));
    const corners = [
      [left - 14, top - 14],
      [left + size - 14, top - 14],
      [left - 14, top + size - 14],
      [left + size - 14, top + size - 14]
    ];
    for (let t = 0; t < towersToDraw; t++) {
      if (typeof draw16BitTower === "function") {
        draw16BitTower(ctx, corners[t][0], corners[t][1]);
      }
    }

    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.fillRect(pos.x - 86, top - 44, 172, 34);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pos.x - 86, top - 44, 172, 34);

    ctx.fillStyle = "#4ade80";
    ctx.font = "bold 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`🟢 ONLINE • ${n.name || "Ally"}`, pos.x, top - 30);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "10px Inter, sans-serif";
    ctx.fillText(`Day ${n.day || 1} • Pop ${n.pop || 0} • ${wallNames[wIdx]} Wall`, pos.x, top - 16);
  });
}

function drawAbandonedCamps(wb) {
  CAMP_HITBOXES.length = 0;
  if (!game || !Array.isArray(game.abandonedCamps)) return;

  const animFrame = Math.floor(performance.now() / 320) % 2;

  game.abandonedCamps.forEach((camp) => {
    if (camp.cleared) return;
    const pos = getCampWorldPos(camp, wb);
    camp.x = pos.x;
    camp.y = pos.y;
    const isSelected = camp.id === selectedCampId;
    const isBeingRaided = game.activeRaid && game.activeRaid.campId === camp.id;
    const w = 84;
    const h = 58;
    const x = pos.x - w / 2;
    const y = pos.y - h / 2;

    CAMP_HITBOXES.push({ id: camp.id, x, y, w, h });

    ctx.fillStyle = isBeingRaided ? "rgba(220, 38, 38, 0.22)" : "rgba(120, 53, 15, 0.16)";
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 48, 0, Math.PI * 2);
    ctx.fill();

    if (typeof draw16BitOutpost === "function") {
      draw16BitOutpost(ctx, x, y, w, h, camp.tier || 1, isBeingRaided);
    }

    if (isSelected || isBeingRaided) {
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
    }

    if (typeof drawUnitSprite === "function") {
      drawUnitSprite(ctx, "zombie", animFrame, x - 8, y + h - 10, 1.15, 1);
      drawUnitSprite(ctx, "zombie", (animFrame + 1) % 2, x + w + 8, y + 14, 1.15, -1);
    }

    ctx.fillStyle = "#fef3c7";
    ctx.font = "bold 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`⛺ ${camp.name}`, pos.x, y - 8);
    ctx.fillStyle = "#fca5a5";
    ctx.fillText(`Lv.${camp.tier} • ${Math.max(0, Math.ceil(camp.zombieHp))}/${camp.maxZombieHp} HP`, pos.x, y + h + 13);

    if (camp.maxZombieHp > 0) {
      const pct = Math.max(0, Math.min(1, camp.zombieHp / camp.maxZombieHp));
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(x + 6, y + h - 9, w - 12, 5);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(x + 6, y + h - 9, (w - 12) * pct, 5);
    }
  });
}

function renderGameCanvas(dt = 0.016) {
  if (!canvas || !ctx) return;
  if (canvas.width < 10 || canvas.height < 10) {
    if (typeof resizeCanvas === "function") resizeCanvas();
  }

  const cw = canvas.width || 800;
  const ch = canvas.height || 600;
  ctx.clearRect(0, 0, cw, ch);

  if (!game) {
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, cw, ch);
    return;
  }

  const isNight = Boolean(game.isNight);
  ctx.fillStyle = isNight ? "#070b14" : "#132a1c";
  ctx.fillRect(0, 0, cw, ch);

  const zoom = typeof getCameraZoom === "function" ? getCameraZoom() : 1;
  const pan = window.cameraPan || { x: 0, y: 0 };
  const rawWb = typeof getWallBounds === "function"
    ? getWallBounds()
    : { x: cw * 0.15, y: ch * 0.15, w: cw * 0.7, h: ch * 0.7, cx: cw / 2, cy: ch / 2 };

  const wb = {
    ...rawWb,
    left: rawWb.x,
    top: rawWb.y,
    right: rawWb.x + rawWb.w,
    bottom: rawWb.y + rawWb.h
  };

  ctx.save();
  ctx.translate(wb.cx, wb.cy);
  ctx.scale(zoom, zoom);
  ctx.translate(pan.x, pan.y);
  ctx.translate(-wb.cx, -wb.cy);

  // Expanded wilderness grid lines to support 5x walls, drag panning & scroll zoom-out
  ctx.strokeStyle = isNight ? "rgba(30, 41, 59, 0.35)" : "rgba(34, 197, 94, 0.08)";
  ctx.lineWidth = 1;
  const gridStep = 100;
  const span = Math.max(5500, Math.ceil(Math.max(wb.w, wb.h) * 3.0));
  for (let gx = wb.cx - span; gx <= wb.cx + span; gx += gridStep) {
    ctx.beginPath(); ctx.moveTo(gx, wb.cy - span); ctx.lineTo(gx, wb.cy + span); ctx.stroke();
  }
  for (let gy = wb.cy - span; gy <= wb.cy + span; gy += gridStep) {
    ctx.beginPath(); ctx.moveTo(wb.cx - span, gy); ctx.lineTo(wb.cx + span, gy); ctx.stroke();
  }

  drawNeighborKingdoms();
  drawAbandonedCamps(wb);

  // Courtyard ground with 16-bit cobblestone cross-paths
  ctx.fillStyle = isNight ? "#0f172a" : "#1b4332";
  ctx.fillRect(wb.left, wb.top, wb.w, wb.h);
  ctx.fillStyle = isNight ? "#1e293b" : "#2d5a43";
  ctx.fillRect(wb.cx - 18, wb.top + 10, 36, wb.h - 20);
  ctx.fillRect(wb.left + 10, wb.cy - 16, wb.w - 20, 32);

  // Perimeter Wall
  const wallColors = ["#92400e", "#64748b", "#cbd5e1", "#38bdf8", "#c084fc"];
  ctx.strokeStyle = wallColors[game.wallIndex || 0] || "#92400e";
  ctx.lineWidth = 10 + (game.wallIndex || 0) * 2;
  ctx.strokeRect(wb.left, wb.top, wb.w, wb.h);
  // 16-Bit Watchtowers on corners & wall midpoints
  const towerPositions = [
    [wb.left - 14, wb.top - 14],
    [wb.right - 14, wb.top - 14],
    [wb.left - 14, wb.bottom - 14],
    [wb.right - 14, wb.bottom - 14],
    [wb.cx - 14, wb.top - 16],
    [wb.cx - 14, wb.bottom - 12],
    [wb.left - 16, wb.cy - 14],
    [wb.right - 12, wb.cy - 14]
  ];
  for (let t = 0; t < Math.min(towerPositions.length, game.towers || 0); t++) {
    const [tx, ty] = towerPositions[t];
    if (typeof draw16BitTower === "function") {
      draw16BitTower(ctx, tx, ty);
    }
  }

  // Central Campfire with stone ring & flickering pixel flames
  const flicker = Math.floor(performance.now() / 160) % 2;
  ctx.fillStyle = "rgba(249, 115, 22, 0.22)";
  ctx.beginPath();
  ctx.arc(wb.cx, wb.cy, 34 + flicker * 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#64748b";
  ctx.fillRect(wb.cx - 12, wb.cy - 8, 24, 16);
  ctx.fillStyle = "#78350f";
  ctx.fillRect(wb.cx - 8, wb.cy - 2, 16, 6);
  ctx.fillStyle = "#f97316";
  ctx.fillRect(wb.cx - 6, wb.cy - 8 - flicker * 2, 12, 8);
  ctx.fillStyle = "#fde047";
  ctx.fillRect(wb.cx - 3, wb.cy - 6 - flicker * 2, 6, 5);

  // Work Stations anchored cleanly to inner wall edges/corners
  Object.keys(BUILDING_HITBOXES).forEach((k) => delete BUILDING_HITBOXES[k]);
  const pad = 22;
  const bw = 96;
  const bh = 52;

  drawBuildingBox("lumberjack", "🪓 Lumber", wb.left + pad, wb.top + pad, bw, bh, "#713f12", "#f59e0b", `Lv.${game.levels.lumberjack} (${game.workers.lumberjack})`);
  drawBuildingBox("mine", "⛏️ Mine", wb.right - bw - pad, wb.top + pad, bw, bh, "#334155", "#94a3b8", `Lv.${game.levels.mine} (${game.workers.mine})`);
  drawBuildingBox("butcher", "🥩 Butcher", wb.left + pad, wb.bottom - bh - pad, bw, bh, "#7f1d1d", "#f87171", `Lv.${game.levels.butcher} (${game.workers.butcher})`);
  drawBuildingBox("kitchen", "🍲 Kitchen", wb.right - bw - pad, wb.bottom - bh - pad, bw, bh, "#78350f", "#fbbf24", `Lv.${game.levels.kitchen} (${game.workers.kitchen})`);

  if (game.campBuilt) {
    drawBuildingBox("camp", "⚔️ Barracks", wb.left + pad, wb.cy - bh / 2, bw, bh, "#1e3a8a", "#60a5fa", `Lv.${game.levels.camp} (${game.workers.camp})`);
  }
  if (game.smithBuilt) {
    drawBuildingBox("smith", "⚒️ Smithy", wb.right - bw - pad, wb.cy - bh / 2, bw, bh, "#4c1d95", "#c084fc", `Lv.${game.levels.smith} (${game.workers.smith})`);
  }

  // Support Structures along north inner lane
  let northX = wb.cx - 150;
  const northY = wb.top + pad;
  if (game.hospitalBuilt) {
    drawBuildingBox("hospital", "🏥 Hospital", northX, northY, 88, 40, "#065f46", "#34d399", `Lv.${game.hospitalLevel}`);
    northX += 98;
  }
  if (game.reactorBuilt) {
    drawBuildingBox("reactor", "☢️ Reactor", northX, northY, 88, 40, "#164e63", "#22d3ee", game.reactorFuelTimer > 0 ? "ON" : "IDLE");
    northX += 98;
  }
  if ((game.telescopeLevel || 0) > 0) {
    drawBuildingBox("telescope", "🔭 Scope", northX, northY, 94, 40, "#312e81", "#818cf8", `Lv.${game.telescopeLevel}`);
  }

  // 16-Bit Houses arranged in a clean, non-overlapping grid inside expanded courtyard
  const totalHomes = Math.min(80, game.homes || 0);
  const cols = Math.max(3, Math.floor((wb.w - 260) / 48));
  for (let i = 0; i < totalHomes; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const hx = wb.cx - ((cols - 1) * 48) / 2 + col * 48 - 18;
    const hy = wb.cy + 46 + row * 42;
    if (hy + 30 < wb.bottom - bh - 28) {
      if (typeof draw16BitHouse === "function") {
        draw16BitHouse(ctx, hx, hy, i);
      }
    }
  }

  // 16-Bit Shrines along south-center lane
  const totalShrines = Math.min(24, game.shrines || 0);
  for (let s = 0; s < totalShrines; s++) {
    const sx = wb.cx - ((totalShrines - 1) * 38) / 2 + s * 38 - 14;
    const sy = wb.bottom - bh - 62;
    if (typeof draw16BitShrine === "function") {
      draw16BitShrine(ctx, sx, sy);
    }
  }

  // Traveling Merchant with 16-bit Caravan Wagon
  if (game.merchantActive) {
    const mx = wb.cx - 64;
    const my = wb.cy - 10;
    BUILDING_HITBOXES.merchant = { x: mx - 22, y: my - 20, w: 56, h: 44, label: "Traveling Merchant" };
    if (typeof draw16BitMerchantWagon === "function") {
      draw16BitMerchantWagon(ctx, mx - 4, my + 4);
    }
    if (typeof drawUnitSprite === "function") {
      drawUnitSprite(ctx, "merchant", Math.floor(performance.now() / 350) % 2, mx + 20, my + 8, 1.35, -1);
    }
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🛒 Merchant", mx + 6, my - 18);
  }

  // Visual Civilians with Job Uniforms & Tools + Soldiers
  const animFrame = Math.floor(performance.now() / 300) % 2;
  if (Array.isArray(visualCivilians)) {
    visualCivilians.forEach((c) => {
      if (typeof drawUnitSprite === "function") {
        drawUnitSprite(ctx, c.role || "idle", animFrame, c.x, c.y, 1.35, c.dir || 1);
      }
    });
  }
  if (Array.isArray(visualSoldiers)) {
    const sKey = `soldier_${Math.min(4, game.armorIndex || 0)}`;
    visualSoldiers.forEach((s) => {
      if (typeof drawUnitSprite === "function") {
        drawUnitSprite(ctx, sKey, animFrame, s.x, s.y, 1.4, s.dir || 1);
      }
    });
  }

  // Night Zombies
  if (isNight && Array.isArray(game.enemies)) {
    game.enemies.forEach((z, idx) => {
      const ang = (idx / Math.max(1, game.enemies.length)) * Math.PI * 2;
      const dist = Math.max(wb.w, wb.h) * 0.54 + (idx % 4) * 14;
      const zx = wb.cx + Math.cos(ang) * dist;
      const zy = wb.cy + Math.sin(ang) * dist;
      if (typeof drawUnitSprite === "function") {
        drawUnitSprite(ctx, z.isBoss ? "boss" : "zombie", animFrame, zx, zy, z.isBoss ? 1.9 : 1.35, Math.cos(ang) > 0 ? -1 : 1);
      }
    });
  }

  // Floating Texts
  if (Array.isArray(floatingTexts)) {
    ctx.font = "bold 12px Inter, sans-serif";
    ctx.textAlign = "center";
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 22 * dt;
      ft.life -= dt;
      ctx.fillStyle = ft.color || "#fde047";
      ctx.fillText(ft.text, ft.x, ft.y);
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  ctx.restore();
}
window.renderWorld = renderGameCanvas;

if (canvas) {
  canvas.addEventListener("click", (e) => {
    if (!game || isPaused || dragMoved) return;
    const rect = canvas.getBoundingClientRect();
    const pt = typeof screenToWorld === "function"
      ? screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
      : { x: e.clientX - rect.left, y: e.clientY - rect.top };

    for (const nh of NEIGHBOR_HITBOXES) {
      if (pt.x >= nh.x && pt.x <= nh.x + nh.w && pt.y >= nh.y && pt.y <= nh.y + nh.h) {
        if (typeof openNeighborInspectModal === "function") {
          openNeighborInspectModal(nh.data);
        }
        return;
      }
    }

    for (const ch of CAMP_HITBOXES) {
      if (pt.x >= ch.x && pt.x <= ch.x + ch.w && pt.y >= ch.y && pt.y <= ch.y + ch.h) {
        selectedCampId = ch.id;
        if (typeof openCampScavengeModal === "function") {
          openCampScavengeModal(ch.id);
        }
        return;
      }
    }

    const m = BUILDING_HITBOXES.merchant;
    if (m && pt.x >= m.x && pt.x <= m.x + m.w && pt.y >= m.y && pt.y <= m.y + m.h) {
      if (typeof openMerchantModal === "function") openMerchantModal();
    }
  });
}
