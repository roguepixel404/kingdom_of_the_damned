// main-part1.js - Audio (themesong.mp3 + fixed start), Settings, Merchant & Camp Raids
let _sharedAudioCtx = null;
function _getAudioCtx() {
  if (!_sharedAudioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) _sharedAudioCtx = new Ctx();
  }
  if (_sharedAudioCtx && _sharedAudioCtx.state === "suspended") _sharedAudioCtx.resume().catch(() => {});
  return _sharedAudioCtx;
}

if (typeof window.playClickSfx !== "function") {
  window.playClickSfx = function () {
    if (typeof settings !== "undefined" && (settings.sfxMuted || settings.sfxVolume <= 0)) return;
    try {
      const ctx = _getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime, osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.032);
      const vol = typeof settings !== "undefined" ? settings.sfxVolume : 0.8;
      gain.gain.setValueAtTime(vol * 0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.095);
    } catch (e) {}
  };
}

if (typeof window.playHammerClankSfx !== "function") {
  window.playHammerClankSfx = function () {
    if (typeof settings !== "undefined" && (settings.sfxMuted || settings.sfxVolume <= 0)) return;
    try {
      const ctx = _getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime, vol = typeof settings !== "undefined" ? settings.sfxVolume : 0.8;
      [320, 640, 1180].forEach((freq, idx) => {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = idx === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.16);
        gain.gain.setValueAtTime(vol * (idx === 0 ? 0.22 : 0.1), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.18);
      });
    } catch (e) {}
  };
}

if (typeof window.playZombieGroanSfx !== "function") {
  window.playZombieGroanSfx = function () {
    if (typeof settings !== "undefined" && (settings.sfxMuted || settings.sfxVolume <= 0)) return;
    try {
      const ctx = _getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime, vol = typeof settings !== "undefined" ? settings.sfxVolume : 0.8;
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.linearRampToValueAtTime(72, now + 0.45);
      gain.gain.setValueAtTime(vol * 0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.5);
    } catch (e) {}
  };
}

if (typeof window.triggerScreenShake !== "function") {
  window.triggerScreenShake = function () {
    if (typeof settings !== "undefined" && !settings.screenShake) return;
    const vp = document.getElementById("game-viewport");
    if (!vp) return;
    vp.classList.remove("shake-active");
    void vp.offsetWidth;
    vp.classList.add("shake-active");
  };
}

if (typeof window.showScreen !== "function") {
  window.showScreen = function (id) {
    document.querySelectorAll(".screen").forEach((el) => el.classList.remove("active"));
    const target = document.getElementById(id);
    if (target) target.classList.add("active");
    if (typeof hideTooltip === "function") hideTooltip();
  };
}

// AUDIO & CONTINUOUS PLAYBACK STATE (Uses themesong.mp3 & fixes song starting halfway)
const MUSIC_STORE_KEY = typeof MUSIC_STATE_KEY !== "undefined" ? MUSIC_STATE_KEY : "kotd_music_pos_v1";
const themeAudio = document.getElementById("theme-song");
const playlistAudio = document.getElementById("game-playlist");
const nightAudio = document.getElementById("night-song");

if (themeAudio && (!themeAudio.getAttribute("src") || themeAudio.getAttribute("src") === "theme.mp3")) {
  themeAudio.src = "themesong.mp3";
}

let musicState = { songIndex: 0, dayTime: 0, nightTime: 0 };

function loadMusicState() {
  try {
    const raw = localStorage.getItem(MUSIC_STORE_KEY);
    if (raw) musicState = { ...musicState, ...JSON.parse(raw) };
  } catch (e) {}
}

function saveMusicState() {
  try {
    if (playlistAudio && !playlistAudio.paused && !isNaN(playlistAudio.currentTime)) {
      musicState.dayTime = playlistAudio.currentTime;
    }
    if (nightAudio && !nightAudio.paused && !isNaN(nightAudio.currentTime)) {
      musicState.nightTime = nightAudio.currentTime;
    }
    localStorage.setItem(MUSIC_STORE_KEY, JSON.stringify(musicState));
  } catch (e) {}
}

function applyAudioVolumes() {
  const vol = settings.musicMuted ? 0 : settings.musicVolume;
  if (themeAudio) themeAudio.volume = vol;
  if (playlistAudio) playlistAudio.volume = vol;
  if (nightAudio) nightAudio.volume = vol;
}

function startMenuMusic() {
  saveMusicState();
  if (playlistAudio) playlistAudio.pause();
  if (nightAudio) nightAudio.pause();
  if (themeAudio) {
    if (!themeAudio.src.endsWith("themesong.mp3")) {
      themeAudio.src = "themesong.mp3";
      themeAudio.load();
    }
    themeAudio.loop = true;
    applyAudioVolumes();
    themeAudio.play().catch(() => {});
  }
}

function resumeDayTrack() {
  if (themeAudio) themeAudio.pause();
  if (nightAudio) { saveMusicState(); nightAudio.pause(); }
  if (!playlistAudio) return;

  const songs = typeof IN_GAME_SONGS !== "undefined" ? IN_GAME_SONGS : ["song1.mp3"];
  const idx = ((musicState.songIndex % songs.length) + songs.length) % songs.length;
  const targetFile = songs[idx];
  const resumeSec = Math.max(0, Number(musicState.dayTime) || 0);
  const isNewSrc = !playlistAudio.src.endsWith(targetFile);

  if (isNewSrc) {
    playlistAudio.src = targetFile;
    playlistAudio.load();
  }
  applyAudioVolumes();

  const seekAndPlay = () => {
    try { playlistAudio.currentTime = resumeSec; } catch (e) {}
    playlistAudio.play().catch(() => {});
  };

  if (!isNewSrc && playlistAudio.readyState >= 2) seekAndPlay();
  else playlistAudio.addEventListener("canplay", seekAndPlay, { once: true });
}

function resumeNightTrack() {
  if (themeAudio) themeAudio.pause();
  if (playlistAudio) { saveMusicState(); playlistAudio.pause(); }
  if (!nightAudio) return;

  const resumeSec = Math.max(0, Number(musicState.nightTime) || 0);
  nightAudio.loop = true;
  applyAudioVolumes();

  const seekAndPlay = () => {
    try { nightAudio.currentTime = resumeSec; } catch (e) {}
    nightAudio.play().catch(() => {});
  };

  if (nightAudio.readyState >= 2) seekAndPlay();
  else nightAudio.addEventListener("canplay", seekAndPlay, { once: true });
}

function startInGameMusic() {
  if (game && game.isNight) resumeNightTrack();
  else resumeDayTrack();
}

if (playlistAudio) {
  playlistAudio.addEventListener("ended", () => {
    const songs = typeof IN_GAME_SONGS !== "undefined" ? IN_GAME_SONGS : ["song1.mp3"];
    musicState.songIndex = (musicState.songIndex + 1) % songs.length;
    musicState.dayTime = 0;
    saveMusicState();
    if (game && !game.isNight && document.getElementById("screen-play").classList.contains("active")) resumeDayTrack();
  });
  playlistAudio.addEventListener("error", () => {
    const songs = typeof IN_GAME_SONGS !== "undefined" ? IN_GAME_SONGS : ["song1.mp3"];
    if (game && !game.isNight && document.getElementById("screen-play").classList.contains("active")) {
      musicState.songIndex = (musicState.songIndex + 1) % songs.length;
      musicState.dayTime = 0;
      setTimeout(resumeDayTrack, 400);
    }
  });
}

if (nightAudio) {
  nightAudio.addEventListener("ended", () => {
    musicState.nightTime = 0;
    if (game && game.isNight && document.getElementById("screen-play").classList.contains("active")) {
      nightAudio.currentTime = 0;
      nightAudio.play().catch(() => {});
    }
  });
}

window.addEventListener("beforeunload", () => {
  saveMusicState();
  if (typeof persistSaveGame === "function") persistSaveGame();
});

// SETTINGS UI SYNC
function syncAllSettingsUI() {
  const mPct = settings.musicMuted ? 0 : Math.round(settings.musicVolume * 100);
  const sPct = settings.sfxMuted ? 0 : Math.round(settings.sfxVolume * 100);
  applyAudioVolumes();
  ["", "pause-"].forEach((p) => {
    const sm = document.getElementById(`${p}slider-music`);
    if (sm) sm.value = mPct;
    const lm = document.getElementById(`${p === "" ? "label-music-pct" : "pause-label-music"}`);
    if (lm) lm.textContent = `${mPct}%`;
    const bm = document.getElementById(`${p}toggle-music`);
    if (bm) { bm.textContent = settings.musicMuted || mPct === 0 ? "OFF" : "ON"; bm.className = `btn-toggle ${settings.musicMuted || mPct === 0 ? "off" : "on"}`; }

    const ss = document.getElementById(`${p}slider-sfx`);
    if (ss) ss.value = sPct;
    const ls = document.getElementById(`${p === "" ? "label-sfx-pct" : "pause-label-sfx"}`);
    if (ls) ls.textContent = `${sPct}%`;
    const bs = document.getElementById(`${p}toggle-sfx`);
    if (bs) { bs.textContent = settings.sfxMuted || sPct === 0 ? "OFF" : "ON"; bs.className = `btn-toggle ${settings.sfxMuted || sPct === 0 ? "off" : "on"}`; }

    const bf = document.getElementById(`${p}toggle-fps`);
    if (bf) { bf.textContent = settings.showFps ? "ON" : "OFF"; bf.className = `btn-toggle ${settings.showFps ? "on" : "off"}`; }

    const bk = document.getElementById(`${p}toggle-shake`);
    if (bk) { bk.textContent = settings.screenShake ? "ON" : "OFF"; bk.className = `btn-toggle ${settings.screenShake ? "on" : "off"}`; }
  });
  const fpsEl = document.getElementById("fps-counter");
  if (fpsEl) fpsEl.classList.toggle("hidden", !settings.showFps);
}

// WANDERING MERCHANT MODAL
function openMerchantModal() {
  if (!game || game.isNight || !game.merchantHere) return;
  playClickSfx();
  renderMerchantModal();
  const modal = document.getElementById("modal-merchant");
  if (modal) modal.classList.remove("hidden");
}

function closeMerchantModal() {
  playClickSfx();
  const modal = document.getElementById("modal-merchant");
  if (modal) modal.classList.add("hidden");
}

function renderMerchantModal() {
  if (!game || typeof MERCHANT_TRADES === "undefined") return;
  const list = document.getElementById("merchant-trades-list");
  if (!list) return;
  list.innerHTML = "";
  (game.merchantTrades || []).forEach((id) => {
    const tr = MERCHANT_TRADES.find((t) => t.id === id);
    if (!tr) return;
    const isOneTimeOwned = tr.oneTime && game.relics && game.relics[tr.give.relic];
    const popFull = tr.give.soldiers && getTotalPop() + tr.give.soldiers > game.homes * 4;
    const affordable = canAfford(tr.cost) && !isOneTimeOwned && !popFull;

    const card = document.createElement("div");
    card.className = "trade-card";
    card.innerHTML = `<div><h4>${tr.title}</h4><p>${tr.desc}</p><div class="trade-cost">Gives: ${formatCost(tr.cost)}</div></div><button class="btn-trade" ${affordable ? "" : "disabled"}>${isOneTimeOwned ? "Owned" : popFull ? "Need Housing" : "Trade"}</button>`;
    card.querySelector("button").addEventListener("click", () => executeMerchantTrade(tr));
    list.appendChild(card);
  });

  const relicBar = document.getElementById("merchant-relics-bar");
  if (relicBar) {
    const owned = [];
    if (game.relics && game.relics.turretCore) owned.push("Arcane Turret Core (+50% Tower DPS)");
    if (game.relics && game.relics.moraleBanner) owned.push("Ancient Morale Banner (+10% Happiness)");
    relicBar.textContent = owned.length ? `Active Relics: ${owned.join(" | ")}` : "No Relics acquired yet.";
  }
}

function executeMerchantTrade(tr) {
  if (!game || game.isNight || !game.merchantHere || !canAfford(tr.cost)) return;
  if (tr.oneTime && game.relics && game.relics[tr.give.relic]) return;
  if (tr.give.soldiers && getTotalPop() + tr.give.soldiers > game.homes * 4) return;

  spendCost(tr.cost);
  if (tr.give.res) Object.entries(tr.give.res).forEach(([k, v]) => { game.resources[k] = (game.resources[k] || 0) + v; });
  if (tr.give.soldiers) { game.soldiers += tr.give.soldiers; game.soldierHpPool += tr.give.soldiers * ARMOR_TIERS[game.armorIndex].hp; }
  if (tr.give.relic) { if (!game.relics) game.relics = { turretCore: false, moraleBanner: false }; game.relics[tr.give.relic] = true; }

  game.lastLog = `Traded with Wandering Merchant: ${tr.title}!`;
  playHammerClankSfx();
  triggerScreenShake();
  persistSaveGame();
  renderMerchantModal();
  updateNumbersOnly();
}

// ABANDONED CAMP RAID MODAL
let selectedCampId = null;

function raidAbandonedCamp(campId) {
  if (!game || game.isNight) {
    if (game) game.lastLog = "You can only raid Abandoned Camps during daylight!";
    return;
  }
  const camp = (game.abandonedCamps || []).find((c) => c.id === campId && !c.cleared);
  if (!camp) return;

  selectedCampId = campId;
  playClickSfx();

  const modal = document.getElementById("modal-camp");
  if (!modal) return;
  const titleEl = modal.querySelector("h2");
  if (titleEl) titleEl.textContent = `${camp.name} (Tier ${camp.tier})`;

  let infoEl = document.getElementById("camp-modal-info");
  if (!infoEl) {
    infoEl = document.createElement("p");
    infoEl.id = "camp-modal-info";
    if (titleEl) titleEl.insertAdjacentElement("afterend", infoEl);
  }
  infoEl.innerHTML = `Enemies: <b>${camp.enemies} Zombies</b> (${Math.ceil(camp.enemyHp)} HP)<br/>Loot: <b>${formatCost(camp.loot)}</b>${camp.survivors > 0 ? `<br/>Survivors to Rescue: <b>+${camp.survivors}</b>` : ""}<br/>Your Soldiers: <b>${game.soldiers}</b>`;

  const sendBtn = document.getElementById("btn-send-raid") || modal.querySelector("button");
  if (sendBtn) sendBtn.disabled = game.soldiers <= 0;
  modal.classList.remove("hidden");
}

function executeCampRaid() {
  if (!game || game.isNight || game.soldiers <= 0 || !selectedCampId) return;
  const camp = (game.abandonedCamps || []).find((c) => c.id === selectedCampId && !c.cleared);
  if (!camp) return;

  const armor = ARMOR_TIERS[game.armorIndex];
  const smithBonus = game.smithBuilt ? 1 + (game.levels.smith - 1) * 0.15 : 1;
  const squadPower = game.soldiers * armor.dps * smithBonus * 12;

  if (squadPower >= camp.enemyHp) {
    camp.cleared = true;
    Object.entries(camp.loot).forEach(([k, v]) => { game.resources[k] = (game.resources[k] || 0) + v; });
    const space = Math.max(0, game.homes * 4 - getTotalPop());
    const rescued = Math.min(space, camp.survivors || 0);
    game.civilians += rescued;

    const dmgTaken = Math.min(game.soldierHpPool - 1, Math.round(camp.enemyHp * 0.25));
    game.soldierHpPool = Math.max(armor.hp * 0.5, game.soldierHpPool - Math.max(0, dmgTaken));
    game.soldiers = Math.max(1, Math.ceil(game.soldierHpPool / armor.hp));

    game.lastLog = `Cleared ${camp.name}! Looted ${formatCost(camp.loot)}${rescued > 0 ? ` & rescued +${rescued} survivor(s)!` : "!"}`;
    playHammerClankSfx();
    triggerScreenShake();
  } else {
    camp.enemyHp = Math.max(10, camp.enemyHp - squadPower);
    game.soldierHpPool = Math.max(0, game.soldierHpPool - armor.hp);
    game.soldiers = Math.max(0, Math.ceil(game.soldierHpPool / armor.hp));
    game.lastLog = `Raid repelled at ${camp.name}! Weakened enemies to ${Math.ceil(camp.enemyHp)} HP, but lost a Soldier!`;
    playZombieGroanSfx();
    triggerScreenShake();
  }

  const modal = document.getElementById("modal-camp");
  if (modal) modal.classList.add("hidden");
  persistSaveGame();
  updateNumbersOnly();
}
