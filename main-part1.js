// ============================================================================
// main-part1.js - Audio Engine, Settings Sync, Screens & Game Speed
// ============================================================================

const IN_GAME_SONGS = [
  "song1.mp3",
  "song2.mp3",
  "song3.mp3",
  "song4.mp3",
  "song5.mp3",
  "song6.mp3",
  "song7.mp3",
  "song8.mp3",
  "song9.mp3",
  "song10.mp3"
];

const MUSIC_PROGRESS_KEY = "kotd_music_progress_v1";

function loadSavedMusicProgress() {
  try {
    const raw = localStorage.getItem(MUSIC_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        songIndex: Math.max(0, Number(parsed.songIndex) || 0),
        songTime: Math.max(0, Number(parsed.songTime) || 0)
      };
    }
  } catch (e) {}
  return { songIndex: 0, songTime: 0 };
}

window.saveMusicProgress = function (overrideIndex, overrideTime) {
  const playlistAudio = document.getElementById("game-playlist");
  const idx = typeof overrideIndex === "number" ? overrideIndex : musicState.songIndex;
  const time = typeof overrideTime === "number"
    ? overrideTime
    : (playlistAudio && !isNaN(playlistAudio.currentTime) ? playlistAudio.currentTime : 0);
  musicState.songIndex = idx;
  musicState.pendingSeekTime = time;
  try {
    localStorage.setItem(MUSIC_PROGRESS_KEY, JSON.stringify({ songIndex: idx, songTime: time }));
  } catch (e) {}
};

const _initMusic = loadSavedMusicProgress();
const musicState = {
  songIndex: _initMusic.songIndex,
  pendingSeekTime: _initMusic.songTime,
  playlistBound: false
};

let audioCtx = null;

function ensureAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(function () {});
  }
  return audioCtx;
}

function getActiveSettings() {
  return typeof settings !== "undefined" ? settings : (window.settings || {
    musicVolume: 0.7,
    musicMuted: false,
    sfxVolume: 0.8,
    sfxMuted: false,
    screenShake: true
  });
}

function getEffectiveMusicVolume() {
  const s = getActiveSettings();
  if (s.musicMuted || s.muted) return 0;
  return Math.max(0, Math.min(1, Number(s.musicVolume) || 0));
}

function getEffectiveSfxVolume() {
  const s = getActiveSettings();
  if (s.sfxMuted || s.muted) return 0;
  return Math.max(0, Math.min(1, Number(s.sfxVolume) || 0));
}

function applyAudioVolumes() {
  const vol = getEffectiveMusicVolume();
  const themeAudio = document.getElementById("theme-song");
  const playlistAudio = document.getElementById("game-playlist");
  const nightAudio = document.getElementById("night-song");
  const bossNightAudio = document.getElementById("boss-night-song");

  if (themeAudio) themeAudio.volume = vol;
  if (playlistAudio) playlistAudio.volume = vol;
  if (nightAudio) nightAudio.volume = vol;
  if (bossNightAudio) bossNightAudio.volume = vol;
}

function stopAllMusic() {
  const themeAudio = document.getElementById("theme-song");
  const playlistAudio = document.getElementById("game-playlist");
  const nightAudio = document.getElementById("night-song");
  const bossNightAudio = document.getElementById("boss-night-song");

  if (themeAudio) {
    themeAudio.pause();
    themeAudio.currentTime = 0;
  }
  if (playlistAudio) playlistAudio.pause();
  if (nightAudio) nightAudio.pause();
  if (bossNightAudio) bossNightAudio.pause();
}

function startMenuMusic() {
  const playlistAudio = document.getElementById("game-playlist");
  const nightAudio = document.getElementById("night-song");
  const bossNightAudio = document.getElementById("boss-night-song");
  const themeAudio = document.getElementById("theme-song");

  if (playlistAudio) playlistAudio.pause();
  if (nightAudio) nightAudio.pause();
  if (bossNightAudio) bossNightAudio.pause();

  if (themeAudio) {
    themeAudio.loop = true;
    applyAudioVolumes();
    if (themeAudio.paused) {
      themeAudio.play().catch(function () {});
    }
  }
}

function resumeDayTrack() {
  const playlistAudio = document.getElementById("game-playlist");
  if (!playlistAudio) return;

  const songs = typeof IN_GAME_SONGS !== "undefined" && Array.isArray(IN_GAME_SONGS) && IN_GAME_SONGS.length > 0
    ? IN_GAME_SONGS
    : ["song1.mp3"];

  if (!musicState.playlistBound) {
    musicState.playlistBound = true;

    playlistAudio.addEventListener("loadedmetadata", function () {
      if (musicState.pendingSeekTime > 0 && playlistAudio.duration && musicState.pendingSeekTime < playlistAudio.duration - 1) {
        playlistAudio.currentTime = musicState.pendingSeekTime;
      }
      musicState.pendingSeekTime = 0;
    });

    playlistAudio.addEventListener("timeupdate", function () {
      if (!playlistAudio.paused && Math.floor(playlistAudio.currentTime) % 5 === 0) {
        window.saveMusicProgress(musicState.songIndex, playlistAudio.currentTime);
      }
    });

    playlistAudio.addEventListener("ended", function () {
      musicState.songIndex = (musicState.songIndex + 1) % songs.length;
      musicState.pendingSeekTime = 0;
      window.saveMusicProgress(musicState.songIndex, 0);
      playlistAudio.src = songs[musicState.songIndex];
      playlistAudio.loop = false;
      applyAudioVolumes();
      playlistAudio.play().catch(function () {});
    });
  }

  const targetSrc = songs[musicState.songIndex % songs.length];
  if (!playlistAudio.getAttribute("src") || !playlistAudio.src.endsWith(targetSrc)) {
    playlistAudio.src = targetSrc;
  }
  playlistAudio.loop = false;
  applyAudioVolumes();
  if (playlistAudio.paused) {
    playlistAudio.play().catch(function () {});
  }
}

function startInGameMusic() {
  const themeAudio = document.getElementById("theme-song");
  const playlistAudio = document.getElementById("game-playlist");
  const nightAudio = document.getElementById("night-song");
  const bossNightAudio = document.getElementById("boss-night-song");

  if (themeAudio) {
    themeAudio.pause();
    themeAudio.currentTime = 0;
  }

  if (typeof game !== "undefined" && game && game.isNight) {
    if (playlistAudio) playlistAudio.pause();
    const isBossNight = game.day >= 5 && game.day % 5 === 0;

    if (isBossNight && bossNightAudio) {
      if (nightAudio) nightAudio.pause();
      bossNightAudio.loop = true;
      applyAudioVolumes();
      bossNightAudio.play().catch(function () {});
    } else if (nightAudio) {
      if (bossNightAudio) bossNightAudio.pause();
      nightAudio.loop = true;
      applyAudioVolumes();
      nightAudio.play().catch(function () {});
    }
  } else {
    if (nightAudio) nightAudio.pause();
    if (bossNightAudio) bossNightAudio.pause();
    resumeDayTrack();
  }
}

function playTone(freq, endFreq, duration, type, gainScale) {
  const vol = getEffectiveSfxVolume();
  if (vol <= 0) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || "triangle";
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(Math.max(0.001, vol * (gainScale || 0.25)), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function playClickSfx() {
  playTone(520, 680, 0.06, "sine", 0.18);
}

function playHammerClankSfx() {
  playTone(210, 110, 0.14, "square", 0.24);
  setTimeout(function () {
    playTone(340, 260, 0.1, "triangle", 0.2);
  }, 55);
}

function playZombieGroanSfx() {
  playTone(115, 68, 0.45, "sawtooth", 0.22);
}

window.persistSettings = function () {
  const target = getActiveSettings();
  const key = typeof SETTINGS_KEY !== "undefined" ? SETTINGS_KEY : "kotd_settings_v6";
  try {
    localStorage.setItem(key, JSON.stringify(target));
  } catch (e) {}
};

function syncAllSettingsUI() {
  const s = getActiveSettings();
  const musicPct = Math.round((Number(s.musicVolume) || 0) * 100);
  const sfxPct = Math.round((Number(s.sfxVolume) || 0) * 100);
  const musicOn = !s.musicMuted && !s.muted && musicPct > 0;
  const sfxOn = !s.sfxMuted && !s.muted && sfxPct > 0;
  const shakeOn = s.screenShake !== false;

  const lblMusic = document.getElementById("label-music-pct");
  const sliderMusic = document.getElementById("slider-music");
  const btnMusic = document.getElementById("toggle-music");
  if (lblMusic) lblMusic.textContent = (musicOn ? musicPct : 0) + "%";
  if (sliderMusic) sliderMusic.value = musicOn ? musicPct : 0;
  if (btnMusic) {
    btnMusic.textContent = musicOn ? "ON" : "OFF";
    btnMusic.classList.toggle("on", musicOn);
    btnMusic.classList.toggle("off", !musicOn);
  }

  const lblSfx = document.getElementById("label-sfx-pct");
  const sliderSfx = document.getElementById("slider-sfx");
  const btnSfx = document.getElementById("toggle-sfx");
  if (lblSfx) lblSfx.textContent = (sfxOn ? sfxPct : 0) + "%";
  if (sliderSfx) sliderSfx.value = sfxOn ? sfxPct : 0;
  if (btnSfx) {
    btnSfx.textContent = sfxOn ? "ON" : "OFF";
    btnSfx.classList.toggle("on", sfxOn);
    btnSfx.classList.toggle("off", !sfxOn);
  }

  const btnShake = document.getElementById("toggle-shake");
  if (btnShake) {
    btnShake.textContent = shakeOn ? "ON" : "OFF";
    btnShake.classList.toggle("on", shakeOn);
    btnShake.classList.toggle("off", !shakeOn);
  }

  applyAudioVolumes();
}

function setGameSpeed(speed) {
  if (typeof gameSpeed !== "undefined") {
    gameSpeed = Number(speed) || 1;
  }
  window.gameSpeed = Number(speed) || 1;
  document.querySelectorAll(".btn-speed").forEach(function (btn) {
    btn.classList.toggle("active", Number(btn.dataset.speed) === window.gameSpeed);
  });
  playClickSfx();
}

function showScreen(screenId) {
  document.querySelectorAll(".screen").forEach(function (el) {
    el.classList.remove("active");
    el.classList.add("hidden");
  });
  const target = document.getElementById(screenId);
  if (target) {
    target.classList.remove("hidden");
    target.classList.add("active");
  }
}
