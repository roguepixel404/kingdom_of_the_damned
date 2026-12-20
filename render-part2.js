// render-part2.js - Canvas world rendering, 16-bit structures, telescope fog-of-war & click handlers

const BUILDING_HITBOXES = {};
const NEIGHBOR_HITBOXES = [];
const CAMP_HITBOXES = [];

function getCampMightValue(camp) {
  if (!camp) return 0;
  if (typeof camp.might === "number" && camp.might > 0) return Math.round(camp.might);
  const tier = Math.max(1, Number(camp.tier) || 1);
  const maxHp = Math.max(1, Number(camp.maxZombieHp) || (60 + tier * 55));
  const enemies = Math.max(1, Number(camp.enemies) || (3 + tier * 2));
  return Math.round(maxHp * 3.5 + enemies * 45 + tier * 120);
}

function getCampCurrentMightValue(camp) {
  const fullMight = getCampMightValue(camp);
  const maxHp = Math.max(1, Number(camp.maxZombieHp) || 1);
  const curHp = Math.max(0, Number(camp.zombieHp) || 0);
  if (curHp <= 0) return 0;
  return Math.max(1, Math.round(fullMight * (curHp / maxHp)));
}

function getCampWorldPos(camp, wb) {
  const halfDiag = Math.hypot(wb.w || 400, wb.h || 300) * 0.5;
  const tier = Math.max(1, Number(camp.tier) || 1);
  const minSafeDist = halfDiag + 180 + (tier - 1) * 280;

  if (typeof camp.angle === "number" && typeof camp.dist === "number") {
    if (camp.dist < minSafeDist) {
      camp.dist = minSafeDist + 40;
    }
    return {
      x: wb.cx + Math.cos(camp.angle) * camp.dist,
      y: wb.cy + Math.sin(camp.angle) * camp.dist
    };
  }

  let cx = camp.x || wb.cx + 320;
  let cy = camp.y || wb.cy;
  const ang = Math.atan2(cy - wb.cy, cx - wb.cx);
  const curDist = Math.hypot(cx - wb.cx, cy - wb.cy);
  if (curDist < minSafeDist) {
    const newDist = minSafeDist + 40;
    camp.angle = ang;
    camp.dist = newDist;
    cx = wb.cx + Math.cos(ang) * newDist;
    cy = wb.cy + Math.sin(ang) * newDist;
  }
  return { x: cx, y: cy };
}

function getActiveTelescopeInfo() {
  const teleLv = (typeof game !== "undefined" && game) ? (game.telescopeLevel || 0) : 0;
  if (typeof window.getTelescopeScopeStats === "function") {
    return window.getTelescopeScopeStats(teleLv);
  }
  return {
    level: teleLv,
    name: teleLv > 0 ? "Telescope" : "Unbuilt Telescope",
    sightRadius: 750 + teleLv * 340,
    zoomMin: Math.max(0.08, 0.64 / (1 + teleLv * 0.24)),
    maxVisibleCamps: 2 + teleLv
  };
}

function isCampSpottedByTelescope(camp, wb) {
  if (!camp || camp.cleared) return false;
  if (game && game.activeRaid && game.activeRaid.campId === camp.id) return true;
  const teleLv = (game && game.telescopeLevel) || 0;
  if (teleLv <= 0) return false;

  const pos = getCampWorldPos(camp, wb);
  const distFromCenter = Math.hypot(pos.x - wb.cx, pos.y - wb.cy);
  const scope = getActiveTelescopeInfo();
  return distFromCenter <= scope.sightRadius;
}

function getKingdomTowerCoords(wb) {
  const all = [
    [wb.left - 14, wb.top - 14],
    [wb.right - 14, wb.top - 14],
    [wb.left - 14, wb.bottom - 14],
    [wb.right - 14, wb.bottom - 14],
    [wb.cx - 14, wb.top - 16],
    [wb.cx - 14, wb.bottom - 12],
    [wb.left - 16, wb.cy - 14],
    [wb.right - 12, wb.cy - 14]
  ];
  const count = Math.min(all.length, (typeof game !== "undefined" && game ? game.towers : 0) || 0);
  return all.slice(0, count);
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
    if (key !== "telescope") {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);
    }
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
  ctx.fillText(label + " " + levelText, x + w / 2, y + h - 6);
}

function drawTelescopeHorizon(wb) {
  if (!game || (game.telescopeLevel || 0) <= 0) return;
  const scope = getActiveTelescopeInfo();
  const r = scope.sightRadius;

  ctx.save();
  ctx.beginPath();
  ctx.rect(wb.cx - 25000, wb.cy - 25000, 50000, 50000);
  ctx.arc(wb.cx, wb.cy, r, 0, Math.PI * 2, true);
  ctx.fillStyle = window._telescopeZoomedOut ? "rgba(4, 6, 12, 0.62)" : "rgba(4, 6, 12, 0.35)";
  ctx.fill();

  ctx.strokeStyle = window._telescopeZoomedOut ? "rgba(56, 189, 248, 0.72)" : "rgba(56, 189, 248, 0.32)";
  ctx.lineWidth = window._telescopeZoomedOut ? 4 : 2;
  ctx.setLineDash([18, 12]);
  ctx.beginPath();
  ctx.arc(wb.cx, wb.cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (window._telescopeZoomedOut) {
    const activeZoom = typeof getEffectiveZoom === "function" ? getEffectiveZoom() : 0.4;
    const labelScale = Math.min(2.4, Math.max(1, 0.55 / Math.max(0.08, activeZoom)));
    ctx.save();
    ctx.translate(wb.cx, wb.cy - r - 14);
    ctx.scale(labelScale, labelScale);
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "bold 11px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🔭 " + scope.name + " (Lv." + scope.level + ") — Sight Range: " + r + "m", 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function drawNeighborKingdoms(wb) {
  NEIGHBOR_HITBOXES.length = 0;
  if (!Array.isArray(onlineNeighbors) || onlineNeighbors.length === 0) return;

  const teleLv = (game && game.telescopeLevel) || 0;
  if (teleLv <= 0) return;
  const scope = getActiveTelescopeInfo();

  const wallColors = ["#854d0e", "#64748b", "#94a3b8", "#38bdf8", "#a855f7"];
  const wallNames = ["Wood", "Stone", "Iron", "Diamond", "Plutonium"];

  onlineNeighbors.forEach((n, idx) => {
    const pos = typeof getNeighborWorldPos === "function"
      ? getNeighborWorldPos(idx, onlineNeighbors.length)
      : { x: 800 + idx * 240, y: 200 };

    if (wb && Math.hypot(pos.x - wb.cx, pos.y - wb.cy) > scope.sightRadius) return;

    const wIdx = Math.max(0, Math.min(4, Number(n.wall_index) || 0));
    const size = 140 + wIdx * 24;
    const left = pos.x - size / 2;
    const top = pos.y - size / 2;

    NEIGHBOR_HITBOXES.push({
      playerId: n.player_id,
      data: n,
      x: left - 16,
      y: top - 48,
      w: size + 32,
      h: size + 72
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

    const bannerW = 188;
    const bannerH = 46;
    ctx.fillStyle = "rgba(15, 23, 42, 0.90)";
    ctx.fillRect(pos.x - bannerW / 2, top - 54, bannerW, bannerH);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pos.x - bannerW / 2, top - 54, bannerW, bannerH);

    ctx.fillStyle = "#4ade80";
    ctx.font = "bold 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ONLINE • " + (n.name || "Ally"), pos.x, top - 40);

    const mightVal = Number(n.might || 0).toLocaleString();
    ctx.fillStyle = "#fde047";
    ctx.font = "bold 10px Inter, sans-serif";
    ctx.fillText("⚔️ " + mightVal + " Might • Day " + (n.day || 1), pos.x, top - 26);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "10px Inter, sans-serif";
    ctx.fillText("Pop " + (n.pop || 0) + " • Soldiers " + (n.soldiers || 0) + " • " + wallNames[wIdx] + " Wall", pos.x, top - 13);
  });
}

function drawAbandonedCamps(wb) {
  CAMP_HITBOXES.length = 0;
  if (!game || !Array.isArray(game.abandonedCamps)) return;

  const animFrame = Math.floor(performance.now() / 320) % 2;
  const activeZoom = typeof getEffectiveZoom === "function" ? getEffectiveZoom() : 1;
  const minWorldPadX = Math.max(12, 22 / Math.max(0.05, activeZoom));
  const minWorldPadY = Math.max(12, 18 / Math.max(0.05, activeZoom));

  game.abandonedCamps.forEach((camp) => {
    if (camp.cleared) return;
    const pos = getCampWorldPos(camp, wb);
    camp.x = pos.x;
    camp.y = pos.y;

    if (!isCampSpottedByTelescope(camp, wb)) return;

    const isSelected = camp.id === selectedCampId;
    const isBeingRaided = game.activeRaid && game.activeRaid.campId === camp.id;
    const w = 84;
    const h = 58;
    const x = pos.x - w / 2;
    const y = pos.y - h / 2;

    CAMP_HITBOXES.push({
      id: camp.id,
      cx: pos.x,
      cy: pos.y,
      x: x - minWorldPadX,
      y: y - minWorldPadY,
      w: w + minWorldPadX * 2,
      h: h + minWorldPadY * 2
    });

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

    const curCampMight = getCampCurrentMightValue(camp);
    const fullCampMight = getCampMightValue(camp);
    const labelScale = activeZoom < 0.45 ? Math.min(2.2, 0.5 / Math.max(0.08, activeZoom)) : 1;

    ctx.save();
    ctx.translate(pos.x, y - 8);
    ctx.scale(labelScale, labelScale);
    ctx.fillStyle = "#fef3c7";
    ctx.font = "bold 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("⛺ " + camp.name + " (Lv." + camp.tier + ")", 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(pos.x, y + h + 13);
    ctx.scale(labelScale, labelScale);
    ctx.fillStyle = "#fde047";
    ctx.font = "bold 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("⚔️ " + curCampMight.toLocaleString() + " / " + fullCampMight.toLocaleString() + " Might", 0, 0);
    ctx.restore();

    if (camp.maxZombieHp > 0) {
      const pct = Math.max(0, Math.min(1, camp.zombieHp / camp.maxZombieHp));
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(x + 6, y + h - 9, w - 12, 5);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(x + 6, y + h - 9, (w - 12) * pct, 5);
    }
  });
}

let towerShotCooldowns = [];
let activeTowerArrows = [];

function spawnZombieNearWall(wb, idx, total) {
  const hud = document.getElementById("hud-top");
  const leftPanel = document.getElementById("panel-left");
  const rightPanel = document.getElementById("panel-right");

  const topMargin = (hud ? hud.offsetHeight : 50) + 24;
  const bottomMargin = 24;
  const leftMargin = leftPanel ? leftPanel.offsetWidth + 20 : 280;
  const rightMargin = rightPanel ? rightPanel.offsetWidth + 20 : 280;

  const topLeft = typeof screenToWorld === "function"
    ? screenToWorld(leftMargin, topMargin)
    : { x: wb.left - 80, y: wb.top - 80 };
  const bottomRight = typeof screenToWorld === "function"
    ? screenToWorld(canvas.width - rightMargin, canvas.height - bottomMargin)
    : { x: wb.right + 80, y: wb.bottom + 80 };

  const visLeft = Math.min(topLeft.x, wb.left - 25);
  const visRight = Math.max(bottomRight.x, wb.right + 25);
  const visTop = Math.min(topLeft.y, wb.top - 25);
  const visBottom = Math.max(bottomRight.y, wb.bottom + 25);

  const side = idx % 4;
  if (side === 0) {
    return {
      x: visLeft + Math.random() * Math.max(20, visRight - visLeft),
      y: visTop + Math.random() * Math.max(10, (wb.top - 20) - visTop)
    };
  } else if (side === 1) {
    return {
      x: visLeft + Math.random() * Math.max(20, visRight - visLeft),
      y: (wb.bottom + 20) + Math.random() * Math.max(10, visBottom - (wb.bottom + 20))
    };
  } else if (side === 2) {
    return {
      x: visLeft + Math.random() * Math.max(10, (wb.left - 20) - visLeft),
      y: visTop + Math.random() * Math.max(20, visBottom - visTop)
    };
  } else {
    return {
      x: (wb.right + 20) + Math.random() * Math.max(10, visRight - (wb.right + 20)),
      y: visTop + Math.random() * Math.max(20, visBottom - visTop)
    };
  }
}

function updateAndDrawSiegeAndArrows(wb, dt, animFrame) {
  const safeDt = isPaused || game.gameOver ? 0 : Math.min(dt || 0.016, 0.1);
  const pad = 12;

  if (game.isNight && Array.isArray(game.enemies) && game.enemies.length > 0) {
    game.enemies.forEach((z, idx) => {
      if (typeof z.x !== "number" || typeof z.y !== "number") {
        const spawnPt = spawnZombieNearWall(wb, idx, game.enemies.length);
        z.x = spawnPt.x;
        z.y = spawnPt.y;
        z.atWall = false;
        z.swing = Math.random() * 6;
      }

      const targetX = Math.max(wb.left - pad, Math.min(wb.right + pad, z.x));
      const targetY = Math.max(wb.top - pad, Math.min(wb.bottom + pad, z.y));
      const dx = targetX - z.x;
      const dy = targetY - z.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 3) {
        z.atWall = false;
        const speed = z.isBoss ? 26 : 38;
        z.x += (dx / dist) * speed * safeDt;
        z.y += (dy / dist) * speed * safeDt;
      } else {
        z.atWall = true;
        z.swing = (z.swing || 0) + safeDt * 7;
      }

      const lunge = z.atWall ? Math.sin(z.swing || 0) * 3.5 : 0;
      const dirToWallX = wb.cx - z.x;
      const drawX = z.x + (dirToWallX >= 0 ? lunge : -lunge);
      const drawY = z.y;

      if (typeof drawUnitSprite === "function") {
        drawUnitSprite(ctx, z.isBoss ? "boss" : "zombie", animFrame, drawX, drawY, z.isBoss ? 1.9 : 1.35, dirToWallX >= 0 ? 1 : -1);
      }

      if (z.maxHp > 0) {
        const pct = Math.max(0, Math.min(1, (z.hp || 0) / z.maxHp));
        const barW = z.isBoss ? 30 : 18;
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.fillRect(drawX - barW / 2, drawY - 19, barW, 4);
        ctx.fillStyle = z.isBoss ? "#f59e0b" : "#ef4444";
        ctx.fillRect(drawX - barW / 2, drawY - 19, barW * pct, 4);
      }
    });
  } else {
    activeTowerArrows.length = 0;
  }

  const towers = getKingdomTowerCoords(wb);
  while (towerShotCooldowns.length < towers.length) towerShotCooldowns.push(Math.random() * 0.6);

  if (game.isNight && towers.length > 0 && Array.isArray(game.enemies) && game.enemies.length > 0 && safeDt > 0) {
    const relicMult = game.relics && game.relics.turretCore ? 1.5 : 1.0;
    const arrowDmg = (3.5 + game.day * 1.1) * relicMult;
    const maxRange = Math.max(wb.w, wb.h) * 0.68 + 160;

    towers.forEach(([tx, ty], tIdx) => {
      towerShotCooldowns[tIdx] -= safeDt;
      if (towerShotCooldowns[tIdx] > 0) return;

      const ox = tx + 14;
      const oy = ty + 2;
      let nearest = null;
      let bestDist = maxRange;

      for (const e of game.enemies) {
        if (typeof e.x !== "number" || e.hp <= 0) continue;
        const d = Math.hypot(e.x - ox, e.y - oy);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }

      if (nearest) {
        towerShotCooldowns[tIdx] = 1.45 + Math.random() * 0.25;
        activeTowerArrows.push({
          sx: ox,
          sy: oy,
          tx: nearest.x,
          ty: nearest.y,
          target: nearest,
          dmg: arrowDmg,
          progress: 0,
          duration: Math.max(0.22, Math.min(0.5, bestDist / 620))
        });
      } else {
        towerShotCooldowns[tIdx] = 0.35;
      }
    });
  }

  for (let i = activeTowerArrows.length - 1; i >= 0; i--) {
    const a = activeTowerArrows[i];
    if (a.target && a.target.hp > 0 && typeof a.target.x === "number") {
      a.tx = a.target.x;
      a.ty = a.target.y;
    }

    a.progress += safeDt / a.duration;
    const p = Math.min(1, a.progress);
    const arcHeight = Math.sin(p * Math.PI) * 26;
    const curX = a.sx + (a.tx - a.sx) * p;
    const curY = a.sy + (a.ty - a.sy) * p - arcHeight;
    const ang = Math.atan2(a.ty - a.sy, a.tx - a.sx);

    ctx.save();
    ctx.translate(curX, curY);
    ctx.rotate(ang);

    ctx.strokeStyle = "rgba(253, 224, 71, 0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-4, 0);
    ctx.stroke();

    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(7, 0);
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(6, -1.5, 4, 3);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-9, -2, 3, 4);
    ctx.restore();

    if (p >= 1) {
      if (a.target && a.target.hp > 0) {
        a.target.hp -= a.dmg;
        if (typeof spawnParticles === "function") {
          spawnParticles(a.tx, a.ty, "#fde047", 4);
        }
        if (a.target.hp <= 0) {
          const deadIdx = game.enemies.indexOf(a.target);
          if (deadIdx !== -1) {
            game.enemies.splice(deadIdx, 1);
            game.enemiesDefeated = (game.enemiesDefeated || 0) + 1;
            if (a.target.isBoss) game.bossesDefeated = (game.bossesDefeated || 0) + 1;
          }
        }
      }
      activeTowerArrows.splice(i, 1);
    }
  }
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

  const zoom = typeof getEffectiveZoom === "function" ? getEffectiveZoom() : 1;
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

  ctx.strokeStyle = isNight ? "rgba(30, 41, 59, 0.35)" : "rgba(34, 197, 94, 0.08)";
  ctx.lineWidth = 1;
  const gridStep = 100;
  const scopeSpan = (game.telescopeLevel || 0) > 0 ? getActiveTelescopeInfo().sightRadius + 600 : 3000;
  const span = Math.max(5500, scopeSpan, Math.ceil(Math.max(wb.w, wb.h) * 3.0));
  for (let gx = wb.cx - span; gx <= wb.cx + span; gx += gridStep) {
    ctx.beginPath(); ctx.moveTo(gx, wb.cy - span); ctx.lineTo(gx, wb.cy + span); ctx.stroke();
  }
  for (let gy = wb.cy - span; gy <= wb.cy + span; gy += gridStep) {
    ctx.beginPath(); ctx.moveTo(wb.cx - span, gy); ctx.lineTo(wb.cx + span, gy); ctx.stroke();
  }

  drawTelescopeHorizon(wb);
  drawNeighborKingdoms(wb);
  drawAbandonedCamps(wb);

  ctx.fillStyle = isNight ? "#0f172a" : "#1b4332";
  ctx.fillRect(wb.left, wb.top, wb.w, wb.h);
  ctx.fillStyle = isNight ? "#1e293b" : "#2d5a43";
  ctx.fillRect(wb.cx - 18, wb.top + 10, 36, wb.h - 20);
  ctx.fillRect(wb.left + 10, wb.cy - 16, wb.w - 20, 32);

  const wallColors = ["#92400e", "#64748b", "#cbd5e1", "#38bdf8", "#c084fc"];
  ctx.strokeStyle = wallColors[Math.min(wallColors.length - 1, game.wallIndex || 0)] || "#92400e";
  ctx.lineWidth = 10 + Math.min(6, game.wallIndex || 0) * 2;
  ctx.strokeRect(wb.left, wb.top, wb.w, wb.h);

  const towerPositions = getKingdomTowerCoords(wb);
  for (let t = 0; t < towerPositions.length; t++) {
    const [tx, ty] = towerPositions[t];
    if (typeof draw16BitTower === "function") {
      draw16BitTower(ctx, tx, ty);
    }
  }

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

  Object.keys(BUILDING_HITBOXES).forEach((k) => delete BUILDING_HITBOXES[k]);
  const pad = 22;
  const bw = 96;
  const bh = 52;

  drawBuildingBox("lumberjack", "🪓 Lumber", wb.left + pad, wb.top + pad, bw, bh, "#713f12", "#f59e0b", "Lv." + game.levels.lumberjack + " (" + game.workers.lumberjack + ")");
  drawBuildingBox("mine", "⛏️ Mine", wb.right - bw - pad, wb.top + pad, bw, bh, "#334155", "#94a3b8", "Lv." + game.levels.mine + " (" + game.workers.mine + ")");
  drawBuildingBox("butcher", "🥩 Butcher", wb.left + pad, wb.bottom - bh - pad, bw, bh, "#7f1d1d", "#f87171", "Lv." + game.levels.butcher + " (" + game.workers.butcher + ")");
  drawBuildingBox("kitchen", "🍲 Kitchen", wb.right - bw - pad, wb.bottom - bh - pad, bw, bh, "#78350f", "#fbbf24", "Lv." + game.levels.kitchen + " (" + game.workers.kitchen + ")");

  if (game.campBuilt) {
    drawBuildingBox("camp", "⚔️ Barracks", wb.left + pad, wb.cy - bh / 2, bw, bh, "#1e3a8a", "#60a5fa", "Lv." + game.levels.camp + " (" + game.workers.camp + ")");
  }
  if (game.smithBuilt) {
    drawBuildingBox("smith", "⚒️ Smithy", wb.right - bw - pad, wb.cy - bh / 2, bw, bh, "#4c1d95", "#c084fc", "Lv." + game.levels.smith + " (" + game.workers.smith + ")");
  }

  let northX = wb.cx - 150;
  const northY = wb.top + pad;
  if (game.hospitalBuilt) {
    drawBuildingBox("hospital", "🏥 Hospital", northX, northY, 88, 40, "#065f46", "#34d399", "Lv." + game.hospitalLevel);
    northX += 98;
  }
  if (game.reactorBuilt) {
    drawBuildingBox("reactor", "☢️ Reactor", northX, northY, 88, 40, "#164e63", "#22d3ee", game.reactorFuelTimer > 0 ? "ON" : "IDLE");
    northX += 98;
  }
  if ((game.telescopeLevel || 0) > 0) {
    drawBuildingBox("telescope", "🔭 Scope", northX, northY, 94, 40, "#312e81", "#818cf8", "Lv." + game.telescopeLevel);
  }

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

  const totalShrines = Math.min(24, game.shrines || 0);
  for (let s = 0; s < totalShrines; s++) {
    const sx = wb.cx - ((totalShrines - 1) * 38) / 2 + s * 38 - 14;
    const sy = wb.bottom - bh - 62;
    if (typeof draw16BitShrine === "function") {
      draw16BitShrine(ctx, sx, sy);
    }
  }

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

  const animFrame = Math.floor(performance.now() / 300) % 2;
  if (Array.isArray(visualCivilians)) {
    visualCivilians.forEach((c) => {
      if (c.sheltered) return;
      if (typeof drawUnitSprite === "function") {
        drawUnitSprite(ctx, c.role || "idle", animFrame, c.x, c.y, 1.35, c.dir || 1);
      }
    });
  }

  if (Array.isArray(visualSoldiers)) {
    const sKey = "soldier_" + Math.min(4, game.armorIndex || 0);
    visualSoldiers.forEach((s) => {
      if (typeof drawUnitSprite === "function") {
        drawUnitSprite(ctx, sKey, animFrame, s.x, s.y, 1.4, s.dir || 1);
      }
    });
  }

  updateAndDrawSiegeAndArrows(wb, dt, animFrame);

  if (Array.isArray(particles)) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      ctx.fillStyle = pt.color || "#fde047";
      ctx.fillRect(pt.x, pt.y, pt.size || 2.5, pt.size || 2.5);
      if (pt.life <= 0) particles.splice(i, 1);
    }
  }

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

function openCampScavengeModal(campId) {
  if (!game || !Array.isArray(game.abandonedCamps)) return;
  const camp = game.abandonedCamps.find((c) => c.id === campId);
  if (!camp || camp.cleared) return;

  window.selectedCampId = camp.id;
  const modal = document.getElementById("modal-camp");
  const infoEl = document.getElementById("camp-modal-info");
  const raidBtn = document.getElementById("btn-send-raid");

  if (infoEl) {
    const lootStr = typeof formatCostStr === "function" ? formatCostStr(camp.loot) : "";
    const curCampMight = getCampCurrentMightValue(camp);
    const fullCampMight = getCampMightValue(camp);
    const playerMight = typeof calculateKingdomMight === "function" ? calculateKingdomMight() : 0;
    const survivorLine = (camp.survivors || 0) > 0
      ? `<br>🧑 <strong>Survivors Trapped:</strong> ${camp.survivors}`
      : "";
    const statusLine = game.activeRaid
      ? `<br><span style="color:#fbbf24;">⚠️ A raid is already in progress!</span>`
      : (game.soldiers || 0) <= 0
        ? `<br><span style="color:#f87171;">⚠️ Train Soldiers at the Training Camp before raiding!</span>`
        : `<br><span style="color:#86efac;">⚔️ Ready to deploy ${game.soldiers} Soldier(s) (Your Might: ${playerMight.toLocaleString()}).</span>`;

    infoEl.innerHTML =
      `<strong>${camp.name} (Tier ${camp.tier})</strong><br>` +
      `⚔️ <strong>Camp Might:</strong> ${curCampMight.toLocaleString()} / ${fullCampMight.toLocaleString()}<br>` +
      `🧟 <strong>Defenders:</strong> ${camp.enemies || 4} Undead<br>` +
      `🎁 <strong>Estimated Loot:</strong> ${lootStr || "Supplies"}` +
      survivorLine +
      statusLine;
  }

  if (raidBtn) {
    const canRaid = !game.activeRaid && (game.soldiers || 0) > 0;
    raidBtn.disabled = !canRaid;
    raidBtn.style.opacity = canRaid ? "1" : "0.45";
  }

  if (modal) modal.classList.remove("hidden");
}
window.openCampScavengeModal = openCampScavengeModal;

function openMerchantModal() {
  if (!game || !game.merchantActive) return;
  const modal = document.getElementById("modal-merchant");
  const listEl = document.getElementById("merchant-trades-list");
  const relicsBar = document.getElementById("merchant-relics-bar");

  if (relicsBar) {
    const owned = [];
    if (game.relics && game.relics.turretCore) owned.push("⚡ Turret Overdrive (+50% Tower DPS)");
    if (game.relics && game.relics.goldenSickle) owned.push("🌾 Golden Sickle (+25% Gather Rate)");
    relicsBar.textContent = owned.length > 0
      ? "Active Relics: " + owned.join(" • ")
      : "Active Relics: None yet — trade rare gems for permanent kingdom relics!";
  }

  if (listEl) {
    const allTrades = typeof MERCHANT_TRADES !== "undefined" ? MERCHANT_TRADES : [];
    const offeredIds = Array.isArray(game.merchantOfferedIds) && game.merchantOfferedIds.length > 0
      ? game.merchantOfferedIds
      : allTrades.map((t) => t.id);

    const tradesToShow = allTrades.filter((t) => offeredIds.includes(t.id));
    listEl.innerHTML = "";

    if (tradesToShow.length === 0) {
      listEl.innerHTML = '<div style="color:#cbd5e1; font-size:13px;">The merchant has no offers available right now.</div>';
    } else {
      tradesToShow.forEach((trade) => {
        const alreadyOwnedRelic = Boolean(trade.relic && game.relics && game.relics[trade.relic]);
        const affordable = !alreadyOwnedRelic && (typeof canAfford === "function" ? canAfford(trade.give) : false);
        const costText = typeof formatCostStr === "function" ? formatCostStr(trade.give) : "";

        const card = document.createElement("div");
        card.className = "trade-card";
        card.innerHTML =
          `<div>` +
            `<h4>${trade.label}</h4>` +
            `<div class="trade-cost">Cost: ${costText}</div>` +
          `</div>` +
          `<button class="btn-trade" ${affordable ? "" : "disabled"}>` +
            (alreadyOwnedRelic ? "Owned" : "Trade") +
          `</button>`;

        const btn = card.querySelector("button.btn-trade");
        if (btn) {
          btn.addEventListener("click", () => {
            if (alreadyOwnedRelic || typeof canAfford !== "function" || !canAfford(trade.give)) return;
            if (typeof spendCost === "function") spendCost(trade.give);

            if (trade.get) {
              Object.entries(trade.get).forEach(([res, amt]) => {
                game.resources[res] = (game.resources[res] || 0) + amt;
              });
            }
            if (trade.relic) {
              game.relics = game.relics || {};
              game.relics[trade.relic] = true;
            }

            if (typeof playClickSfx === "function") playClickSfx();
            if (typeof addLog === "function") {
              addLog("🛒 Traded with the Wandering Merchant: " + trade.label + "!", "good");
            }
            if (typeof updateTopHUD === "function") updateTopHUD();
            if (typeof syncAfterPlayerAction === "function") syncAfterPlayerAction();
            openMerchantModal();
          });
        }
        listEl.appendChild(card);
      });
    }
  }

  if (modal) modal.classList.remove("hidden");
}
window.openMerchantModal = openMerchantModal;

function handleWorldClickAt(clientX, clientY) {
  if (!game || isPaused || !canvas) return;
  const rect = canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const pt = typeof screenToWorld === "function"
    ? screenToWorld(sx, sy)
    : { x: sx, y: sy };

  const activeZoom = typeof getEffectiveZoom === "function" ? getEffectiveZoom() : 1;
  const screenSnapRadius = 34;

  let bestCamp = null;
  let bestCampDist = Infinity;
  for (const ch of CAMP_HITBOXES) {
    const insideBox = pt.x >= ch.x && pt.x <= ch.x + ch.w && pt.y >= ch.y && pt.y <= ch.y + ch.h;
    const screenDist = Math.hypot((pt.x - ch.cx) * activeZoom, (pt.y - ch.cy) * activeZoom);
    if (insideBox || screenDist <= screenSnapRadius) {
      if (screenDist < bestCampDist) {
        bestCampDist = screenDist;
        bestCamp = ch;
      }
    }
  }
  if (bestCamp) {
    selectedCampId = bestCamp.id;
    openCampScavengeModal(bestCamp.id);
    return;
  }

  for (const nh of NEIGHBOR_HITBOXES) {
    if (pt.x >= nh.x && pt.x <= nh.x + nh.w && pt.y >= nh.y && pt.y <= nh.y + nh.h) {
      if (typeof openNeighborInspectModal === "function") {
        openNeighborInspectModal(nh.data);
      }
      return;
    }
  }

  const scopeBox = BUILDING_HITBOXES.telescope;
  if (scopeBox && pt.x >= scopeBox.x && pt.x <= scopeBox.x + scopeBox.w && pt.y >= scopeBox.y && pt.y <= scopeBox.y + scopeBox.h) {
    const scope = getActiveTelescopeInfo();
    window._telescopeZoomedOut = !window._telescopeZoomedOut;
    window.cameraZoomOverride = null;
    window.userZoomMult = 1.0;
    window.cameraPan = { x: 0, y: 0 };

    if (typeof playClickSfx === "function") playClickSfx();
    if (typeof addLog === "function") {
      const spottedCount = CAMP_HITBOXES.length;
      addLog(
        window._telescopeZoomedOut
          ? "🔭 Peering through " + scope.name + " (Lv." + scope.level + " • " + scope.sightRadius + "m range) — " + spottedCount + " Abandoned Camp(s) spotted!"
          : "🔭 Stepped back from " + scope.name + " — returned to Kingdom view.",
        "good"
      );
    }
    return;
  }

  const m = BUILDING_HITBOXES.merchant;
  if (m && pt.x >= m.x && pt.x <= m.x + m.w && pt.y >= m.y && pt.y <= m.y + m.h) {
    openMerchantModal();
  }
}

if (canvas) {
  canvas.addEventListener("click", (e) => {
    if (dragMoved) return;
    handleWorldClickAt(e.clientX, e.clientY);
  });
}
