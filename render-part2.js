// render-part2.js - Main kingdom canvas renderer, expanded layout & mouse/tooltip hitboxes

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

  const labelW = Math.max(76, label.length * 5.2 + 12);
  ctx.fillStyle = "rgba(16, 12, 20, 0.88)";
  ctx.fillRect(x - labelW / 2, y + h / 2 + 2, labelW, 13);
  ctx.fillStyle = active ? "#ffe28a" : "#c5bcc2";
  ctx.font = "bold 8.5px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + h / 2 + 11.5);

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
  const { wx, wy, ww, wh, zoom, wallTier } = getWallBounds(W, H);
  const teleLvl = game.telescopeLevel || 0;

  ctx.fillStyle = game.isNight ? "#0f1413" : "#22261b";
  ctx.fillRect(0, 0, W, H);

  if (teleLvl > 0) {
    const scanRad = Math.min(W, H) * (0.38 + teleLvl * 0.04);
    ctx.strokeStyle = "rgba(100, 181, 246, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, scanRad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (teleLvl > 0 && Array.isArray(game.abandonedCamps)) {
    game.abandonedCamps.forEach((camp) => {
      if (camp.cleared || camp.tier > teleLvl) return;
      const { campX, campY } = getCampWorldCoords(camp, W, H);

      drawBuilding(
        campX,
        campY,
        36,
        22,
        "#6d4c41",
        "#3e2723",
        `Camp T${camp.tier} (${camp.enemies})`,
        true,
        `<strong>${camp.name} (Tier ${camp.tier})</strong>Guarded by <b>${camp.enemies} Camp Zombies</b> (${Math.ceil(camp.enemyHp)} HP).<br/>Loot: <b>${formatCost(camp.loot)}</b>${camp.survivors > 0 ? `<br/>Stranded Survivors: <b>+${camp.survivors}</b>` : ""}<br/><em>Click during Day to march Soldiers on a raid!</em>`,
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

  ctx.fillStyle = game.isNight ? "#19211e" : "#383b2c";
  ctx.fillRect(wx, wy, ww, wh);

  if (wallTier > 0) {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
    ctx.lineWidth = 1;
    const step = Math.max(28, 42 * zoom);
    for (let gx = wx + step; gx < wx + ww; gx += step) {
      ctx.beginPath(); ctx.moveTo(gx, wy); ctx.lineTo(gx, wy + wh); ctx.stroke();
    }
    for (let gy = wy + step; gy < wy + wh; gy += step) {
      ctx.beginPath(); ctx.moveTo(wx, gy); ctx.lineTo(wx + ww, gy); ctx.stroke();
    }
  }

  const wallDef = WALL_TIERS[game.wallIndex] || WALL_TIERS[0];
  const wallColors = ["#8d5b34", "#9099a2", "#cfd8dc", "#4dd0e1", "#76ff03"];
  const wColor = wallColors[game.wallIndex] || "#8d5b34";
  ctx.strokeStyle = game.wallHp > 0 ? wColor : "#5c1d1d";
  ctx.lineWidth = Math.max(3, (7 + game.wallIndex * 1.4) * zoom);
  if (game.wallHp <= 0) ctx.setLineDash([8, 8]);
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.setLineDash([]);

  drawHpBarAbove(wx + ww * 0.5, wy - 10, game.wallHp, wallDef.maxHp, Math.max(70, 120 * zoom), wColor);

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

  const cx = W * 0.5;
  const cy = wy + wh * 0.52;
  ctx.fillStyle = "#4e342e";
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(7, 11 * zoom), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff7043";
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(4, 6 * zoom) + Math.sin(performance.now() / 110) * 1.5, 0, Math.PI * 2);
  ctx.fill();

  const bw = Math.max(30, 44 * zoom);
  const bh = Math.max(16, 24 * zoom);

  const homeCols = Math.min(5, 3 + wallTier);
  const homeW = Math.max(24, 34 * zoom);
  const homeH = Math.max(14, 20 * zoom);
  const homeGapX = Math.max(homeW + 14, (ww * 0.56) / Math.max(1, homeCols - 1));
  const homeGapY = Math.max(homeH + 20, wh * 0.12);

  for (let i = 0; i < game.homes; i++) {
    const col = i % homeCols;
    const row = Math.floor(i / homeCols);
    const hx = cx + (col - (homeCols - 1) * 0.5) * homeGapX;
    const hy = wy + wh * 0.35 + row * homeGapY;
    drawBuilding(
      hx,
      hy,
      homeW,
      homeH,
      "#8e2430",
      "#5d4037",
      `Home #${i + 1}`,
      true,
      `<strong>Home #${i + 1}</strong>Houses 4 people & shelters civilians at night.`,
      game.isNight
    );
  }

  const northY = wy + wh * 0.13;
  if (game.hospitalBuilt) {
    drawBuilding(
      cx,
      northY,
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

  if (game.reactorBuilt) {
    const active = (game.reactorFuelTimer || 0) > 0;
    drawBuilding(
      cx + ww * 0.24,
      northY,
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

  if (teleLvl > 0) {
    drawBuilding(
      cx - ww * 0.24,
      northY,
      bw,
      bh,
      "#42a5f5",
      "#283593",
      `Scope Lv.${teleLvl}`,
      true,
      `<strong>Telescope Tower (Lv.${teleLvl})</strong>Zooms out camera & reveals Tier ${teleLvl} Abandoned Camps in the wilderness.`,
      true
    );
  }

  const shrineSpots = [
    [wx + ww * 0.11, cy],
    [wx + ww * 0.89, cy],
    [cx - ww * 0.12, wy + wh * 0.87],
    [cx + ww * 0.12, wy + wh * 0.87]
  ];
  for (let s = 0; s < (game.shrines || 0); s++) {
    const [sx, sy] = shrineSpots[s];
    drawBuilding(
      sx,
      sy,
      Math.max(22, 32 * zoom),
      Math.max(14, 18 * zoom),
      "#ff8a65",
      "#6d4c41",
      `Shrine #${s + 1}`,
      true,
      `<strong>Copper Shrine #${s + 1}</strong>Boosts Kingdom Happiness & Work Efficiency by +6%.`,
      true
    );
  }

  const stations = [
    { key: "lumberjack", x: wx + ww * 0.13, y: wy + wh * 0.18, roof: "#558b2f", wall: "#4e342e", title: `Lumberjack (${game.workers.lumberjack})` },
    { key: "mine", x: wx + ww * 0.87, y: wy + wh * 0.18, roof: "#546e7a", wall: "#37474f", title: `Mine Lv.${game.levels.mine} (${game.workers.mine})` },
    { key: "butcher", x: wx + ww * 0.13, y: wy + wh * 0.82, roof: "#c62828", wall: "#5d4037", title: `Butcher (${game.workers.butcher})` },
    { key: "kitchen", x: wx + ww * 0.87, y: wy + wh * 0.82, roof: "#ef6c00", wall: "#6d4c41", title: `Kitchen (${game.workers.kitchen})` }
  ];
  if (game.campBuilt) {
    stations.push({ key: "camp", x: wx + ww * 0.34, y: wy + wh * 0.85, roof: "#6a1b9a", wall: "#37474f", title: `Camp (${game.workers.camp})` });
  }
  if (game.smithBuilt) {
    stations.push({ key: "smith", x: wx + ww * 0.66, y: wy + wh * 0.85, roof: "#d84315", wall: "#3e2723", title: `Blacksmith (${game.workers.smith})` });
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

  if (!game.isNight && game.merchantHere) {
    const mx = cx;
    const my = Math.min(H - 22, wy + wh + 22);
    drawSpriteScaled(sprites.merchant, mx, my, Math.max(20, 28 * zoom), false);
    ctx.fillStyle = "rgba(18, 12, 24, 0.9)";
    ctx.fillRect(mx - 48, my + 12, 96, 14);
    ctx.fillStyle = "#ffd54f";
    ctx.font = "bold 8.5px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Merchant (Click)", mx, my + 22);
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

  visualCivs.forEach((c) => {
    if (c.sheltered) return;
    const px = c.x * W;
    const py = c.y * H;
    const spr = sprites[`${c.role}_${animFrame}`] || sprites.idle_0;
    drawSpriteScaled(spr, px, py, unitSize, c.dir < 0);
    drawHpBarAbove(px, py - unitSize * 0.68, 25, 25, 16, "#66bb6a");
  });

  visualBabies.forEach((b) => {
    const px = b.x * W;
    const py = b.y * H;
    drawSpriteScaled(sprites[`baby_${animFrame}`], px, py, Math.max(13, 17 * zoom), false);
    drawHpBarAbove(px, py - 11, 10, 10, 12, "#f48fb1");
  });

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
