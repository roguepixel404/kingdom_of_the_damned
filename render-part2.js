// ============================================================================
// render-part2.js - World Renderer, Physical Night Siege Zombies & Flying Tower Arrows
// ============================================================================

function renderGameCanvas(dt) {
  const canvas = document.getElementById("world-canvas") || document.getElementById("gameCanvas") || document.getElementById("kingdom-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.imageSmoothingEnabled = false;

  // Sky / Ground tint by day vs night
  ctx.fillStyle = game && game.isNight ? "#0b1120" : "#1e3a29";
  ctx.fillRect(0, 0, w, h);

  const camX = typeof camera !== "undefined" && typeof camera.x === "number" ? camera.x : 400;
  const camY = typeof camera !== "undefined" && typeof camera.y === "number" ? camera.y : 300;
  const zoom = typeof camera !== "undefined" && typeof camera.zoom === "number" ? camera.zoom : 1;

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Draw base world structures & villagers if render-part1 helpers exist
  if (typeof drawWorldTerrain === "function") drawWorldTerrain(ctx);
  if (typeof drawKingdomStructures === "function") drawKingdomStructures(ctx);
  if (typeof drawVisualAgents === "function") drawVisualAgents(ctx);
  if (typeof drawAbandonedCampsAndNeighbors === "function") drawAbandonedCampsAndNeighbors(ctx);

  // Fallback perimeter wall & watchtowers if render-part1 doesn't draw them
  if (typeof drawKingdomStructures !== "function" && game) {
    drawFallbackKingdom(ctx);
  }

  // Draw physical marching & wall-attacking zombies
  drawSiegeZombies(ctx);

  // Draw flying arrows fired from Watchtowers
  drawTowerArrows(ctx);

  ctx.restore();

  // Subtle night vignette overlay
  if (game && game.isNight) {
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
    grad.addColorStop(0, "rgba(2, 6, 23, 0)");
    grad.addColorStop(1, "rgba(2, 6, 23, 0.52)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawFallbackKingdom(ctx) {
  const cx = 400;
  const cy = 300;
  const wallR = 175;

  // Grass clearing
  ctx.fillStyle = game && game.isNight ? "#14261c" : "#274c35";
  ctx.beginPath();
  ctx.arc(cx, cy, wallR + 60, 0, Math.PI * 2);
  ctx.fill();

  // Perimeter Wall
  const wallColors = ["#854d0e", "#a16207", "#64748b", "#475569", "#0284c7", "#38bdf8", "#a855f7"];
  ctx.strokeStyle = wallColors[Math.min(wallColors.length - 1, game.wallIndex || 0)];
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, wallR, 0, Math.PI * 2);
  ctx.stroke();

  // Central Campfire
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(cx, cy, 10 + Math.sin((game.time || 0) * 10) * 2, 0, Math.PI * 2);
  ctx.fill();

  // Watchtowers on perimeter
  const towers = typeof getWatchtowerPositions === "function" ? getWatchtowerPositions() : [];
  for (const tw of towers) {
    ctx.fillStyle = "#78350f";
    ctx.fillRect(tw.x - 10, tw.y - 16, 20, 24);
    ctx.fillStyle = "#b45309";
    ctx.fillRect(tw.x - 13, tw.y - 22, 26, 7);
    // Archer silhouette on top
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(tw.x - 3, tw.y - 28, 6, 6);
  }
}

function drawSiegeZombies(ctx) {
  if (!game || !Array.isArray(game.enemies) || game.enemies.length === 0) return;

  for (const e of game.enemies) {
    const x = e.x ?? 400;
    const y = e.y ?? 300;
    const radius = e.isBoss ? 14 : 8;

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.ellipse(x, y + radius, radius * 0.9, radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lunge offset when attacking the wall
    const lunge = e.atWall ? Math.sin(e.attackSwing || 0) * 3.5 : 0;
    const drawX = x - Math.cos(e.angle || 0) * lunge;
    const drawY = y - Math.sin(e.angle || 0) * lunge;

    if (typeof drawUnitSprite === "function") {
      drawUnitSprite(ctx, e.isBoss ? "boss" : "zombie", drawX, drawY, game.time || 0);
    } else {
      // Crisp 16-bit style zombie fallback
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : e.isBoss ? "#991b1b" : "#4d7c0f";
      ctx.fillRect(drawX - radius, drawY - radius, radius * 2, radius * 2);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(drawX - 4, drawY - 4, 3, 3);
      ctx.fillRect(drawX + 2, drawY - 4, 3, 3);
    }

    if (e.hitFlash > 0) {
      e.hitFlash = Math.max(0, e.hitFlash - 0.03);
    }

    // HP Bar above zombie
    const hpPct = Math.max(0, Math.min(1, (e.hp || 0) / Math.max(1, e.maxHp || 1)));
    const barW = e.isBoss ? 32 : 18;
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(drawX - barW / 2, drawY - radius - 9, barW, 4);
    ctx.fillStyle = e.isBoss ? "#f59e0b" : "#ef4444";
    ctx.fillRect(drawX - barW / 2, drawY - radius - 9, barW * hpPct, 4);
  }
}

function drawTowerArrows(ctx) {
  if (!game || !Array.isArray(game.towerArrows) || game.towerArrows.length === 0) return;

  ctx.save();
  for (const a of game.towerArrows) {
    const ang = a.angle || Math.atan2((a.targetY || 0) - (a.startY || 0), (a.targetX || 0) - (a.startX || 0));
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(ang);

    // Glowing motion trail
    ctx.strokeStyle = "rgba(253, 224, 71, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(-4, 0);
    ctx.stroke();

    // Wooden arrow shaft
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(7, 0);
    ctx.stroke();

    // Steel arrowhead
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(5, -3);
    ctx.lineTo(5, 3);
    ctx.closePath();
    ctx.fill();

    // Fletching feathers
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-10, -2, 3, 4);

    ctx.restore();
  }
  ctx.restore();
}
