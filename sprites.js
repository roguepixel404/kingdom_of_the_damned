const SPRITE_CACHE = {};

function createPixelCanvas(grid, palette) {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const x = c.getContext("2d");
  for (let row = 0; row < 16; row++) {
    const line = grid[row] || "";
    for (let col = 0; col < 16; col++) {
      const ch = line[col];
      if (ch && ch !== "." && palette[ch]) {
        x.fillStyle = palette[ch];
        x.fillRect(col, row, 1, 1);
      }
    }
  }
  return c;
}

const HUMAN_GRIDS = [
  [
    ".....HHHHH......",
    "....HHHHHHH.....",
    "....HSSSSSH.....",
    "....HSEESH......",
    ".....SSSSS......",
    "......SS........",
    "....TTTTTTT.....",
    "...ATTTTTTTA....",
    "...ATTTTTTTA....",
    "...STTTTTTTS....",
    ".....PPPPP......",
    ".....PP.PP......",
    ".....PP.PP......",
    "....BB...BB.....",
    "................",
    "................"
  ],
  [
    ".....HHHHH......",
    "....HHHHHHH.....",
    "....HSSSSSH.....",
    "....HSEESH......",
    ".....SSSSS......",
    "......SS........",
    "....TTTTTTT.....",
    "...ATTTTTTTA....",
    "...ATTTTTTTA....",
    "...STTTTTTTS....",
    ".....PPPPP......",
    "....PP...PP.....",
    "...PP.....PP....",
    "..BB.......BB...",
    "................",
    "................"
  ]
];

const BABY_GRIDS = [
  [
    "................",
    "................",
    "................",
    "......HHHH......",
    ".....HSSSSS.....",
    ".....HSEES......",
    "......SSSS......",
    ".....WWWWWW.....",
    "....WWWWWWWW....",
    "....WWWWWWWW....",
    ".....WWWWWW.....",
    "......WWWW......",
    "................",
    "................",
    "................",
    "................"
  ],
  [
    "................",
    "................",
    "................",
    "................",
    "......HHHH......",
    ".....HSSSSS.....",
    ".....HSEES......",
    "......SSSS......",
    ".....WWWWWW.....",
    "....WWWWWWWW....",
    "....WWWWWWWW....",
    ".....WWWWWW.....",
    "......WWWW......",
    "................",
    "................",
    "................"
  ]
];

const SOLDIER_GRIDS = [
  [
    ".....MMMMM......",
    "....MMMMMMM.....",
    "....MSSSSSM.....",
    "....MSEESM......",
    ".....SSSSS......",
    "....MMMMMMM.....",
    "...DMMMMMMMD....",
    "..DDMMMMMMMDD...",
    "..DDMMMMMMMDD...",
    "...DMMMMMMMD....",
    ".....LLLLL......",
    ".....LL.LL......",
    ".....LL.LL......",
    "....BB...BB.....",
    "................",
    "................"
  ],
  [
    ".....MMMMM......",
    "....MMMMMMM.....",
    "....MSSSSSM.....",
    "....MSEESM......",
    ".....SSSSS......",
    "....MMMMMMM.....",
    "...DMMMMMMMD....",
    "..DDMMMMMMMDD...",
    "..DDMMMMMMMDD...",
    "...DMMMMMMMD....",
    ".....LLLLL......",
    "....LL...LL.....",
    "...LL.....LL....",
    "..BB.......BB...",
    "................",
    "................"
  ]
];

const ZOMBIE_GRIDS = [
  [
    ".....ZZZZZ......",
    "....ZZZZZZZ.....",
    "....ZRRRRRZ.....",
    "....ZREERZ......",
    ".....ZZZZZ......",
    "......ZZ........",
    "....CCCCCCC.....",
    "...ZZZZZZZZZ....",
    "..ZZZCCCCCZZZ...",
    "....CCCCCCC.....",
    ".....PPPPP......",
    ".....PP.PP......",
    "....PP...PP.....",
    "...ZZ.....ZZ....",
    "................",
    "................"
  ],
  [
    ".....ZZZZZ......",
    "....ZZZZZZZ.....",
    "....ZRRRRRZ.....",
    "....ZREERZ......",
    ".....ZZZZZ......",
    "......ZZ........",
    "....CCCCCCC.....",
    "..ZZZZZZZZZZZ...",
    ".ZZZCCCCCCCZZZ..",
    "....CCCCCCC.....",
    ".....PPPPP......",
    "....PP...PP.....",
    ".....PP.PP......",
    "....ZZ...ZZ.....",
    "................",
    "................"
  ]
];

const BOSS_GRIDS = [
  [
    "....GGGGGGG.....",
    "...G.G.G.G.G....",
    "....ZZZZZZZ.....",
    "...ZZRRRRRZZ....",
    "...ZZREERZZ.....",
    "....ZZZZZZZ.....",
    "..CCCCCCCCCCC...",
    ".ZZCCCCCCCCCZZ..",
    "ZZZCCCCCCCCCCZZZ",
    "..CCCCCCCCCCC...",
    "...PPPPPPPPP....",
    "...PPP...PPP....",
    "..PPP.....PPP...",
    ".ZZZ.......ZZZ..",
    "................",
    "................"
  ],
  [
    "....GGGGGGG.....",
    "...G.G.G.G.G....",
    "....ZZZZZZZ.....",
    "...ZZRRRRRZZ....",
    "...ZZREERZZ.....",
    "....ZZZZZZZ.....",
    "..CCCCCCCCCCC...",
    "ZZZCCCCCCCCCZZZ.",
    ".ZZCCCCCCCCCCZZ.",
    "..CCCCCCCCCCC...",
    "...PPPPPPPPP....",
    "....PPP.PPP.....",
    "...PPP...PPP....",
    "..ZZZ.....ZZZ...",
    "................",
    "................"
  ]
];

const MERCHANT_GRIDS = [
  [
    ".....CCCCC......",
    "....CCCCCCC.....",
    "...CCCCCCCCC....",
    "....CSSSSSC.....",
    "....CSEESC......",
    ".....SSSSS......",
    "...PPPPPPPPP....",
    "..PPPPGGGGPPP...",
    "..PPPPGGGGPPP...",
    "...PPPPPPPPP....",
    ".....TTTTT......",
    ".....TT.TT......",
    ".....TT.TT......",
    "....BB...BB.....",
    "................",
    "................"
  ],
  [
    ".....CCCCC......",
    "....CCCCCCC.....",
    "...CCCCCCCCC....",
    "....CSSSSSC.....",
    "....CSEESC......",
    ".....SSSSS......",
    "...PPPPPPPPP....",
    "..PPPPGGGGPPP...",
    "..PPPPGGGGPPP...",
    "...PPPPPPPPP....",
    ".....TTTTT......",
    "....TT...TT.....",
    "...TT.....TT....",
    "..BB.......BB...",
    "................",
    "................"
  ]
];

const ROLE_PALETTES = {
  idle: { H: "#4a321f", S: "#f2c6a0", E: "#1c171d", T: "#d9cfc1", A: "#c4b8a7", P: "#4d453e", B: "#2b211a" },
  lumberjack: { H: "#5c3317", S: "#f2c6a0", E: "#1c171d", T: "#3ea852", A: "#2d823d", P: "#3b4d6b", B: "#2b211a" },
  mine: { H: "#f5c842", S: "#f2c6a0", E: "#1c171d", T: "#4a89dc", A: "#366bb5", P: "#3d3d42", B: "#1e1e24" },
  butcher: { H: "#3a2518", S: "#f2c6a0", E: "#1c171d", T: "#c94048", A: "#f0ece6", P: "#453a36", B: "#2b211a" },
  kitchen: { H: "#ffffff", S: "#f2c6a0", E: "#1c171d", T: "#f5d15b", A: "#ffffff", P: "#4f4842", B: "#2b211a" },
  camp: { H: "#4a321f", S: "#f2c6a0", E: "#1c171d", T: "#8c62d9", A: "#6f49b5", P: "#3d3947", B: "#2b211a" },
  smith: { H: "#2b221e", S: "#e8b48a", E: "#1c171d", T: "#e67e22", A: "#5c3a21", P: "#332d2b", B: "#1a1615" }
};

const ARMOR_PALETTES = [
  { M: "#9e7b56", S: "#f2c6a0", E: "#1c171d", D: "#7d5f40", L: "#594838", B: "#2b211a" },
  { M: "#b56533", S: "#f2c6a0", E: "#1c171d", D: "#8f4a20", L: "#694127", B: "#2b211a" },
  { M: "#b8c7d9", S: "#f2c6a0", E: "#1c171d", D: "#899bb0", L: "#525e6b", B: "#24292e" },
  { M: "#5ce1e6", S: "#f2c6a0", E: "#1c171d", D: "#2eb5bd", L: "#2b5e66", B: "#18363b" },
  { M: "#7dff6b", S: "#f2c6a0", E: "#1c171d", D: "#45c435", L: "#265920", B: "#132e10" }
];

function getSprite(key, frame) {
  const id = `${key}_${frame}`;
  if (SPRITE_CACHE[id]) return SPRITE_CACHE[id];

  let c;
  if (key === "baby") {
    c = createPixelCanvas(BABY_GRIDS[frame], { H: "#6b482e", S: "#f7d4b7", E: "#1c171d", W: "#ff9ec4" });
  } else if (key === "zombie") {
    c = createPixelCanvas(ZOMBIE_GRIDS[frame], { Z: "#55a846", R: "#ff2a2a", E: "#120a0a", C: "#4d434f", P: "#36333b" });
  } else if (key === "boss") {
    c = createPixelCanvas(BOSS_GRIDS[frame], { G: "#ffd700", Z: "#3c7a32", R: "#ff1f5a", E: "#120a0a", C: "#2d1b3d", P: "#1f1826" });
  } else if (key === "merchant") {
    c = createPixelCanvas(MERCHANT_GRIDS[frame], { C: "#d4af37", S: "#f2c6a0", E: "#1c171d", P: "#6c3483", G: "#f1c40f", T: "#34495e", B: "#2b211a" });
  } else if (key.startsWith("soldier_")) {
    const idx = Math.min(4, Math.max(0, Number(key.split("_")[1]) || 0));
    c = createPixelCanvas(SOLDIER_GRIDS[frame], ARMOR_PALETTES[idx]);
  } else {
    const pal = ROLE_PALETTES[key] || ROLE_PALETTES.idle;
    c = createPixelCanvas(HUMAN_GRIDS[frame], pal);
  }
  SPRITE_CACHE[id] = c;
  return c;
}

function drawRoleTool(ctx, role, swing) {
  ctx.save();
  ctx.translate(4.5, -1);
  ctx.rotate(swing);

  if (role === "lumberjack") {
    ctx.fillStyle = "#8a5a36";
    ctx.fillRect(-0.8, -6, 1.6, 8);
    ctx.fillStyle = "#cfd8dc";
    ctx.fillRect(0.5, -6.5, 3.2, 3.2);
  } else if (role === "mine") {
    ctx.fillStyle = "#8a5a36";
    ctx.fillRect(-0.8, -6, 1.6, 8);
    ctx.fillStyle = "#7cc6fe";
    ctx.fillRect(-3.2, -6.5, 8, 1.6);
  } else if (role === "butcher") {
    ctx.fillStyle = "#5c3a21";
    ctx.fillRect(-0.8, -3, 1.6, 4);
    ctx.fillStyle = "#e0e6ed";
    ctx.fillRect(-1.2, -7.5, 3.6, 4.5);
  } else if (role === "kitchen") {
    ctx.fillStyle = "#c9965b";
    ctx.fillRect(-0.7, -6.5, 1.4, 8);
    ctx.fillStyle = "#b0bec5";
    ctx.beginPath();
    ctx.arc(0, -7, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (role === "camp") {
    ctx.fillStyle = "#b57c4a";
    ctx.fillRect(-0.8, -8, 1.6, 9);
    ctx.fillRect(-2.4, -2.5, 4.8, 1.4);
  } else if (role === "smith") {
    ctx.fillStyle = "#7a4e2d";
    ctx.fillRect(-0.8, -6, 1.6, 8);
    ctx.fillStyle = "#6c7a89";
    ctx.fillRect(-2.8, -7.2, 5.6, 3);
  }
  ctx.restore();
}

function drawUnitSprite(ctx, key, frame, px, py, scale, facing) {
  const sprite = getSprite(key, frame);
  const bob = frame === 1 ? -1.5 : 0;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.scale(facing < 0 ? -scale : scale, scale);
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(0, 6.5, 4.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.drawImage(sprite, -8, -8);

  const swing = frame === 1 ? 0.35 : -0.15;
  if (["lumberjack", "mine", "butcher", "kitchen", "camp", "smith"].includes(key)) {
    drawRoleTool(ctx, key, swing);
  } else if (key.startsWith("soldier_")) {
    const idx = Math.min(4, Math.max(0, Number(key.split("_")[1]) || 0));
    ctx.fillStyle = ["#a8b5c2", "#c4d1de", "#e1ecf7", "#5ce1e6", "#7dff6b"][idx];
    ctx.fillRect(5, -7, 1.8, 9);
    ctx.fillStyle = "#d4af37";
    ctx.fillRect(4, -1, 3.8, 1.5);
  } else if (key === "boss") {
    ctx.fillStyle = "#2b193d";
    ctx.fillRect(5.5, -9, 2.2, 12);
    ctx.fillStyle = "#b533ff";
    ctx.fillRect(4.2, -10.5, 4.8, 4.5);
  } else if (key === "merchant") {
    ctx.fillStyle = "#8a5a36";
    ctx.fillRect(5, -8, 1.5, 13);
    ctx.fillStyle = "#f1c40f";
    ctx.beginPath();
    ctx.arc(5.7, -8.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
