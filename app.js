/* =========================================================
   SpriteDesk — Application Logic (Clean & Separated)
   Reads SD/sprites.json (v1.2.0) with aspect-locked <img> strip
   Hybrid Player: Local Audio (<audio>) + YouTube IFrame API
   ========================================================= */



const DEFAULT_CONFIG = {
  version: "1.2.0",
  name: "SpriteDesk",
  assets: {
    base: "base-day.png",
    eyesSheet: "eyes-sheet-day.png"
  },
  layout: {
    type: "horizontal_strip",
    frameCount: 5,
    frameWidth: 209
  },
  calibration: { xPercent: 53.8, yPercent: 32.8, scale: 0.65 },
  hitbox: {
    enabled: true,
    gesture: {
      trigger: "pointerup",
      maxMovePx: 10
    },
    regions: [
      { id: "head", xPercent: 39, yPercent: 18, widthPercent: 38, heightPercent: 28 },
      { id: "shoulders", xPercent: 41, yPercent: 47, widthPercent: 42, heightPercent: 11 },
      { id: "arm_left", xPercent: 29, yPercent: 48, widthPercent: 14, heightPercent: 16 },
      { id: "arm_right", xPercent: 64, yPercent: 58, widthPercent: 24, heightPercent: 21 }
    ]
  },
  timingsMs: {
    windowInterval: 20000,
    windowDuration: 8000,
    blinkInterval: 8000,
    touchDuration: 6000,
    resetTimersAfterTouch: false
  }
};

const FRAME = Object.freeze({
  DEFAULT: 0,
  WINDOW: 1,
  BLINK_HALF: 2,
  BLINK_CLOSED: 3,
  USER: 4
});

// ---------- DOM References ----------
const dom = {
  appShell: document.getElementById("appShell"),
  baseImage: document.getElementById("baseImage"),
  baseFallback: document.getElementById("baseFallback"),
  eyesWrap: document.getElementById("eyesWrap"),
  eyesSheetImg: document.getElementById("eyesSheetImg"),
  hitboxLayer: document.getElementById("hitboxLayer"),
  toggleInspectorBtn: document.getElementById("toggleInspectorBtn"),
  inspector: document.getElementById("inspector"),
  tWindow: document.getElementById("tWindow"),
  tBlink: document.getElementById("tBlink"),
  tTouch: document.getElementById("tTouch"),
  btnTestWindow: document.getElementById("btnTestWindow"),
  btnTestBlink: document.getElementById("btnTestBlink"),
  btnTestTouch: document.getElementById("btnTestTouch"),
  btnToggleHitbox: document.getElementById("btnToggleHitbox"),
  btnResetTimers: document.getElementById("btnResetTimers"),
  trackTitle: document.getElementById("trackTitle"),
  trackArtist: document.getElementById("trackArtist"),
  eqBars: document.getElementById("eqBars"),
  seekBar: document.getElementById("seekBar"),
  timeCurrent: document.getElementById("timeCurrent"),
  timeTotal: document.getElementById("timeTotal"),
  btnLove: document.getElementById("btnLove"),
  btnPrev: document.getElementById("btnPrev"),
  btnPlay: document.getElementById("btnPlay"),
  btnNext: document.getElementById("btnNext"),
  btnLoop: document.getElementById("btnLoop"),
  playIcon: document.getElementById("playIcon")
};

// ---------- Sprite State ----------
const spriteState = {
  cfg: DEFAULT_CONFIG,
  naturalCellAspect: 1,
  gaze: "default", // "default" | "window" | "user"
  isBlinking: false,
  blinkFrame: FRAME.DEFAULT,
  nextWindowIn: DEFAULT_CONFIG.timingsMs.windowInterval,
  windowActiveFor: 0,
  nextBlinkIn: DEFAULT_CONFIG.timingsMs.blinkInterval,
  touchActiveFor: 0,
  lastTick: performance.now(),
  blinkTimeouts: []
};

// ---------- Helpers ----------
function resolveAssetPath(fileName) {
  return fileName.startsWith("SD/") ? fileName : `SD/${fileName}`;
}

function formatTime(totalSeconds) {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function clearBlinkTimers() {
  while (spriteState.blinkTimeouts.length > 0) {
    clearTimeout(spriteState.blinkTimeouts.pop());
  }
}

// ---------- Sprite Layout & Calibration ----------
function updateEyesGeometry() {
  const c = spriteState.cfg.calibration;
  const size = `${spriteState.cfg.layout.frameWidth}px`;
  Object.assign(dom.eyesWrap.style, {
    left: `${c.xPercent}%`,
    top: `${c.yPercent}%`,
    width: size,
    height: size,
    transform: `translate(-50%, -50%) scale(${c.scale})`
  });
}

const THEMES = {
  day: {
    assets: { base: "base-day.png", eyesSheet: "eyes-sheet-day.png" },
    layout: { type: "horizontal_strip", frameCount: 5, frameWidth: 209 },
    calibration: {
      xPercent: 53.8,
      yPercent: 32.8,
      scale: 0.65,
      softRadialEdgeMask: { enabled: true, percent: 68 }
    }
  },
  night: {
    assets: { base: "base-night.png", eyesSheet: "eyes-sheet-night.png" },
    layout: { type: "horizontal_strip", frameCount: 5, frameWidth: 201 },
    calibration: {
      xPercent: 53.4,
      yPercent: 32.0,
      scale: 0.65,
      softRadialEdgeMask: { enabled: true, percent: 85 }
    }
  }
};
const CAL_KEY = "spritedesk.kalibrasi";
const calKeys = ["xPercent", "yPercent", "scale"];
let theme = "day";

function setTheme(name) {
  theme = name;
  const t = THEMES[name];
  const cal = { ...t.calibration };
  try { Object.assign(cal, JSON.parse(localStorage.getItem(`${CAL_KEY}.${name}`))); } catch {}
  spriteState.cfg.calibration = cal;
  spriteState.cfg.layout = { ...spriteState.cfg.layout, ...t.layout };
  dom.baseImage.src = resolveAssetPath(t.assets.base);
  dom.eyesSheetImg.src = resolveAssetPath(t.assets.eyesSheet);
  const p = cal.softRadialEdgeMask.percent;
  const mask = `radial-gradient(ellipse at center, #000 ${p - 18}%, rgba(0,0,0,.45) ${p}%, transparent 100%)`;
  dom.eyesWrap.style.maskImage = dom.eyesWrap.style.webkitMaskImage = mask;
  dom.appShell.classList.toggle("night", name === "night");
  for (const key of calKeys) {
    const input = document.getElementById(`cal_${key}`);
    input.value = cal[key];
    input.nextElementSibling.textContent = cal[key];
  }
  updateEyesGeometry();
}

function bindCalibration() {
  for (const key of calKeys) {
    const input = document.getElementById(`cal_${key}`);
    input.addEventListener("input", () => {
      const cal = spriteState.cfg.calibration;
      cal[key] = Number(input.value);
      input.nextElementSibling.textContent = input.value;
      updateEyesGeometry();
      try { localStorage.setItem(`${CAL_KEY}.${theme}`, JSON.stringify(cal)); } catch {}
    });
  }
}

async function loadThemes() {
  let raw = {};
  try { raw = await (await fetch("SD/sprites.json")).json(); } catch {}
  Object.assign(THEMES, raw.themes);
  applyConfig({ hitbox: raw.hitbox || DEFAULT_CONFIG.hitbox, timingsMs: raw.timingsMs });
}

function renderSpriteFrame() {
  let frameIndex = FRAME.DEFAULT;
  if (spriteState.isBlinking) {
    frameIndex = spriteState.blinkFrame;
  } else if (spriteState.gaze === "user") {
    frameIndex = FRAME.USER;
  } else if (spriteState.gaze === "window") {
    frameIndex = FRAME.WINDOW;
  }

  const { frameCount } = spriteState.cfg.layout;
  dom.eyesSheetImg.style.transform = `translateX(${(-frameIndex * 100) / frameCount}%)`;
}

function spawnTapRipple(clientX, clientY) {
  const rect = dom.appShell.getBoundingClientRect();
  const ripple = document.createElement("div");
  ripple.className = "tap-ripple";
  ripple.style.left = `${clientX - rect.left}px`;
  ripple.style.top = `${clientY - rect.top}px`;
  dom.appShell.appendChild(ripple);
  setTimeout(() => ripple.remove(), 580);
}

function bindHitboxGesture(el, maxMovePx) {
  let startX = 0;
  let startY = 0;
  let moved = false;

  el.addEventListener("pointerdown", (e) => {
    startX = e.clientX;
    startY = e.clientY;
    moved = false;
  });

  el.addEventListener("pointermove", (e) => {
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > maxMovePx) {
      moved = true;
    }
  });

  el.addEventListener("pointerup", (e) => {
    if (moved) return;
    spawnTapRipple(e.clientX, e.clientY);
    triggerTouchGaze();
  });
}

function buildHitboxes(hitboxCfg) {
  dom.hitboxLayer.innerHTML = "";
  if (!hitboxCfg?.enabled || !Array.isArray(hitboxCfg.regions)) return;

  const maxMovePx = hitboxCfg.gesture?.maxMovePx ?? 10;
  for (const region of hitboxCfg.regions) {
    const el = document.createElement("div");
    el.className = "hitbox";
    el.dataset.region = region.id;
    el.style.left = `${region.xPercent}%`;
    el.style.top = `${region.yPercent}%`;
    el.style.width = `${region.widthPercent}%`;
    el.style.height = `${region.heightPercent}%`;
    bindHitboxGesture(el, maxMovePx);
    dom.hitboxLayer.appendChild(el);
  }
}

// ---------- Gaze & Blink Triggers ----------
function triggerBlink() {
  if (spriteState.isBlinking) return;
  clearBlinkTimers();

  spriteState.isBlinking = true;
  spriteState.blinkFrame = FRAME.BLINK_HALF;
  renderSpriteFrame();

  spriteState.blinkTimeouts.push(
    setTimeout(() => {
      spriteState.blinkFrame = FRAME.BLINK_CLOSED;
      renderSpriteFrame();
    }, 65),
    setTimeout(() => {
      spriteState.blinkFrame = FRAME.BLINK_HALF;
      renderSpriteFrame();
    }, 165),
    setTimeout(() => {
      spriteState.isBlinking = false;
      renderSpriteFrame();
    }, 235)
  );
}

function triggerWindowGaze() {
  if (spriteState.gaze === "user") return;
  spriteState.gaze = "window";
  spriteState.windowActiveFor = spriteState.cfg.timingsMs.windowDuration;
  renderSpriteFrame();
}

function triggerTouchGaze() {
  spriteState.gaze = "user";
  spriteState.windowActiveFor = 0;
  spriteState.nextWindowIn = spriteState.cfg.timingsMs.windowInterval;
  spriteState.touchActiveFor = spriteState.cfg.timingsMs.touchDuration;
  renderSpriteFrame();
}

function resetSpriteTimers() {
  const { windowInterval, blinkInterval } = spriteState.cfg.timingsMs;
  clearBlinkTimers();
  spriteState.isBlinking = false;
  spriteState.gaze = "default";
  spriteState.windowActiveFor = 0;
  spriteState.touchActiveFor = 0;
  spriteState.nextWindowIn = windowInterval;
  spriteState.nextBlinkIn = blinkInterval;
  renderSpriteFrame();
}

function tickSprites(now) {
  const dt = Math.min(250, now - spriteState.lastTick);
  spriteState.lastTick = now;

  const timings = spriteState.cfg.timingsMs;

  spriteState.nextBlinkIn -= dt;
  if (spriteState.nextBlinkIn <= 0) {
    triggerBlink();
    spriteState.nextBlinkIn = timings.blinkInterval;
  }

  if (spriteState.gaze === "user") {
    spriteState.touchActiveFor -= dt;
    if (spriteState.touchActiveFor <= 0) {
      if (timings.resetTimersAfterTouch) {
        resetSpriteTimers();
      } else {
        spriteState.gaze = "default";
        renderSpriteFrame();
      }
    }
  } else if (spriteState.gaze === "window") {
    spriteState.windowActiveFor -= dt;
    if (spriteState.windowActiveFor <= 0) {
      spriteState.gaze = "default";
      spriteState.nextWindowIn = timings.windowInterval;
      renderSpriteFrame();
    }
  } else {
    spriteState.nextWindowIn -= dt;
    if (spriteState.nextWindowIn <= 0) {
      triggerWindowGaze();
    }
  }

  dom.tWindow.textContent = spriteState.gaze === "window"
    ? `aktif ${(spriteState.windowActiveFor / 1000).toFixed(1)}s`
    : `${Math.max(0, spriteState.nextWindowIn / 1000).toFixed(1)}s`;
  dom.tBlink.textContent = `${Math.max(0, spriteState.nextBlinkIn / 1000).toFixed(1)}s`;
  dom.tTouch.textContent = spriteState.gaze === "user"
    ? `${Math.max(0, spriteState.touchActiveFor / 1000).toFixed(1)}s`
    : "idle";

  requestAnimationFrame(tickSprites);
}

// ---------- Config Loading ----------
function applyConfig(rawConfig) {
  spriteState.cfg = {
    ...DEFAULT_CONFIG,
    ...rawConfig,
    assets: { ...DEFAULT_CONFIG.assets, ...rawConfig.assets },
    layout: { ...DEFAULT_CONFIG.layout, ...rawConfig.layout },
    calibration: { ...DEFAULT_CONFIG.calibration, ...rawConfig.calibration },
    timingsMs: { ...DEFAULT_CONFIG.timingsMs, ...rawConfig.timingsMs }
  };

  dom.baseImage.src = resolveAssetPath(spriteState.cfg.assets.base);
  dom.eyesSheetImg.src = resolveAssetPath(spriteState.cfg.assets.eyesSheet);

  buildHitboxes(spriteState.cfg.hitbox);
  updateEyesGeometry();
  resetSpriteTimers();
}

// ---------- Pemutar Hybrid (Lokal + YouTube IFrame) ----------
const $ = (id) => document.getElementById(id);
const STORE = "spritedesk.pustaka";
const SEARCH_ENDPOINTS = [
  "/api/search",
  "https://richmusic.vercel.app/api/search"
];
const LOOP_MODES = ["Mati", "Semua", "1 lagu"];

let lib = { playlists: {}, loved: [], queue: [], all: [], items: {} };
try { Object.assign(lib, JSON.parse(localStorage.getItem(STORE))); } catch {}
lib.playlists = lib.playlists || {};
lib.loved = lib.loved || [];
lib.queue = lib.queue || [];
lib.all = lib.all || [];
lib.items = lib.items || {};

const files = new Map(); // nama file lokal -> objectURL sementara
const audio = new Audio();

let ytPlayer = null;
let ytReady = false;
let ytTimer = null;
let playToken = 0;
let activeEngine = "local"; // "local" | "yt"
let drawerMode = "library"; // "library" | "search"
let searchResults = [];
let searchAbort = null;
let loopMode = 0;
try { loopMode = Number(localStorage.getItem("spritedesk.ulang")) % 3 || 0; } catch {}

function normalizeId(raw) {
  if (typeof raw !== "string" || !raw) return null;
  if (raw.startsWith("yt:") || raw.startsWith("local:")) return raw;
  const id = `local:${raw}`;
  if (!lib.items[id]) {
    const clean = raw.replace(/\.[^.]+$/, "");
    const cut = clean.indexOf(" - ");
    lib.items[id] = {
      id,
      kind: "local",
      name: raw,
      title: cut > 0 ? clean.slice(cut + 3) : clean,
      artist: cut > 0 ? clean.slice(0, cut) : "Dari perangkat"
    };
  }
  return id;
}

const unique = (list) => [...new Set(list)];

function migrateLib() {
  const mapList = (arr) => unique((arr || []).map(normalizeId).filter(Boolean));
  lib.queue = mapList(lib.queue);
  lib.loved = mapList(lib.loved);
  lib.all = mapList([...(lib.all || []), ...lib.queue, ...lib.loved, ...Object.values(lib.playlists).flat()]);
  for (const [k, v] of Object.entries(lib.playlists)) {
    lib.playlists[k] = mapList(v);
  }
}
migrateLib();

let current = lib.queue[0] || null;
let target = null; // playlist tujuan saat memilih file lokal
let view = null; // null = tampilan folder

const getItem = (id) => {
  if (!id) return null;
  if (lib.items[id]) return lib.items[id];
  if (id.startsWith("yt:")) {
    return { id, kind: "yt", videoId: id.slice(3), title: id.slice(3), artist: "YouTube" };
  }
  const rawName = id.startsWith("local:") ? id.slice(6) : id;
  return { id, kind: "local", name: rawName, title: rawName.replace(/\.[^.]+$/, ""), artist: "Artis tidak diketahui" };
};

const title = (id) => (id ? getItem(id)?.title || String(id) : "");
const artistOf = (id) => (id ? getItem(id)?.artist || "Artis tidak diketahui" : "");
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(lib)); } catch {} };

function isEnginePlaying() {
  if (activeEngine === "yt") {
    return Boolean(ytReady && ytPlayer?.getPlayerState && ytPlayer.getPlayerState() === 1);
  }
  return !audio.paused;
}

function syncPlayUi(playingOverride) {
  const playing = typeof playingOverride === "boolean" ? playingOverride : isEnginePlaying();
  dom.eqBars.classList.toggle("playing", playing);
  dom.playIcon.innerHTML = playing
    ? '<path d="M6 5h4v14H6zm8 0h4v14h-4z"></path>'
    : '<path d="M8 5v14l11-7z"></path>';
  renderLibrary();
}

function showMode() {
  audio.loop = loopMode === 2;
  $("loopText").textContent = loopMode === 2 ? "1" : "";
  dom.btnLoop.classList.toggle("active", loopMode > 0);
  dom.btnLoop.setAttribute("aria-label", `Ulangi: ${["mati", "semua lagu di antrean", "satu lagu"][loopMode]}`);
}

function stopYtPoll() {
  if (ytTimer) {
    clearInterval(ytTimer);
    ytTimer = null;
  }
}

function startYtPoll() {
  stopYtPoll();
  ytTimer = setInterval(() => {
    if (activeEngine !== "yt" || !ytPlayer?.getCurrentTime) return;
    const cur = ytPlayer.getCurrentTime() || 0;
    const dur = ytPlayer.getDuration() || 0;
    dom.seekBar.max = dur || 0;
    dom.seekBar.value = cur;
    dom.timeCurrent.textContent = formatTime(cur);
    dom.timeTotal.textContent = formatTime(dur);
  }, 500);
}

function ensureYt(videoId, play, token) {
  if (!window.YT?.Player) {
    if (!document.getElementById("ytIframeApi")) {
      const s = document.createElement("script");
      s.id = "ytIframeApi";
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    }
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") prevReady();
      ytReady = true;
      if (token === playToken) ensureYt(videoId, play, token);
    };
    return;
  }

  if (!ytPlayer) {
    ytPlayer = new YT.Player("ytPlayer", {
      height: "1",
      width: "1",
      videoId,
      playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady: () => {
          ytReady = true;
          if (token === playToken && play) ytPlayer.playVideo();
        },
        onStateChange: (e) => {
          if (activeEngine !== "yt") return;
          if (e.data === YT.PlayerState.PLAYING) {
            startYtPoll();
            syncPlayUi(true);
            render("");
          } else if (e.data === YT.PlayerState.PAUSED) {
            stopYtPoll();
            syncPlayUi(false);
          } else if (e.data === YT.PlayerState.ENDED) {
            stopYtPoll();
            syncPlayUi(false);
            if (loopMode === 2) {
              ytPlayer.seekTo(0, true);
              ytPlayer.playVideo();
            } else if (loopMode === 1 || lib.queue.indexOf(current) < lib.queue.length - 1) {
              step(1);
            }
          }
        },
        onError: () => {
          stopYtPoll();
          syncPlayUi(false);
          if (activeEngine === "yt") render("Stream YouTube gagal diputar");
        }
      }
    });
    return;
  }

  if (ytReady && ytPlayer.loadVideoById) {
    ytPlayer.loadVideoById(videoId);
    if (!play) ytPlayer.pauseVideo();
  }
}

function load(id, play) {
  const token = ++playToken;
  current = id;
  stopYtPoll();
  audio.pause();
  if (ytReady && ytPlayer?.pauseVideo) {
    try { ytPlayer.pauseVideo(); } catch {}
  }

  const item = getItem(id);
  dom.seekBar.value = 0;
  dom.seekBar.max = 0;
  dom.timeCurrent.textContent = dom.timeTotal.textContent = "0:00";

  if (item?.kind === "yt" && item.videoId) {
    activeEngine = "yt";
    audio.removeAttribute("src");
    ensureYt(item.videoId, play, token);
    render(play ? "Memuat YouTube..." : "");
  } else if (item && files.has(item.name)) {
    activeEngine = "local";
    audio.src = files.get(item.name);
    if (play) audio.play().catch(() => render("Lagu ini tidak bisa diputar"));
    render("");
  } else {
    activeEngine = "local";
    audio.removeAttribute("src");
    render(id ? "Pilih ulang file lagu ini" : "");
  }
  syncPlayUi(false);
}

function step(dir) {
  if (!lib.queue.length) return;
  const i = lib.queue.indexOf(current);
  load(lib.queue[(i + dir + lib.queue.length) % lib.queue.length], true);
}

function togglePlay() {
  if (!current) return setDrawer(true);
  const item = getItem(current);
  if (item?.kind === "yt" && item.videoId) {
    activeEngine = "yt";
    if (!ytPlayer || !ytReady) {
      ensureYt(item.videoId, true, ++playToken);
      render("Memuat YouTube...");
      return;
    }
    if (isEnginePlaying()) ytPlayer.pauseVideo();
    else ytPlayer.playVideo();
    return;
  }

  if (!item || !files.has(item.name)) return setDrawer(true);
  activeEngine = "local";
  if (!audio.src) audio.src = files.get(item.name);
  if (audio.paused) audio.play().catch(() => render("Lagu ini tidak bisa diputar"));
  else audio.pause();
}

function pauseActive() {
  if (activeEngine === "yt") {
    if (ytReady && ytPlayer?.pauseVideo) ytPlayer.pauseVideo();
  } else {
    audio.pause();
  }
}

function playActive() {
  if (activeEngine === "yt") {
    if (ytReady && ytPlayer?.playVideo) ytPlayer.playVideo();
  } else if (current) {
    const item = getItem(current);
    if (item && files.has(item.name)) {
      if (!audio.src) audio.src = files.get(item.name);
      audio.play().catch(() => render("Lagu ini tidak bisa diputar"));
    }
  }
}

function extractSearchItems(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return [];
  if (Array.isArray(data.sections)) {
    return data.sections.flatMap((sec) => (Array.isArray(sec?.items) ? sec.items : []));
  }
  return data.songs || data.items || data.results || [];
}

function formatArtistNames(r) {
  if (typeof r?.artist === "string" && r.artist.trim()) return r.artist.trim();
  if (typeof r?.author === "string" && r.author.trim()) return r.author.trim();
  if (Array.isArray(r?.artists) && r.artists.length) {
    const names = r.artists.map((a) => a?.name).filter(Boolean);
    if (names.length) return names.join(", ");
  }
  return "YouTube";
}

async function runSearch(q) {
  const query = q.trim();
  if (!query) return;
  searchAbort?.abort();
  searchAbort = new AbortController();
  const status = $("searchStatus");
  status.hidden = false;
  status.textContent = "Mencari...";

  let lastErr = null;
  try {
    for (const base of SEARCH_ENDPOINTS) {
      try {
        const res = await fetch(`${base}?q=${encodeURIComponent(query)}&filter=songs`, {
          signal: searchAbort.signal
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const rawList = extractSearchItems(data);
        const seen = new Set();

        searchResults = rawList
          .filter((r) => r && typeof r === "object" && typeof r.videoId === "string" && r.videoId.trim())
          .map((r) => {
            const videoId = r.videoId.trim();
            if (seen.has(videoId)) return null;
            seen.add(videoId);
            const id = `yt:${videoId}`;
            lib.items[id] = {
              id,
              kind: "yt",
              videoId,
              title: typeof r.title === "string" && r.title.trim() ? r.title.trim() : "Tanpa judul",
              artist: formatArtistNames(r)
            };
            return id;
          })
          .filter(Boolean);

        status.textContent = searchResults.length ? `${searchResults.length} hasil` : "Tidak ada hasil";
        renderLibrary();
        return;
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error("Semua endpoint pencarian gagal");
  } catch (err) {
    if (err?.name === "AbortError") return;
    status.textContent = "Gagal memuat hasil (cek CORS / koneksi)";
  }
}


function el(tag, cls, text, action) {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  if (action) node.addEventListener("click", action);
  return node;
}

function dragRow(handle, li, done) {
  handle.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    handle.setPointerCapture(e.pointerId);
    const list = li.parentNode;
    const move = (ev) => {
      const rows = [...list.children].filter((r) => r !== li);
      const before = rows.find((r) => {
        const box = r.getBoundingClientRect();
        return ev.clientY < box.top + box.height / 2;
      });
      const all = [...list.children];
      const from = all.indexOf(li);
      const to = before ? rows.indexOf(before) : rows.length;
      if (to > from) list.insertBefore(all[from + 1], li);
      else if (to < from) list.insertBefore(all[from - 1], li.nextSibling);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      done([...list.children].map((r) => r.dataset.id));
      save();
      render();
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end, { once: true });
  });
}

const commit = () => { save(); render(); };

function closeSheet() { $("sheet").hidden = true; syncBack(); }

function sheet(heading, items, onName, value = "") {
  const box = $("sheetBox");
  box.replaceChildren(el("h3", "", heading));
  box.onsubmit = (e) => e.preventDefault();
  if (onName) {
    const input = el("input", "", "");
    input.value = value;
    input.maxLength = 40;
    input.placeholder = "Nama playlist";
    const ok = el("button", "", "Simpan");
    box.append(input, ok);
    box.onsubmit = (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name || name === "Disukai" || ["Semua lagu", "Liked Songs", "Offline Music"].includes(name)) return;
      if (name !== value && Object.hasOwn(lib.playlists, name)) return;
      closeSheet();
      onName(name);
    };
  }
  for (const [label, action] of items) {
    const btn = el("button", "", label, () => { closeSheet(); action(); });
    btn.type = "button";
    box.append(btn);
  }
  const cancel = el("button", "", "Batal", closeSheet);
  cancel.type = "button";
  box.append(cancel);
  $("sheet").hidden = false;
  pushBack();
}

function playNext(id) {
  if (id === current) return;
  lib.queue = lib.queue.filter((x) => x !== id);
  const idx = lib.queue.indexOf(current);
  lib.queue.splice(idx >= 0 ? idx + 1 : lib.queue.length, 0, id);
  if (!current) load(id, false);
  commit();
}

function addToQueue(id) {
  lib.queue = id === current ? unique([...lib.queue, id]) : [...lib.queue.filter((x) => x !== id), id];
  if (!current) load(id, false);
  commit();
}

function songMenu(id, name, isSearchRow = false) {
  const items = [
    ["Putar Berikutnya", () => playNext(id)],
    ["Tambah ke Antrean", () => addToQueue(id)],
    ["Tambahkan ke Playlist", () => sheet("Pilih playlist", Object.keys(lib.playlists).map((p) =>
      [p, () => {
        lib.all = unique([...lib.all, id]);
        lib.playlists[p] = unique([...lib.playlists[p], id]);
        commit();
      }]))]
  ];
  if (!isSearchRow) items.push(["Hapus", () => {
    const without = (list) => list.filter((x) => x !== id);
    if (name === "Semua lagu") return removeOffline(id);
    if (name === "Disukai") lib.loved = without(lib.loved);
    else lib.playlists[name] = without(lib.playlists[name]);
    commit();
  }]);
  sheet(title(id), items);
}

function listMenu(name) {
  sheet(name, [
    ["Ganti nama", () => sheet("Ganti nama", [], (next) => {
      lib.playlists = Object.fromEntries(Object.entries(lib.playlists).map(([k, v]) => [k === name ? next : k, v]));
      view = next;
      commit();
    }, name)],
    ["Hapus playlist", () => sheet(`Hapus "${name}"?`, [["Ya, hapus", () => {
      delete lib.playlists[name];
      view = null;
      commit();
    }]])]
  ]);
}

const LABELS = { "Disukai": "Liked Songs", "Semua lagu": "Offline Music" };
const allLists = () => ({
  "Disukai": lib.loved,
  "Semua lagu": lib.all.filter((id) => getItem(id).kind === "local"),
  ...lib.playlists
});

function removeOffline(id) {
  sheet("Hapus dari Library? File di HP tetap ada.", [["Ya, hapus", () => {
    const without = (list) => list.filter((x) => x !== id);
    const name = getItem(id).name;
    const wasCurrent = id === current;
    lib.all = without(lib.all);
    lib.loved = without(lib.loved);
    lib.queue = without(lib.queue);
    for (const key of Object.keys(lib.playlists)) lib.playlists[key] = without(lib.playlists[key]);
    if (wasCurrent) load(lib.queue[0] || null, false);
    if (files.has(name)) URL.revokeObjectURL(files.get(name));
    files.delete(name);
    delete lib.items[id];
    commit();
  }]]);
}

function newList() {
  sheet("Playlist baru", [], (name) => { lib.playlists[name] = []; view = name; commit(); });
}

function toggleLove(id) {
  if (!id) return;
  lib.loved = lib.loved.includes(id) ? lib.loved.filter((x) => x !== id) : [...lib.loved, id];
  if (!lib.all.includes(id)) lib.all = unique([...lib.all, id]);
  commit();
}

function setOrder(ids) {
  if (view === "Semua lagu") lib.all = [...ids, ...lib.all.filter((x) => !ids.includes(x))];
  else if (view === "Disukai") lib.loved = ids;
  else lib.playlists[view] = ids;
  commit();
}

function thumb(id) {
  const item = id && getItem(id);
  if (item?.kind === "yt") {
    const img = el("img", "thumb", "");
    img.src = `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/mqdefault.jpg`;
    img.alt = "";
    img.loading = "lazy";
    return img;
  }
  return el("span", "thumb", id ? "♪" : "");
}

function songCard(id, ids, isSearchRow = false) {
  const item = getItem(id);
  const li = el("li", id === current ? "on" : "", "");
  li.dataset.id = id;
  if (!isSearchRow) {
    const handle = el("button", "act drag", "⠿");
    dragRow(handle, li, setOrder);
    li.append(handle);
  }
  // Daftar tempat lagu diketuk menjadi antrean
  const play = () => {
    if (isSearchRow) lib.all = unique([...lib.all, id]);
    lib.queue = [...ids];
    if (lib.shuffle) shuffleQueue(id);
    save();
    load(id, true);
  };
  const name = el("button", "name", item.title, play);
  name.append(el("small", "", item.artist));
  const art = thumb(id);
  art.addEventListener("click", play);
  li.append(art, name);
  if (id === current) {
    const eq = el("span", isEnginePlaying() ? "eq-now" : "eq-now paused", "");
    eq.append(el("i", "", ""), el("i", "", ""), el("i", "", ""));
    li.append(eq);
  }
  li.append(el("button", "act", "⋮", () => songMenu(id, view, isSearchRow)));
  return li;
}

function renderResults() {
  const query = $("searchInput").value.trim().toLowerCase();
  $("resultsBox").hidden = !query;
  if (!query) return $("results").replaceChildren();
  const local = lib.all.filter((id) => getItem(id).kind === "local" && `${title(id)} ${artistOf(id)}`.toLowerCase().includes(query));
  const found = unique([...local, ...searchResults]);
  $("results").replaceChildren(...found.map((id) => songCard(id, found, true)));
}

function openFolder(name) {
  view = name;
  renderLibrary();
}

function folderTile(name, ids) {
  const tile = el("button", "folder", "", () => openFolder(name));
  const cover = el("span", "cover", "");
  cover.append(...[0, 1, 2, 3].map((i) => thumb(ids[i])));
  tile.append(cover, el("span", "", LABELS[name] || name), el("small", "", `${ids.length} lagu`));
  return tile;
}

function renderLibrary() {
  renderResults();
  const lists = allLists();
  if (view && !Object.hasOwn(lists, view)) view = null;
  $("folders").hidden = Boolean(view);
  $("folderHead").replaceChildren();
  if (!view) {
    const add = el("button", "folder", "", newList);
    add.append(el("span", "cover plus", "+"), el("span", "", "Create Playlist"));
    $("folders").replaceChildren(...Object.entries(lists).map(([n, ids]) => folderTile(n, ids)), add);
    return $("songs").replaceChildren();
  }
  const ids = lists[view];
  $("folderHead").append(el("button", "chip", "‹", () => openFolder(null)), el("span", "", LABELS[view] || view));
  if (view === "Semua lagu") $("folderHead").append(el("button", "chip", "Pilih folder", () => { target = null; $("folderPick").click(); }));
  if (Object.hasOwn(lib.playlists, view)) $("folderHead").append(el("button", "chip", "⋮", () => listMenu(view)));
  $("songs").replaceChildren(...ids.map((id) => songCard(id, ids)));
}

function render(message) {
  dom.trackTitle.textContent = current ? title(current) : "Belum ada lagu";
  const item = getItem(current);
  dom.trackArtist.textContent = message || (item ? item.artist : "Tambahkan lewat tab di kiri");
  const loved = lib.loved.includes(current);
  dom.btnLove.classList.toggle("active", loved);
  dom.btnLove.setAttribute("aria-pressed", String(loved));
  if ("mediaSession" in navigator && current) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: title(current),
      artist: artistOf(current)
    });
  }

  $("queue").replaceChildren(...lib.queue.map((id) => {
    const li = el("li", "", "");
    li.dataset.id = id;
    const handle = el("button", "act drag", "≡");
    dragRow(handle, li, (ids) => { lib.queue = ids; });
    handle.hidden = Boolean(lib.locked);
    li.append(
      handle,
      el("button", id === current ? "name on" : "name", title(id), () => load(id, true)),
      el("button", "act", "✕", () => {
        lib.queue = lib.queue.filter((x) => x !== id);
        save();
        if (id === current) load(lib.queue[0] || null, false);
        else render();
      })
    );
    return li;
  }));

  renderLibrary();
}

// ---------- Tombol kembali HP ----------
const anyOpen = () => !$("sheet").hidden || $("drawer").classList.contains("open") || $("dock").classList.contains("open");
function pushBack() { if (!history.state) history.pushState(1, ""); }
function syncBack() { setTimeout(() => { if (!anyOpen() && history.state) history.back(); }, 0); }
window.addEventListener("popstate", () => {
  if (!$("sheet").hidden) $("sheet").hidden = true;
  else if ($("drawer").classList.contains("open")) setDrawer(false);
  else if ($("dock").classList.contains("open")) setQueue(false);
  if (anyOpen()) pushBack();
});

// ---------- Tema ----------
const THEME_KEY = "spritedesk.tema";
function applyTheme() {
  const choice = $("themeSel").value;
  const hour = new Date().getHours();
  const name = THEMES[choice] ? choice : hour >= 5 && hour < 18 ? "day" : "night";
  if (name !== theme) setTheme(name);
}

function bindExtras() {
  try { $("themeSel").value = localStorage.getItem(THEME_KEY) || "auto"; } catch {}
  $("themeSel").addEventListener("change", () => {
    try { localStorage.setItem(THEME_KEY, $("themeSel").value); } catch {}
    applyTheme();
  });
  setInterval(applyTheme, 30000);
  document.addEventListener("visibilitychange", applyTheme);
  $("sheet").addEventListener("click", (e) => { if (e.target === $("sheet")) closeSheet(); });
  $("btnShuffle").addEventListener("click", () => {
    lib.shuffle = !lib.shuffle;
    if (lib.shuffle) shuffleQueue(current);
    else {
      const saved = lib.unshuffled || [];
      lib.queue = [...saved.filter((x) => lib.queue.includes(x)), ...lib.queue.filter((x) => !saved.includes(x))];
    }
    commit();
    showPanelState();
  });
  $("btnLock").addEventListener("click", () => {
    lib.locked = !lib.locked;
    commit();
    showPanelState();
  });
  $("btnInfo").addEventListener("click", showInfo);
  showPanelState();
  if ("mediaSession" in navigator) {
    const actions = {
      play: () => playActive(),
      pause: () => pauseActive(),
      previoustrack: () => step(-1),
      nexttrack: () => step(1)
    };
    for (const [name, fn] of Object.entries(actions)) {
      navigator.mediaSession.setActionHandler(name, fn);
    }
  }
}

function addFiles(input) {
  const picked = [...input.files].filter((f) =>
    f.type.startsWith("audio/") || /\.(mp3|m4a|aac|ogg|wav|flac|opus)$/i.test(f.name)
  );
  input.value = "";
  if (!picked.length) return;
  const ids = [];
  for (const f of picked) {
    if (files.has(f.name)) URL.revokeObjectURL(files.get(f.name));
    files.set(f.name, URL.createObjectURL(f));
    const id = `local:${f.name}`;
    const clean = f.name.replace(/\.[^.]+$/, "");
    const cut = clean.indexOf(" - ");
    lib.items[id] = {
      id,
      kind: "local",
      name: f.name,
      size: f.size,
      title: cut > 0 ? clean.slice(cut + 3) : clean,
      artist: cut > 0 ? clean.slice(0, cut) : "Dari perangkat"
    };
    ids.push(id);
  }
  lib.all = unique([...lib.all, ...ids]);
  const merge = (list) => unique([...list, ...ids]);
  if (target) lib.playlists[target] = merge(lib.playlists[target] || []);
  else if (!lib.queue.length) lib.queue = ids;
  save();
  if (isEnginePlaying()) render();
  else {
    const curItem = getItem(current);
    const keepCur = curItem && (curItem.kind === "yt" || files.has(curItem.name));
    load(keepCur ? current : ids[0], false);
  }
}

function shuffleQueue(first) {
  lib.unshuffled = [...lib.queue];
  const rest = lib.queue.filter((x) => x !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[k]] = [rest[k], rest[i]];
  }
  lib.queue = lib.queue.includes(first) ? [first, ...rest] : rest;
}

function showPanelState() {
  $("btnShuffle").classList.toggle("active", Boolean(lib.shuffle));
  $("btnShuffle").setAttribute("aria-pressed", String(Boolean(lib.shuffle)));
  $("btnLock").classList.toggle("locked", Boolean(lib.locked));
  $("btnLock").innerHTML = lib.locked
    ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
    : '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';
  $("btnLock").setAttribute("aria-label", lib.locked ? "Buka kunci antrean" : "Kunci antrean");
  $("btnLock").setAttribute("aria-pressed", String(Boolean(lib.locked)));
}

function showInfo() {
  const item = getItem(current);
  const lines = !item ? ["Belum ada lagu yang dipilih."] : [title(current), artistOf(current)];
  if (item?.kind === "yt") lines.push("Sumber: YouTube");
  else if (item) {
    lines.push("Sumber: file di perangkat", `Format: ${item.name.split(".").pop().toUpperCase()}`,
      item.size ? `Ukuran: ${(item.size / 1048576).toFixed(1)} MB` : "Ukuran: impor ulang file untuk melihat");
  }
  sheet("Info lagu", []);
  $("sheetBox").lastChild.before(...lines.map((text) => el("p", "", text)));
  $("sheetBox").lastChild.textContent = "Tutup";
}

function setQueue(open) {
  $("dock").classList.toggle("open", open);
  $("queueWrap").inert = !open;
  $("grab").setAttribute("aria-expanded", String(open));
  if (open) {
    const row = $("queue").querySelector(".on")?.parentNode;
    if (row) $("queue").scrollTop = row.offsetTop;
    pushBack();
  } else syncBack();
}

function setDrawer(open) {
  $("drawer").classList.toggle("open", open);
  $("drawer").inert = !open;
  $("listTab").setAttribute("aria-expanded", String(open));
  if (open) pushBack(); else syncBack();
}

function onSwipe(node, handler) {
  let start = null;
  node.addEventListener("pointerdown", (e) => { start = [e.clientX, e.clientY]; });
  node.addEventListener("pointerup", (e) => {
    if (start) handler(e.clientX - start[0], e.clientY - start[1]);
    start = null;
  });
  node.addEventListener("pointercancel", () => { start = null; });
}

// ---------- Event Listeners ----------
function bindEvents() {
  dom.baseImage.addEventListener("error", () => {
    dom.baseImage.style.display = "none";
    dom.baseFallback.style.display = "flex";
  });
  dom.toggleInspectorBtn.addEventListener("click", () => {
    const open = dom.inspector.classList.toggle("open");
    dom.toggleInspectorBtn.setAttribute("aria-expanded", String(open));
  });
  dom.btnTestWindow.addEventListener("click", triggerWindowGaze);
  dom.btnTestBlink.addEventListener("click", triggerBlink);
  dom.btnTestTouch.addEventListener("click", triggerTouchGaze);
  dom.btnResetTimers.addEventListener("click", resetSpriteTimers);
  dom.btnToggleHitbox.addEventListener("click", () => {
    const active = dom.appShell.classList.toggle("show-hitboxes");
    dom.btnToggleHitbox.textContent = active ? "Hide Hitbox" : "Show Hitbox";
  });

  dom.btnPlay.addEventListener("click", togglePlay);
  dom.btnPrev.addEventListener("click", () => step(-1));
  dom.btnNext.addEventListener("click", () => step(1));

  showMode();
  dom.btnLoop.addEventListener("click", () => {
    loopMode = (loopMode + 1) % 3;
    try { localStorage.setItem("spritedesk.ulang", loopMode); } catch {}
    showMode();
  });

  audio.addEventListener("ended", () => {
    if (activeEngine !== "local") return;
    if (loopMode === 1 || lib.queue.indexOf(current) < lib.queue.length - 1) step(1);
  });
  dom.btnLove.addEventListener("click", () => toggleLove(current));

  audio.addEventListener("play", () => { if (activeEngine === "local") syncPlayUi(true); });
  audio.addEventListener("pause", () => { if (activeEngine === "local") syncPlayUi(false); });
  audio.addEventListener("emptied", () => { if (activeEngine === "local") syncPlayUi(false); });
  audio.addEventListener("loadedmetadata", () => {
    if (activeEngine !== "local") return;
    dom.seekBar.max = audio.duration;
    dom.timeTotal.textContent = formatTime(audio.duration);
  });
  audio.addEventListener("timeupdate", () => {
    if (activeEngine !== "local") return;
    dom.seekBar.value = audio.currentTime;
    dom.timeCurrent.textContent = formatTime(audio.currentTime);
  });
  dom.seekBar.addEventListener("input", () => {
    const val = Number(dom.seekBar.value);
    if (activeEngine === "yt") {
      if (ytReady && ytPlayer?.seekTo) ytPlayer.seekTo(val, true);
    } else if (audio.src) {
      audio.currentTime = val;
    }
  });

  for (const zone of document.querySelectorAll("#grab, .track-row, .controls-row, .queue .drawer-head")) {
    onSwipe(zone, (dx, dy) => {
      if (Math.abs(dy) < 30 || Math.abs(dy) < Math.abs(dx)) return;
      setQueue(dy < 0);
    });
  }
  $("grab").addEventListener("click", () => setQueue(!$("dock").classList.contains("open")));
  $("listTab").addEventListener("click", () => setDrawer(true));
  onSwipe($("listTab"), (dx) => { if (dx > 20) setDrawer(true); });
  onSwipe($("drawer"), (dx) => { if (dx < -40) setDrawer(false); });
  $("drawerClose").addEventListener("click", () => setDrawer(false));

  $("searchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    runSearch($("searchInput").value);
  });
  $("searchInput").addEventListener("input", () => {
    searchAbort?.abort();
    searchResults = [];
    $("searchStatus").textContent = "";
    $("searchStatus").hidden = true;
    renderResults();
  });
  $("btnHome").addEventListener("click", () => {
    $("searchInput").value = "";
    $("searchInput").dispatchEvent(new Event("input"));
    openFolder(null);
  });
  $("btnImport").addEventListener("click", () => {
    target = Object.hasOwn(lib.playlists, view ?? "") ? view : null;
    $("filePick").click();
  });
}

// ---------- Init ----------
bindEvents();
bindExtras();
load(current, false);
loadThemes().finally(() => {
  bindCalibration();
  setTheme("day");
  applyTheme();
  spriteState.lastTick = performance.now();
  requestAnimationFrame(tickSprites);
});
