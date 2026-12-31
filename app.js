/* =========================================================
   SpriteDesk — Application Logic (Clean & Separated)
   Reads SD/sprites.json (v1.2.0) with aspect-locked <img> strip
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
  calibration: {"xPercent": 53.8, "yPercent": 32.8, "scale": 0.65},
  hitbox: {
    enabled: true,
    gesture: {
      trigger: "pointerup",
      maxMovePx: 10
    },
    regions: [{"id": "head", "xPercent": 39, "yPercent": 18, "widthPercent": 38, "heightPercent": 28}, {"id": "shoulders", "xPercent": 41, "yPercent": 47, "widthPercent": 42, "heightPercent": 11}, {"id": "arm_left", "xPercent": 29, "yPercent": 48, "widthPercent": 14, "heightPercent": 16}, {"id": "arm_right", "xPercent": 64, "yPercent": 58, "widthPercent": 24, "heightPercent": 21}]
  },
  timingsMs: {"windowInterval": 20000, "windowDuration": 8000, "blinkInterval": 8000, "touchDuration": 6000, "resetTimersAfterTouch": false}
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
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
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
    left: `${c.xPercent}%`, top: `${c.yPercent}%`, width: size, height: size,
    transform: `translate(-50%, -50%) scale(${c.scale})`
  });
}

const THEMES = {"day": {"assets": {"base": "base-day.png", "eyesSheet": "eyes-sheet-day.png"}, "layout": {"type": "horizontal_strip", "frameCount": 5, "frameWidth": 209}, "calibration": {"xPercent": 53.8, "yPercent": 32.8, "scale": 0.65, "softRadialEdgeMask": {"enabled": true, "percent": 68}}}, "night": {"assets": {"base": "base-night.png", "eyesSheet": "eyes-sheet-night.png"}, "layout": {"type": "horizontal_strip", "frameCount": 5, "frameWidth": 201}, "calibration": {"xPercent": 53.4, "yPercent": 32.0, "scale": 0.65, "softRadialEdgeMask": {"enabled": true, "percent": 85}}}};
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
  try { raw = await (await fetch("SD/sprites.json")).json(); } catch {} // file:// memakai nilai bawaan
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

async function loadConfig() {
  try {
    const res = await fetch("SD/sprites.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    applyConfig(json);
  } catch {
    applyConfig(DEFAULT_CONFIG);
  }
}

// ---------- Pemutar ----------
const $ = (id) => document.getElementById(id);
const STORE = "spritedesk.pustaka";
let lib = { playlists: {}, loved: [], queue: [] };
try { Object.assign(lib, JSON.parse(localStorage.getItem(STORE))); } catch {}
const files = new Map(); // nama file -> URL sementara
const audio = new Audio();
let current = lib.queue[0] || null;
let target = null; // playlist tujuan saat memilih lagu

const title = (id) => id.replace(/\.[^.]+$/, "");
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(lib)); } catch {} };

function load(id, play) {
  current = id;
  audio.pause();
  if (files.has(id)) {
    audio.src = files.get(id);
    if (play) audio.play().catch(() => render("Lagu ini tidak bisa diputar"));
  } else {
    audio.removeAttribute("src");
  }
  dom.seekBar.value = 0;
  dom.timeCurrent.textContent = dom.timeTotal.textContent = "0:00";
  render(id && !files.has(id) ? "Pilih ulang file lagu ini" : "");
}

function step(dir) {
  if (!lib.queue.length) return;
  const i = lib.queue.indexOf(current);
  load(lib.queue[(i + dir + lib.queue.length) % lib.queue.length], true);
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
      // Pindahkan baris lain, agar pegangan tidak kehilangan sentuhan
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

let view = "Semua lagu";
const unique = (list) => [...new Set(list)];
lib.all = unique([...(lib.all || []), ...lib.queue, ...lib.loved, ...Object.values(lib.playlists).flat()]);
const commit = () => { save(); render(); };

function closeSheet() { $("sheet").hidden = true; syncBack(); }

// Menu pilihan; bila ada onName, tampil sebagai form nama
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
      if (!name || name === "Disukai" || name === "Semua lagu") return;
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
  lib.queue.splice(lib.queue.indexOf(current) + 1, 0, id);
  if (!current) load(id, false);
  commit();
}

function addToQueue(id) {
  lib.queue = unique([...lib.queue, id]);
  if (!current) load(id, false);
  commit();
}

function songMenu(id, name) {
  const items = [
    ["Putar selanjutnya", () => playNext(id)],
    ["Tambah ke antrean", () => addToQueue(id)],
    ["Tambah ke playlist", () => sheet("Pilih playlist", Object.keys(lib.playlists).map((p) =>
      [p, () => { lib.playlists[p] = unique([...lib.playlists[p], id]); commit(); }]))]
  ];
  if (name !== "Semua lagu") items.push(["Hapus dari playlist", () => {
    const without = (list) => list.filter((x) => x !== id);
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
        ["Hapus playlist", () => sheet(`Hapus "${name}"?`, [["Ya, hapus", () => { delete lib.playlists[name]; view = "Semua lagu"; commit(); }]])]
  ]);
}

const allLists = () => ({ "Semua lagu": lib.all, "Disukai": lib.loved, ...lib.playlists });

function newList() {
  sheet("Playlist baru", [], (name) => { lib.playlists[name] = []; view = name; commit(); });
}

function toggleLove(id) {
  if (!id) return;
  lib.loved = lib.loved.includes(id) ? lib.loved.filter((x) => x !== id) : [...lib.loved, id];
  commit();
}

function setOrder(ids) {
  if (view === "Semua lagu") lib.all = ids;
  else if (view === "Disukai") lib.loved = ids;
  else lib.playlists[view] = ids;
  commit();
}

function songCard(id, ids) {
  const li = el("li", id === current ? "on" : "", "");
  li.dataset.id = id;
  const handle = el("button", "act drag", "⠿");
  dragRow(handle, li, setOrder);
  const play = () => { lib.queue = [...ids]; save(); load(id, true); };
  const cut = title(id).indexOf(" - ");
  const name = el("button", "name", cut > 0 ? title(id).slice(cut + 3) : title(id), play);
  name.append(el("small", "", cut > 0 ? title(id).slice(0, cut) : "Artis tidak diketahui"));
  const playing = id === current && !audio.paused;
  li.append(handle, el("button", "act", playing ? "ılı" : "▶", play), name,
    el("button", "act", lib.loved.includes(id) ? "♥" : "♡", () => toggleLove(id)),
    el("button", "act", "⋮", () => songMenu(id, view)));
  return li;
}

function renderLibrary() {
  const lists = allLists();
  if (!Object.hasOwn(lists, view)) view = "Semua lagu";
  const ids = lists[view];
  $("btnPick").textContent = `${view} (${ids.length}) ▾`;
  $("btnManage").hidden = !Object.hasOwn(lib.playlists, view);
  $("songs").replaceChildren(...ids.map((id) => songCard(id, ids)));
}

function render(message) {
  dom.trackTitle.textContent = current ? title(current) : "Belum ada lagu";
  dom.trackArtist.textContent = message || (current ? "Dari perangkat" : "Tambahkan lewat tab di kiri");
  const loved = lib.loved.includes(current);
  dom.btnLove.classList.toggle("active", loved);
  dom.btnLove.setAttribute("aria-pressed", String(loved));
  if ("mediaSession" in navigator && current) navigator.mediaSession.metadata = new MediaMetadata({ title: title(current) });

  $("queue").replaceChildren(...lib.queue.map((id) => {
    const li = el("li", "", "");
    li.dataset.id = id;
    const handle = el("button", "act drag", "≡");
    dragRow(handle, li, (ids) => { lib.queue = ids; });
    li.append(handle,
      el("button", id === current ? "name on" : "name", title(id), () => load(id, true)),
      el("button", "act", "✕", () => {
        lib.queue = lib.queue.filter((x) => x !== id);
        save();
        if (id === current) load(lib.queue[0] || null, false);
        else render();
      }));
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
    const rest = lib.queue.filter((x) => x !== current);
    for (let i = rest.length - 1; i > 0; i--) {
      const k = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[k]] = [rest[k], rest[i]];
    }
    lib.queue = lib.queue.includes(current) ? [current, ...rest] : rest;
    commit();
  });
  if ("mediaSession" in navigator) {
    const actions = { play: () => audio.play(), pause: () => audio.pause(), previoustrack: () => step(-1), nexttrack: () => step(1) };
    for (const [name, fn] of Object.entries(actions)) navigator.mediaSession.setActionHandler(name, fn);
  }
}

function addFiles(input) {
  const picked = [...input.files].filter((f) => f.type.startsWith("audio/") || /\.(mp3|m4a|aac|ogg|wav|flac|opus)$/i.test(f.name));
  input.value = "";
  if (!picked.length) return;
  for (const f of picked) {
    if (files.has(f.name)) URL.revokeObjectURL(files.get(f.name));
    files.set(f.name, URL.createObjectURL(f));
  }
  const ids = picked.map((f) => f.name);
  lib.all = unique([...lib.all, ...ids]);
  const merge = (list) => [...new Set([...list, ...ids])];
  if (target) lib.playlists[target] = merge(lib.playlists[target] || []);
  else lib.queue = merge(lib.queue);
  save();
  // Jangan ganggu lagu yang sedang diputar
  if (!audio.paused) render();
  else load(current && files.has(current) ? current : ids[0], false);
}

function setQueue(open) {
  $("dock").classList.toggle("open", open);
  $("queueWrap").inert = !open;
  $("grab").setAttribute("aria-expanded", String(open));
  if (open) pushBack(); else syncBack();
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

  dom.btnPlay.addEventListener("click", () => {
    if (!files.has(current)) return setDrawer(true);
    if (!audio.src) audio.src = files.get(current);
    if (audio.paused) audio.play().catch(() => render("Lagu ini tidak bisa diputar"));
    else audio.pause();
  });
  dom.btnPrev.addEventListener("click", () => step(-1));
  dom.btnNext.addEventListener("click", () => step(1));
  const modes = ["Mati", "Semua", "1 lagu"];
  let mode = 0;
  try { mode = Number(localStorage.getItem("spritedesk.ulang")) % 3 || 0; } catch {}
  const showMode = () => {
    audio.loop = mode === 2;
    $("loopText").textContent = modes[mode];
    dom.btnLoop.classList.toggle("active", mode > 0);
    dom.btnLoop.setAttribute("aria-label", `Ulangi: ${["mati", "semua lagu di antrean", "satu lagu"][mode]}`);
  };
  dom.btnLoop.addEventListener("click", () => {
    mode = (mode + 1) % 3;
    try { localStorage.setItem("spritedesk.ulang", mode); } catch {}
    showMode();
  });
  showMode();
  audio.addEventListener("ended", () => {
    if (mode === 1 || lib.queue.indexOf(current) < lib.queue.length - 1) step(1);
  });
  dom.btnLove.addEventListener("click", () => toggleLove(current));

  const icon = () => {
    dom.eqBars.classList.toggle("playing", !audio.paused);
    renderLibrary();
    dom.playIcon.innerHTML = audio.paused ? '<path d="M8 5v14l11-7z"></path>' : '<path d="M6 5h4v14H6zm8 0h4v14h-4z"></path>';
  };
  audio.addEventListener("play", icon);
  audio.addEventListener("pause", icon);
  audio.addEventListener("emptied", icon);
  audio.addEventListener("loadedmetadata", () => {
    dom.seekBar.max = audio.duration;
    dom.timeTotal.textContent = formatTime(audio.duration);
  });
  audio.addEventListener("timeupdate", () => {
    dom.seekBar.value = audio.currentTime;
    dom.timeCurrent.textContent = formatTime(audio.currentTime);
  });
  dom.seekBar.addEventListener("input", () => { if (audio.src) audio.currentTime = Number(dom.seekBar.value); });

  onSwipe($("dock"), (dx, dy) => {
    if (Math.abs(dy) < 30 || Math.abs(dy) < Math.abs(dx)) return;
    if (dy < 0) setQueue(true);
    else if ($("queueWrap").scrollTop === 0) setQueue(false);
  });
  $("grab").addEventListener("click", () => setQueue(!$("dock").classList.contains("open")));
  $("listTab").addEventListener("click", () => setDrawer(true));
  onSwipe($("listTab"), (dx) => { if (dx > 20) setDrawer(true); });
  onSwipe($("drawer"), (dx) => { if (dx < -40) setDrawer(false); });
  $("drawerClose").addEventListener("click", () => setDrawer(false));
  $("btnAdd").addEventListener("click", () => { target = null; $("filePick").click(); });
  $("filePick").addEventListener("change", (e) => addFiles(e.target));
  $("folderPick").addEventListener("change", (e) => addFiles(e.target));
  $("btnPick").addEventListener("click", () => sheet("Pilih daftar", [
    ...Object.entries(allLists()).map(([name, ids]) => [`${name} (${ids.length})`, () => { view = name; render(); }]),
    ["+ Tambahkan playlist", newList]
  ]));
  $("btnImport").addEventListener("click", () => {
    const to = Object.hasOwn(lib.playlists, view) ? view : null;
    sheet("Impor lagu", [
      ["Pilih file lagu", () => { target = to; $("filePick").click(); }],
      ["Pilih folder", () => { target = to; $("folderPick").click(); }]
    ]);
  });
  $("btnManage").addEventListener("click", () => listMenu(view));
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
