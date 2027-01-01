/* =========================================================
   STREET RUSH - script.js
   Sections: 1 Config & save  2 Audio  3 Textures  4 Cars
             5 World  6 Garage scene  7 Effects & post
             8 Race logic  9 UI & input  10 Main loop
   ========================================================= */
(() => {
'use strict';

if (!window.THREE) {
  document.getElementById('load-text').textContent = 'Could not load Three.js. Keep the assets folder next to index.html.';
  return;
}
if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;

/* ---------- 1. CONFIG & SAVE ---------- */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];
const fmt = n => Math.floor(n).toLocaleString('en-US');

const LANES = [-5.25, -1.75, 1.75, 5.25];
const ROAD_HALF = 8;

// stats are 0-100; upgrades add on top
const CARS = [
  { id: 'c4s', name: 'PORSCHE 911 4S', tag: 'Everyday sports car', price: 0, color: '#0a5cff', model: true,
    stats: { speed: 68, accel: 68, handling: 74, braking: 72 },
    shape: { model: 'c4s', len: 4.5 } },
  { id: 'survolt', name: 'CITROEN SURVOLT', tag: 'Electric concept coupe', price: 0, color: null, model: true,
    stats: { speed: 62, accel: 68, handling: 66, braking: 60 },
    shape: { model: 'survolt', len: 4.0 } },
  { id: 'gtr35', name: 'GT-R LB WORKS', tag: 'Wide-body street monster', price: 0, color: null, model: true,
    stats: { speed: 74, accel: 76, handling: 62, braking: 66 },
    shape: { model: 'gtr35', len: 4.8 } },
  { id: 'f1', name: 'McLAREN F1', tag: '1993 road legend', price: 0, color: '#ff6a00', model: true,
    stats: { speed: 84, accel: 78, handling: 72, braking: 70 },
    shape: { model: 'f1', len: 4.4 } },
  { id: 'p992', name: 'PORSCHE GT3 R', tag: 'Race car, superb braking', price: 0, color: null, model: true,
    stats: { speed: 82, accel: 80, handling: 86, braking: 90 },
    shape: { model: 'p992', len: 4.6 } },
  { id: 'm720', name: 'McLAREN 720S GT3', tag: 'Race car, quick and stable', price: 0, color: null, model: true,
    stats: { speed: 86, accel: 84, handling: 84, braking: 86 },
    shape: { model: 'm720', len: 4.7 } },
  { id: 'er9', name: 'LOTUS E-R9', tag: 'Endurance concept', price: 0, color: '#ffc400', model: true,
    stats: { speed: 93, accel: 90, handling: 86, braking: 84 },
    shape: { model: 'er9', len: 4.6 } },
  { id: 'idr', name: 'VW I.D.R', tag: 'Electric hill-climb weapon', price: 0, color: null, model: true,
    stats: { speed: 95, accel: 96, handling: 90, braking: 86 },
    shape: { model: 'idr', len: 4.9 } },
  { id: 'terzo', name: 'LAMBO TERZO', tag: 'Electric hypercar of the future', price: 0, color: null, model: true,
    stats: { speed: 98, accel: 97, handling: 88, braking: 90 },
    shape: { model: 'terzo', len: 4.7 } },
];
const COLORS = ['#FF304F', '#087CFF', '#FFC400', '#e8eefc', '#00E5FF', '#8a2be2', '#10b981', '#141820'];
const UPGRADES = [
  { id: 'engine', name: 'ENGINE', desc: 'Higher top speed', img: 'part_engine' },
  { id: 'turbo', name: 'TURBO', desc: 'Faster acceleration, stronger nitro', img: 'part_turbo' },
  { id: 'brakes', name: 'BRAKES', desc: 'Shorter stopping distance', img: 'part_brakes' },
  { id: 'tires', name: 'TIRES', desc: 'Quicker steering and grip', img: 'part_tires' },
];
const MAX_LEVEL = 5;
const upgradeCost = lvl => 600 + lvl * 500;

// time-of-day looks: sun colour/strength, sky haze, ambient and how many windows glow
const TOD = {
  day:      { sun: 0xffdcac, sunI: 2.9, pos: [-20, 11, 10], hemi: 0xa8c6ff, hemiG: 0x5a4a3a, hemiI: .68, fog: 0xc4d6ee, tint: 0xf4f8ff, cap: 0x2c579c, win: .22, neon: false },
  sunset:   { sun: 0xff9a52, sunI: 2.9, pos: [-22, 8, 14],  hemi: 0xffc9a0, hemiG: 0x4a3a52, hemiI: .85, fog: 0xf0b48a, tint: 0xffc49a, cap: 0x6a5a9a, win: .35, neon: false },
  overcast: { sun: 0xdfe6f0, sunI: 1.1, pos: [-8, 20, 8],   hemi: 0xc8d2de, hemiG: 0x59606a, hemiI: 1.4, fog: 0xb4bcc6, tint: 0xa9b3c0, cap: 0x7f8b9c, win: .1, neon: false },
  morning:  { sun: 0xfff3d8, sunI: 2.3, pos: [-18, 12, 12], hemi: 0xb4d0ff, hemiG: 0x70685a, hemiI: 1.0, fog: 0xd2e0ee, tint: 0xdfeaff, cap: 0x4a86d8, win: 0, neon: false },
  dusk:     { sun: 0xff5a3a, sunI: 1.5, pos: [-24, 6, 16],  hemi: 0x7a6ab0, hemiG: 0x20142a, hemiI: .7, fog: 0x6e4c70, tint: 0x9a7aa8, cap: 0x2a2250, win: .5, neon: true },
};
const CAREER = [
  { tod: 'day', name: 'DOWNTOWN', desc: 'Wide avenues, light traffic.', dist: 1800, rival: 55, density: .65, reward: 900, sky: 0x1a1450, accent: 0x00e5ff },
  { tod: 'sunset', name: 'NEON BAY', desc: 'Pink-lit waterfront strip.', dist: 2300, rival: 60, density: .8, reward: 1400, sky: 0x3a0f48, accent: 0xff3dcb },
  { tod: 'overcast', name: 'IRON DOCKS', desc: 'Bridges and heavy trucks.', dist: 2700, rival: 66, density: .95, reward: 2000, sky: 0x0c2b36, accent: 0xffc400 },
  { tod: 'morning', name: 'SKYLINE LOOP', desc: 'Fast rivals, tight gaps.', dist: 3200, rival: 73, density: 1.05, reward: 2800, sky: 0x101e5c, accent: 0x087cff },
  { tod: 'dusk', name: 'MIDNIGHT CROWN', desc: 'The final. Bring upgrades.', dist: 3800, rival: 80, density: 1.15, reward: 4500, sky: 0x2a0816, accent: 0xff304f },
];
const NIGHT = [
  { name: 'AGAINST THE CLOCK', desc: 'Cover 1,500 m in 45 seconds.', type: 'dist', goal: 1500, time: 45, density: 1.0, reward: 1200 },
  { name: 'GOLD FEVER', desc: 'Collect 30 coins in 60 seconds.', type: 'coins', goal: 30, time: 60, density: 1.0, reward: 1600 },
  { name: 'THREAD THE NEEDLE', desc: 'Make 10 near misses in 70 seconds.', type: 'near', goal: 10, time: 70, density: 1.35, reward: 2200 },
  { name: 'IRON NERVES', desc: 'Drive 3,000 m in 80 s without a scratch.', type: 'dist', goal: 3000, time: 80, density: 1.2, reward: 3500, lives: 1 },
];

const SAVE_KEY = 'streetRushSave_v1';
const defaultSave = () => ({
  coins: 1500, car: 'm720', realCar: true, manual: true, owned: ['m720'], colors: {}, upgrades: {},
  neon: {}, careerUnlocked: 0, careerDone: [], nightDone: [], bestDist: 0, bestScore: 0,
  settings: { cam: 0, music: 45, sfx: 80, mute: false, quality: 'high', theme: 'dark', roamTime: 'day',
    auto: false },
});
let save = defaultSave();
try {
  const raw = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (raw && typeof raw === 'object') {
    save = { ...save, ...raw, settings: { ...save.settings, ...raw.settings } };
    if (!raw.realCar && save.car === 'vortex') save.car = 'm720';
    if (!raw.manual) save.settings.auto = false;                 // the player drives: gas is a button now
    save.manual = true;
    if (save.car === 'vortex') save.car = 'c4s';                 // VORTEX GT was the same body as the 911
    if (save.owned && save.owned.includes('vortex')) save.owned = [...new Set(save.owned.map(id => id === 'vortex' ? 'c4s' : id))];
  }
} catch (e) { /* private window or corrupt data: keep defaults */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage blocked */ } };

const neon = (car, id) => {
  const c = save.neon && save.neon[id];
  if (c && car) { const m = car.userData.glow.material; m.color.set(c).multiplyScalar(1.8); m.opacity = .85; }
};
const isNight = () => save.settings.roamTime === 'night';
const carById = id => CARS.find(c => c.id === id) || CARS[0];
const upgradesOf = id => (save.upgrades[id] = save.upgrades[id] || { engine: 0, turbo: 0, brakes: 0, tires: 0 });
const colorOf = id => save.colors[id] || carById(id).color;
function effectiveStats(id) {
  const s = carById(id).stats, u = upgradesOf(id);
  return {
    speed: s.speed + u.engine * 4, accel: s.accel + u.turbo * 4 + u.engine,
    handling: s.handling + u.tires * 4.5, braking: s.braking + u.brakes * 6,
    turbo: u.turbo,
  };
}

/* ---------- 2. AUDIO (synthesised with Web Audio) ---------- */
const Sound = {
  ctx: null, nextNote: 0, step: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);

    // engine: two detuned oscillators through a low-pass filter
    this.engGain = c.createGain(); this.engGain.gain.value = 0;
    this.engFilter = c.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 500;
    this.eng = ['sawtooth', 'square'].map((type, i) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = 50 * (i + 1);
      o.connect(this.engFilter); o.start(); return o;
    });
    this.engFilter.connect(this.engGain); this.engGain.connect(this.sfx);

    // shared noise buffer for nitro, drift, crash and drums
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    const loop = (type, freq) => {
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.sfx); src.start();
      return g;
    };
    this.nitroGain = loop('bandpass', 900);
    this.driftGain = loop('bandpass', 2600);
    this.volumes();
    this.nextNote = c.currentTime + .1;
    setInterval(() => this.schedule(), 60);
  },
  volumes() {
    if (!this.ctx) return;
    const s = save.settings;
    this.master.gain.value = s.mute ? 0 : 1;
    this.sfx.gain.value = s.sfx / 100;
    this.music.gain.value = s.music / 100 * .55;
  },
  engine(on, ratio, nitro, drift) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // fake gear changes make the pitch climb and drop
    const gear = Math.min(5, Math.floor(ratio * 5)), inGear = ratio * 5 - gear;
    const f = (48 + gear * 9 + inGear * 62 + (nitro ? 22 : 0)) * (this.pitch || 1);
    this.eng[0].frequency.setTargetAtTime(f, t, .05);
    this.eng[1].frequency.setTargetAtTime(f * .501, t, .05);
    this.engFilter.frequency.setTargetAtTime((300 + ratio * 1100) * Math.max(1, (this.pitch || 1) * .9), t, .1);
    this.engGain.gain.setTargetAtTime(on ? .10 + ratio * .07 : 0, t, .08);
    this.nitroGain.gain.setTargetAtTime(on && nitro ? .5 : 0, t, .08);
    this.driftGain.gain.setTargetAtTime(on && drift ? .16 : 0, t, .05);
  },
  // every car gets its own engine note; electric ones whine
  voice(id) {
    const electric = ['idr', 'er9', 'survolt'].includes(id);
    this.pitch = electric ? 3.4 : { p992: 1.7, m720: 1.55, f1: 1.5, c4s: 1.15, gtr35: .8, }[id] || 1;
    if (this.eng) { this.eng[0].type = electric ? 'sine' : 'sawtooth'; this.eng[1].type = electric ? 'triangle' : 'square'; }
  },
  horn() { this.tone(370, .45, 'square', .16); this.tone(466, .45, 'square', .14); },
  tone(freq, dur, type = 'square', vol = .2, when = 0, bus = this.sfx, slide = 0) {
    if (!this.ctx) return;
    const t = when || this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + .02);
  },
  burst(dur, freq, vol, when = 0, bus = this.sfx, type = 'lowpass') {
    if (!this.ctx) return;
    const t = when || this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + dur);
  },
  coin() { this.tone(988, .09, 'square', .14); this.tone(1319, .22, 'square', .14, this.ctx && this.ctx.currentTime + .07); },
  click() { this.tone(660, .07, 'triangle', .22, 0, this.sfx, 990); },
  crash() { this.burst(.7, 900, .9); this.tone(120, .5, 'sawtooth', .4, 0, this.sfx, 30); },
  whoosh() { this.burst(.3, 1800, .25, 0, this.sfx, 'bandpass'); },
  nitroStart() { this.tone(180, .5, 'sawtooth', .18, 0, this.sfx, 900); },
  beep(high) { this.tone(high ? 880 : 440, high ? .5 : .18, 'square', .2); },
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .35, 'square', .18, this.ctx && this.ctx.currentTime + i * .13)); },
  // background synthwave loop, scheduled slightly ahead of time
  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.nextNote < c.currentTime - .5) this.nextNote = c.currentTime;
    const roots = [55, 43.65, 65.41, 49];
    while (this.nextNote < c.currentTime + .2) {
      const s = this.step % 16, root = roots[Math.floor(this.step / 16) % 4], t = this.nextNote;
      if (s % 4 === 0) this.tone(130, .16, 'sine', .7, t, this.music, 40);
      if (s % 8 === 4) this.burst(.14, 2200, .35, t, this.music, 'highpass');
      if (s % 2 === 1) this.burst(.04, 7000, .18, t, this.music, 'highpass');
      this.tone(root * (s % 4 === 2 ? 2 : 1), .11, 'sawtooth', .22, t, this.music);
      if (s % 3 === 0) this.tone(root * [4, 6, 8, 4.756, 6][(s / 3) % 5 | 0], .18, 'triangle', .13, t, this.music);
      this.nextNote += 60 / 124 / 4; this.step++;
    }
  },
};

/* ---------- 3. TEXTURES (image files with canvas fallbacks) ---------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}
const fallbacks = {
  road: () => canvasTex(512, 512, g => {
    g.fillStyle = '#4a4d52'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) { const v = 60 + Math.random() * 40 | 0; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    g.fillStyle = '#e1aa1c'; [21, 491].forEach(x => g.fillRect(x - 3, 0, 6, 512));
    g.fillStyle = '#e0e0d6';
    [144, 256, 368].forEach(x => { for (let y = 0; y < 512; y += 128) g.fillRect(x - 2, y, 5, 64); });
  }),
  building: (base, lit) => canvasTex(128, 256, g => {
    g.fillStyle = lit ? '#000' : base; g.fillRect(0, 0, 128, 256);
    for (let y = 8; y < 256; y += 32) for (let x = 6; x < 128; x += 32) {
      g.fillStyle = lit ? (Math.random() < .35 ? '#ffd890' : '#000') : '#2c3d52'; g.fillRect(x, y, 22, 18);
    }
  }),
  signs: () => canvasTex(512, 512, g => {
    const names = ['NOVA', 'APEX', 'VOLT', 'KAIRO', 'ZENITH', 'TURBO', 'MARKET', 'HYPER', 'ORBIT', 'RUSH FM', 'BAY', 'DRIFT', 'PULSE', 'AERO', '24/7', 'RUSH'];
    const cols = ['#00E5FF', '#FF304F', '#FFC400', '#FF3DCB', '#087CFF', '#00FFA3'];
    names.forEach((n, i) => {
      const x = (i % 4) * 128, y = (i / 4 | 0) * 128;
      g.fillStyle = '#0a0a18'; g.fillRect(x, y, 128, 128);
      g.strokeStyle = g.fillStyle = cols[i % 6]; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, 116, 116);
      g.font = 'italic bold 26px sans-serif'; g.textAlign = 'center'; g.fillText(n, x + 64, y + 72, 108);
    });
  }),
  skyline: () => canvasTex(1024, 256, g => {
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#3a68ac'); gr.addColorStop(.7, '#bcd2e8'); gr.addColorStop(.85, '#f4e2c4'); gr.addColorStop(1, '#d6cec4');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
    for (let x = 0; x < 1024; x += 30) { const h = rand(20, 70); g.fillStyle = '#7b8798'; g.fillRect(x, 218 - h, 28, h + 12); }
  }),
  coin: () => canvasTex(128, 128, g => {
    g.fillStyle = '#ffc400'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.fillStyle = '#fff4aa'; g.font = 'bold 76px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 64, 68);
  }),
};
const TEX = {};
const TEXTURE_LIST = [
  ['road', 'assets/textures/road.jpg', () => fallbacks.road()],
  ['bldA', 'assets/textures/building_a.png', () => fallbacks.building('#4a6a8a')],
  ['bldB', 'assets/textures/building_b.png', () => fallbacks.building('#8f8c84')],
  ['bldC', 'assets/textures/building_c.png', () => fallbacks.building('#8a4634')],
  ['bldA_lit', 'assets/textures/building_a_lit.png', () => fallbacks.building('', true)],
  ['bldB_lit', 'assets/textures/building_b_lit.png', () => fallbacks.building('', true)],
  ['bldC_lit', 'assets/textures/building_c_lit.png', () => fallbacks.building('', true)],
  ['signs', 'assets/textures/signs.png', () => fallbacks.signs()],
  ['skyline', 'assets/textures/skyline.jpg', () => fallbacks.skyline()],
  ['coin', 'assets/ui/coin.png', () => fallbacks.coin()],
];
function loadTextures(onProgress) {
  let done = 0;
  // browsers refuse to upload file:// images to WebGL, so draw them instead
  const local = location.protocol === 'file:';
  return Promise.all(TEXTURE_LIST.map(([key, url, fallback]) => new Promise(resolve => {
    const finish = tex => {
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 8;
      TEX[key] = tex; onProgress(++done / TEXTURE_LIST.length); resolve();
    };
    if (local) finish(fallback());
    else new THREE.TextureLoader().load(url, finish, undefined, () => finish(fallback()));
  })));
}
function radialTexture(inner, outer) {
  return canvasTex(128, 128, g => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(.35, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
}
// replace any broken <img> with a drawn coin so no broken icon is ever shown
document.querySelectorAll('img').forEach(img => img.addEventListener('error', () => {
  img.src = fallbacks.coin().image.toDataURL();
}, { once: true }));

/* ---------- 4. CARS ---------- */
// Catmull-Rom interpolation through [position, value] stations
function curve(stations, z) {
  const n = stations.length;
  if (z <= stations[0][0]) return stations[0][1];
  if (z >= stations[n - 1][0]) return stations[n - 1][1];
  let i = 0; while (z > stations[i + 1][0]) i++;
  const p0 = stations[Math.max(0, i - 1)][1], p1 = stations[i][1], p2 = stations[i + 1][1], p3 = stations[Math.min(n - 1, i + 2)][1];
  const t = (z - stations[i][0]) / (stations[i + 1][0] - stations[i][0]);
  return .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}
// skin a surface across a series of cross sections (arrays of Vector3)
function loft(sections, groupOf, capEnds = true) {
  const m = sections[0].length, pos = [], groups = [[], []];
  sections.forEach(s => s.forEach(v => pos.push(v.x, v.y, v.z)));
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + 1, c = a + m, d = c + 1;
    groups[groupOf ? groupOf(i, j) : 0].push(a, c, b, b, c, d);
  }
  if (capEnds) [0, sections.length - 1].forEach((i, end) => {
    const base = pos.length / 3;
    sections[i].forEach(v => pos.push(v.x, v.y, v.z));
    for (let j = 1; j < m - 1; j++) groups[0].push(base, base + (end ? j + 1 : j), base + (end ? j : j + 1));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(groups[0].concat(groups[1]));
  g.addGroup(0, groups[0].length, 0);
  g.addGroup(groups[0].length, groups[1].length, 1);
  g.computeVertexNormals();
  // degenerate triangles give zero normals, which turn into NaN pixels in the bloom
  const nrm = g.attributes.normal;
  for (let i = 0; i < nrm.count; i++) if (Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i)) < .5) nrm.setXYZ(i, 0, 1, 0);
  return g;
}
const mirrorSection = half => half.concat(half.slice(0, -1).reverse().map(v => new THREE.Vector3(-v.x, v.y, v.z)));

const carMats = {};
function tireTexture() {
  // x = around the circumference, y = across the profile (sidewall, shoulder, tread, shoulder, sidewall)
  return canvasTex(1024, 256, g => {
    g.fillStyle = '#1c1d20'; g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 5000; i++) { const v = 22 + Math.random() * 22 | 0; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(Math.random() * 1024, Math.random() * 256, 2, 2); }
    // tread: four circumferential grooves + angled sipes
    g.fillStyle = '#050506';
    [.35, .45, .55, .65].forEach(v => g.fillRect(0, v * 256 - 3, 1024, 6));
    g.lineWidth = 4; g.strokeStyle = '#060607';
    for (let x = 0; x < 1024; x += 32) {
      g.beginPath(); g.moveTo(x, .28 * 256); g.lineTo(x + 16, .45 * 256); g.stroke();
      g.beginPath(); g.moveTo(x + 16, .55 * 256); g.lineTo(x, .72 * 256); g.stroke();
    }
    // sidewall lettering and ribs on both sides
    g.fillStyle = '#8b8d93'; g.font = 'bold 22px Arial'; g.textBaseline = 'middle';
    [.14, .86].forEach(v => {
      g.fillText('STREET RUSH  ·  HIGH PERFORMANCE  ·  245/35 R19 93Y  ·  TUBELESS', 30, v * 256);
      g.fillText('STREET RUSH  ·  MAX LOAD 690 KG  ·  TREADWEAR 280', 560, v * 256 + 26 * (v < .5 ? 1 : -1));
    });
    g.fillStyle = '#26272b';
    [.05, .95].forEach(v => g.fillRect(0, v * 256 - 2, 1024, 4));
  });
}
function discTexture() {
  return canvasTex(256, 256, g => {
    g.fillStyle = '#7d838d'; g.fillRect(0, 0, 256, 256);
    const gr = g.createRadialGradient(128, 128, 20, 128, 128, 128); gr.addColorStop(0, '#4a4f58'); gr.addColorStop(1, '#a4aab4');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#16181c';
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2 + ring * .11, r = 84 + ring * 24;
      g.beginPath(); g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 4.5, 0, 7); g.fill();
    }
    g.strokeStyle = '#2c3038'; g.lineWidth = 2;
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; g.beginPath(); g.moveTo(128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62); g.lineTo(128 + Math.cos(a) * 74, 128 + Math.sin(a) * 74); g.stroke(); }
  });
}
function plateTexture(text) {
  return canvasTex(256, 64, g => {
    g.fillStyle = '#e9e9e2'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#1b2a6a'; g.lineWidth = 4; g.strokeRect(3, 3, 250, 58);
    g.fillStyle = '#12141a'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 35);
  });
}
function sharedCarMats() {
  if (carMats.glass) return carMats;
  const std = o => new THREE.MeshStandardMaterial(o);
  carMats.glass = new THREE.MeshPhysicalMaterial({ color: 0x1b2a38, metalness: .1, roughness: .03, transparent: true, opacity: .62, envMapIntensity: 1.7, clearcoat: 1, side: THREE.DoubleSide });
  carMats.trim = std({ color: 0x0b0d12, metalness: .35, roughness: .5, side: THREE.DoubleSide });
  carMats.interior = std({ color: 0x17181c, metalness: .1, roughness: .85, side: THREE.DoubleSide });
  carMats.chrome = std({ color: 0xe8edf5, metalness: 1, roughness: .08 });
  const cf = canvasTex(64, 64, g => {
    g.fillStyle = '#101114'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const a = (x + y) % 2, gr = g.createLinearGradient(x * 8, y * 8, a ? x * 8 + 8 : x * 8, a ? y * 8 : y * 8 + 8);
      gr.addColorStop(0, '#2c2e34'); gr.addColorStop(.5, '#08090b'); gr.addColorStop(1, '#2a2c32');
      g.fillStyle = gr; g.fillRect(x * 8 + .5, y * 8 + .5, 7, 7);
    }
  });
  cf.wrapS = cf.wrapT = THREE.RepeatWrapping; cf.repeat.set(3, 3); cf.anisotropy = 8;
  carMats.carbon = new THREE.MeshPhysicalMaterial({ map: cf, bumpMap: cf, bumpScale: .4, metalness: .4, roughness: .35, clearcoat: 1, clearcoatRoughness: .05, side: THREE.DoubleSide });
  const tex = tireTexture(); tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping;
  carMats.tire = std({ map: tex, bumpMap: tex, bumpScale: 2.2, roughness: .92, metalness: 0, side: THREE.DoubleSide });
  carMats.rim = std({ color: 0xc9d4e6, metalness: 1, roughness: .18 });
  carMats.spoke = std({ color: 0x3b4049, metalness: .95, roughness: .26 });
  carMats.barrel = std({ color: 0x20242b, metalness: .9, roughness: .4, side: THREE.DoubleSide });
  carMats.disc = new THREE.MeshStandardMaterial({ map: discTexture(), metalness: .85, roughness: .38, side: THREE.DoubleSide });
  carMats.caliper = new THREE.MeshPhysicalMaterial({ color: 0xe0142e, roughness: .3, clearcoat: 1, metalness: .2 });
  carMats.head = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdff6ff).multiplyScalar(1.9) });
  carMats.lens = new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, metalness: .2, roughness: .02, clearcoat: 1, emissive: 0x9fd0ff, emissiveIntensity: .55 });
  carMats.under = new THREE.MeshBasicMaterial({ map: radialTexture('rgba(0,0,0,.95)', 'rgba(0,0,0,.75)'), transparent: true, depthWrite: false, opacity: .8 });
  carMats.glowTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,.35)');
  carMats.plateF = new THREE.MeshStandardMaterial({ map: plateTexture('RUSH 01'), roughness: .5 });
  carMats.plateR = new THREE.MeshStandardMaterial({ map: plateTexture('SR-2026'), roughness: .5 });
  // soft spin blur over the spokes, faded in with speed
  const blurTex = canvasTex(128, 128, g => {
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    gr.addColorStop(0, 'rgba(70,74,82,.55)'); gr.addColorStop(.7, 'rgba(48,50,56,.75)'); gr.addColorStop(1, 'rgba(30,31,34,.2)');
    g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
  });
  carMats.blur = new THREE.MeshBasicMaterial({ map: blurTex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
  return carMats;
}
function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sharedCarMats().glowTex, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1);
  return s;
}

const wheelGeo = {};
function makeWheel(radius, width, side) {
  const M = sharedCarMats(), wheel = new THREE.Group(), spin = new THREE.Group(), R = radius, w = width;
  const add = (geo, mat, x = 0, parent = spin) => { const m = new THREE.Mesh(geo, mat); m.position.x = x; parent.add(m); return m; };
  if (!wheelGeo.tire) {
    // rounded tyre cross-section revolved around the axle
    const prof = [[.62, -.42], [.72, -.5], [.86, -.53], [.965, -.47], [1, -.33], [1, .33], [.965, .47], [.86, .53], [.72, .5], [.62, .42]]
      .map(([r, y]) => new THREE.Vector2(r * R, y * w));
    wheelGeo.tire = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getSpacedPoints(48), 64).rotateZ(Math.PI / 2);
    const sh = new THREE.Shape(), a = R * .11, b = R * .17, r0 = R * .13, r1 = R * .63;
    sh.moveTo(-a / 2, r0); sh.lineTo(a / 2, r0); sh.lineTo(b / 2, r1); sh.lineTo(-b / 2, r1); sh.closePath();
    wheelGeo.spoke = new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 1 }).translate(0, 0, -.015);
    wheelGeo.barrel = new THREE.CylinderGeometry(R * .63, R * .63, w * .86, 32, 1, true).rotateZ(Math.PI / 2);
    wheelGeo.lip = new THREE.TorusGeometry(R * .645, R * .028, 10, 40).rotateY(Math.PI / 2);
    wheelGeo.disc = new THREE.RingGeometry(R * .2, R * .58, 40);
    wheelGeo.cap = new THREE.CylinderGeometry(R * .15, R * .17, .04, 20).rotateZ(Math.PI / 2);
    wheelGeo.nut = new THREE.CylinderGeometry(R * .022, R * .022, .03, 6).rotateZ(Math.PI / 2);
    wheelGeo.emblem = new THREE.CircleGeometry(R * .07, 16);
    wheelGeo.blur = new THREE.CircleGeometry(R * .64, 32);
  }
  add(wheelGeo.tire, M.tire);
  add(wheelGeo.barrel, M.barrel);
  add(wheelGeo.lip, M.rim, side * w * .42);
  const fx = side * w * .3;
  for (let i = 0; i < 10; i++) {
    const g = wheelGeo.spoke.clone().rotateY(side * Math.PI / 2).rotateX(i / 10 * Math.PI * 2);
    add(g, M.spoke, fx);
  }
  add(wheelGeo.disc.clone().rotateY(side * Math.PI / 2), M.disc, side * w * .2);
  add(wheelGeo.cap, M.rim, side * (w * .3 + .02));
  const em = add(wheelGeo.emblem.clone().rotateY(side * Math.PI / 2), M.caliper, side * (w * .3 + .042));
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, n = add(wheelGeo.nut, M.chrome, side * (w * .3 + .04));
    n.position.y = Math.cos(a) * R * .1; n.position.z = Math.sin(a) * R * .1;
  }
  add(wheelGeo.blur.clone().rotateY(side * Math.PI / 2), M.blur, side * (w * .3 + .05));
  add(new THREE.BoxGeometry(.05, R * .24, R * .44), M.caliper, side * (w * .12), wheel).position.y = R * .38;
  wheel.add(spin);
  wheel.userData.spin = spin;
  return wheel;
}

/* ---------- imported 3D models (assets/cars/*.js, made from the GLB files) ---------- */
const modelCache = {};
const loadScript = src => new Promise(resolve => {
  const el = document.createElement('script'); el.src = src; el.onload = el.onerror = resolve; document.head.appendChild(el);
});
async function loadCarModel(id) {
  await loadScript(`assets/cars/${id}.js`);
  const data = (window.CAR_MODELS || {})[id];
  if (!data) return;
  const bytes = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0)).buffer;
  const textures = await Promise.all(data.images.map(url => new Promise(resolve => {
    new THREE.TextureLoader().load(url, t => {
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; resolve(t);
    }, undefined, () => resolve(null));
  })));
  const meshes = data.meshes.map(m => {
    const geo = new THREE.BufferGeometry();
    const pos = Float32Array.from(new Int16Array(bytes(m.p)), v => v / 4000);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(m.n)), 3, true));
    if (m.u) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bytes(m.u)), 2));
    geo.setIndex(new THREE.BufferAttribute(m.big ? new Uint32Array(bytes(m.i)) : new Uint16Array(bytes(m.i)), 1));
    geo.computeBoundingBox();
    return { geo, mat: m.m, wheel: m.w };
  });
  modelCache[id] = { ...data, textures, meshes };
  delete window.CAR_MODELS[id];
}

function buildModelCar(shape, color) {
  const M = sharedCarMats(), data = modelCache[shape.model], car = new THREE.Group(), body = new THREE.Group();
  car.add(body);
  const paints = [];
  const mats = data.mats.map(d => {
    const o = {
      color: new THREE.Color(...d.color).multiplyScalar(d.paint ? .95 : .7), metalness: d.paint ? (d.map !== undefined ? .25 : .6) : Math.min(d.metal, d.map !== undefined ? .35 : .85),
      roughness: d.paint ? .27 : Math.max(d.rough, d.glass ? .05 : .26), side: THREE.DoubleSide,
      transparent: d.blend, opacity: d.opacity, depthWrite: !d.glass, alphaTest: d.cut, envMapIntensity: d.glass ? 1.8 : d.paint ? 1.1 : d.metal > .5 ? 1.1 : .6,
      emissive: new THREE.Color(...d.emissive),
    };
    if (d.map !== undefined) o.map = data.textures[d.map];
    if (d.emap !== undefined) o.emissiveMap = data.textures[d.emap];
    const mat = d.paint || d.glass
      ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 1, clearcoatRoughness: .09 })
      : new THREE.MeshStandardMaterial(o);
    if (d.paint) { paints.push({ mat, stock: mat.color.clone() }); if (color) mat.color.set(color); }
    return mat;
  });

  // one pivot per wheel (front-left, front-right, rear-left, rear-right) so they can spin and steer
  const wheels = [];
  for (let k = 0; k < 4; k++) {
    const parts = data.meshes.filter(m => m.wheel === k);
    const group = new THREE.Group(), spin = new THREE.Group(), box = new THREE.Box3();
    parts.forEach(m => box.union(m.geo.boundingBox));
    const centre = parts.length ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3();
    group.position.copy(centre); group.add(spin);
    parts.forEach(m => { const mesh = new THREE.Mesh(m.geo.clone(), mats[m.mat]); mesh.position.copy(centre).negate(); spin.add(mesh); });
    group.userData.spin = spin; car.add(group); wheels.push(group);
  }
  data.meshes.filter(m => m.wheel < 0).forEach(m => body.add(new THREE.Mesh(m.geo.clone(), mats[m.mat])));
  car.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });

  const len = data.length, wid = data.width;
  const exhausts = [-.45, .45].map(x => new THREE.Vector3(x, .38, len / 2 - .05));
  const tailMat = new THREE.MeshBasicMaterial();
  const tailGlows = [-1, 1].map(side => {
    const g = glowSprite(0xff1030, .8, .4); g.position.set(side * wid * .3, data.height * .48, len / 2 + .05); body.add(g); return g;
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(wid * 1.5, len * 1.15).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: M.glowTex, color: new THREE.Color(color || '#8fb8ff'), transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.y = .035; car.add(glow);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(wid * 1.35, len * 1.12).rotateX(-Math.PI / 2), M.under);
  shadow.position.y = .025; car.add(shadow);
  const paint = { color: { set: c => paints.forEach(p => c ? p.mat.color.set(c) : p.mat.color.copy(p.stock)) } };
  car.userData = { paint, paintable: paints.length > 0, tailMat, tailGlows, wheels, exhausts, body, shape, glow, stripeMat: { color: new THREE.Color() } };
  return car;
}

/** Builds an original sports car. Front points towards -Z. */
function buildCar(shape, color) {
  if (shape.model && modelCache[shape.model]) return buildModelCar(shape, color);
  if (shape.model) return buildCar({ len: 4.5, wid: 2.02, nose: .56, deck: .94, roof: 1.30, wing: 1 }, color || CARS[0].color);   // model file missing
  const M = sharedCarMats(), car = new THREE.Group(), body = new THREE.Group();
  car.add(body);
  const { len, wid, nose, deck, roof, wing } = shape;
  const hl = len / 2, hw = wid / 2, wr = .38, axleF = -hl * .62, axleR = hl * .62;
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: .78, roughness: .18, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.15, side: THREE.DoubleSide });

  // side profile stations, z from nose (-1) to tail (+1)
  const S = a => a.map(([z, v]) => [z * hl, v]);
  const widthC = S([[-1, hw * .72], [-.9, hw * .9], [-.62, hw], [-.2, hw * .9], [.2, hw * .91], [.62, hw * 1.03], [.9, hw * .98], [1, hw * .9]]);
  const shoulderC = S([[-1, nose * .78], [-.88, nose], [-.62, .84], [-.3, .74], [.15, .74], [.62, deck], [.9, deck * .98], [1, deck * .9]]);
  const centerC = S([[-1, nose * .74], [-.88, nose * .94], [-.62, .70], [-.3, .80], [0, .82], [.35, .84], [.65, deck * .95], [.9, deck * .94], [1, deck * .86]]);
  const floorC = S([[-1, .27], [-.85, .2], [.7, .2], [1, .38]]);

  const sections = [];
  const N = 90;
  for (let i = 0; i <= N; i++) {
    const z = -hl + len * i / N;
    const w = curve(widthC, z), sh = curve(shoulderC, z), top = curve(centerC, z), fl = curve(floorC, z);
    // lift the lower edge to form the wheel arches
    let arch = fl;
    [axleF, axleR].forEach(a => { const d = Math.abs(z - a), R = wr + .09; if (d < R) arch = Math.max(arch, wr + Math.sqrt(R * R - d * d)); });
    const low = Math.min(arch, sh - .04);
    const mid = Math.max(low + .015, lerp(fl, sh, .55));
    const V = (x, y) => new THREE.Vector3(x, y, z);
    sections.push(mirrorSection([
      V(0, fl), V(w * .62, fl), V(w * .95, low), V(w, mid), V(w * .985, Math.max(mid + .01, sh - .09)),
      V(w * .9, sh), V(w * .72, sh + .012), V(w * .4, lerp(sh, top, .8)), V(0, top),
    ]));
  }
  body.add(new THREE.Mesh(loft(sections), [paint, M.trim]));

  // twin racing stripes over bonnet and boot, contrasting with the paint
  const lum = new THREE.Color(color).getHSL({}).l;
  const stripeMat = new THREE.MeshPhysicalMaterial({ color: lum > .55 ? 0x15171c : 0xf2f2f0, roughness: .25, clearcoat: 1, metalness: .15, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const yAt = (z, x) => { const sh = curve(shoulderC, z), top = curve(centerC, z), xr = curve(widthC, z) * .4; return top + (lerp(sh, top, .8) - top) * Math.min(1, Math.abs(x) / xr) + .004; };
  [[-.97, -.42], [.72, .97]].forEach(([a, b]) => [[.06, .2], [-.2, -.06]].forEach(([x0, x1]) => {
    const secs = [];
    for (let i = 0; i <= 24; i++) { const z = hl * lerp(a, b, i / 24); secs.push([new THREE.Vector3(x0, yAt(z, x0), z), new THREE.Vector3(x1, yAt(z, x1), z)]); }
    body.add(new THREE.Mesh(loft(secs, null, false), [stripeMat, stripeMat]));
  }));

  // glasshouse: windscreen, side glass and painted roof
  const cabC = [[-.36, .80], [-.12, roof - .07], [.04, roof], [.22, roof - .02], [.46, 1.02], [.7, deck * .94]].map(([z, y]) => [z * hl, y]);
  const cab = [];
  for (let i = 0; i <= 40; i++) {
    const z = lerp(cabC[0][0], cabC[5][0], i / 40);
    const y = curve(cabC, z), base = curve(centerC, z) - .06, bw = hw * curve(S([[-.36, .66], [0, .76], [.4, .66], [.7, .4]]), z);
    const h = Math.max(.02, y - base);
    const V = (x, yy) => new THREE.Vector3(x, yy, z);
    cab.push(mirrorSection([V(bw, base), V(bw * .92, base + h * .45), V(bw * .74, base + h * .86), V(bw * .52, base + h * .98), V(0, base + h)]));
  }
  body.add(new THREE.Mesh(loft(cab, (i, j) => (i > 10 && i < 27 && j >= 2 && j <= 5) ? 0 : 1, false), [paint, M.glass]));

  const box = (w, h, d, mat, x, y, z, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); body.add(m); return m;
  };
  // splitter, side skirts, diffuser, intakes
  { const sp = new THREE.Shape(), W = wid * .47;
    sp.moveTo(-W, 0); sp.lineTo(W, 0); sp.lineTo(W * .92, .38); sp.quadraticCurveTo(0, .56, -W * .92, .38); sp.closePath();
    const sg = new THREE.ExtrudeGeometry(sp, { depth: .035, bevelEnabled: true, bevelSize: .012, bevelThickness: .01, bevelSegments: 1 }).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(sg, M.carbon); m.position.set(0, .18, -hl + .42); body.add(m); }
  [-1, 1].forEach(s => {
    box(.1, .09, len * .38, M.carbon, s * (hw * .92), .23, 0);
    box(.03, .22, .56, M.interior, s * (hw * .925), .56, hl * .24, s * -.06);
    for (let k = 0; k < 5; k++) box(.045, .012, .5, M.carbon, s * (hw * .935), .48 + k * .042, hl * .24, s * -.06);
    box(wid * .2, .13, .08, M.trim, s * hw * .45, .4, -hl - .005);
    // mirrors
    { const mm = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), paint); mm.scale.set(.12, .055, .075); mm.position.set(s * (hw * .92), .97, -hl * .27); mm.rotation.y = s * .15; body.add(mm); }
    box(.16, .03, .05, M.trim, s * (hw * .74), .91, -hl * .27);
  });
  box(wid * .52, .13, .06, M.trim, 0, .38, -hl - .01);
  box(wid * .8, .2, .22, M.carbon, 0, .36, hl - .04);
  for (let i = -2; i <= 2; i++) box(.03, .16, .3, M.trim, i * .22, .27, hl - .02);
  // engine louvres
  for (let i = 0; i < 4; i++) box(wid * .38, .015, .07, M.trim, 0, curve(cabC, hl * (.38 + i * .08)) + .012, hl * (.38 + i * .08), 0, .28);

  // headlights
  const heads = [];
  [-1, 1].forEach(s => {
    box(.4, .055, .1, M.head, s * hw * .55, nose * .93, -hl * .955, s * -.38);
    box(.14, .035, .22, M.head, s * hw * .71, nose * 1.01, -hl * .89, s * -.3);
    const g = glowSprite(0x9fe4ff, .6, .28); g.position.set(s * hw * .57, nose * .93, -hl - .05); body.add(g); heads.push(g);
  });
  // tail light bar, brighter while braking
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1030 });
  const tailY = deck * .76;
  box(wid * .8, .075, .06, tailMat, 0, tailY, hl + .012);
  [-1, 1].forEach(s => box(.3, .07, .05, tailMat, s * hw * .62, tailY - .11, hl + .012));
  const tailGlows = [-1, 1].map(s => { const g = glowSprite(0xff2040, .8, .45); g.position.set(s * hw * .62, tailY, hl + .1); body.add(g); return g; });
  // exhausts
  const exhausts = [-1, 1].map(s => {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .16, 14, 1, true).rotateX(Math.PI / 2), M.rim);
    e.position.set(s * .5, .4, hl + .08); body.add(e);
    return new THREE.Vector3(s * .5, .4, hl + .17);
  });
  // rear wing variants
  if (wing) {
    const wy = deck + (wing === 1 ? .12 : wing === 2 ? .3 : .36), wz = hl - .22;
    { const af = new THREE.Shape(); af.moveTo(-.2, 0); af.quadraticCurveTo(-.2, .04, -.1, .05); af.lineTo(.2, .014); af.lineTo(.2, -.006); af.quadraticCurveTo(0, -.035, -.2, 0);
      const span = wid * (wing === 3 ? 1.0 : .86), ag = new THREE.ExtrudeGeometry(af, { depth: span, bevelEnabled: false }).translate(0, 0, -span / 2).rotateY(Math.PI / 2);
      const wm = new THREE.Mesh(ag, wing === 1 ? paint : M.carbon); wm.position.set(0, wy, wz); wm.rotation.x = -.08; body.add(wm); }
    [-1, 1].forEach(s => box(.03, .2, .4, M.carbon, s * wid * (wing === 3 ? .5 : .43), wy + .02, wz));
    [-1, 1].forEach(s => {
      box(.05, wy - deck + .08, .12, M.trim, s * hw * .46, (wy + deck - .08) / 2, wz);
      if (wing === 3) box(.04, .2, .4, paint, s * hw, wy - .02, wz);
    });
  }

  // door shut-lines, handles, window trim, grille bars, headlight projectors, plates, interior
  const line = (x, y, z, h) => box(.012, h, .02, M.trim, x, y, z);
  [-1, 1].forEach(s => {
    const xs = z => s * (curve(widthC, z) + .004);
    [-.3, .1, .44].forEach(k => line(xs(hl * k), .6, hl * k, .36));
    box(.012, .012, hl * .74, M.trim, s * (curve(widthC, 0) + .004), .43, hl * .07);
    box(.02, .025, .14, M.chrome, xs(hl * .02), .72, hl * .02);
    box(.012, .03, hl * .78, M.chrome, s * (hw * .745), roof * .73, hl * .02);
    // projector lens + LED daytime strip
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .05, 20).rotateX(Math.PI / 2), M.lens);
    lens.position.set(s * hw * .6, nose * .93, -hl * .975); body.add(lens);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.082, .012, 8, 20), M.chrome);
    ring.position.copy(lens.position); ring.position.z -= .02; body.add(ring);
    box(.3, .014, .02, M.head, s * hw * .52, nose * .93 + .06, -hl - .005, s * -.2);
  });
  for (let i = 0; i < 5; i++) box(wid * .5, .012, .02, M.chrome, 0, .33 + i * .025, -hl - .02);
  box(.52, .12, .02, M.plateF, 0, .31, -hl - .03);
  box(.52, .12, .02, M.plateR, 0, deck * .5, hl + .03);
  box(wid * .62, .03, len * .22, M.interior, 0, .98, -hl * .3);          // dashboard
  [-1, 1].forEach(s => {
    box(.46, .12, .5, M.interior, s * .4, .78, hl * .12);                // seat cushion
    box(.46, .5, .12, M.interior, s * .4, 1.02, hl * .24);               // seat back
  });
  const sw = new THREE.Mesh(new THREE.TorusGeometry(.17, .02, 8, 20), M.interior); sw.position.set(-.4, .98, -hl * .18); sw.rotation.x = 1.1; body.add(sw);
  body.traverse(o => { if (o.isMesh) { o.castShadow = true; } });

  [axleF, axleR].forEach(az => [-1, 1].forEach(s => {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(wr + .08, .02, 6, 30, Math.PI).rotateY(Math.PI / 2), M.carbon);
    arc.position.set(s * (curve(widthC, az) + .003), wr, az); body.add(arc);
  }));
  // bonnet vents and segmented LED tail lamps
  [-1, 1].forEach(s => [0, 1, 2, 3].forEach(i => { const z = -hl * (.62 - i * .06); box(.3, .014, .03, M.carbon, s * .42, yAt(z, .42) + .005, z, 0, .12); }));
  for (let i = -4; i <= 4; i++) box(.012, .09, .07, M.trim, i * wid * .085, tailY, hl + .022);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(wid * 1.5, len * 1.15).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: M.glowTex, color: new THREE.Color(color).multiplyScalar(1.2), transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.y = .035; car.add(glow);

  // wheels
  const wheels = [];
  [[-1, axleF], [1, axleF], [-1, axleR], [1, axleR]].forEach(([s, z]) => {
    const w = makeWheel(wr, .34, s); w.position.set(s * (hw - .19), wr, z); car.add(w); wheels.push(w);
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(wid * 1.45, len * 1.2).rotateX(-Math.PI / 2), M.under);
  shadow.position.y = .025; car.add(shadow);

  car.traverse(o => { if (o.isMesh && o.material !== M.under && !o.material.map?.isCanvasTexture) o.castShadow = true; });
  car.userData = { paint, tailMat, tailGlows, wheels, exhausts, body, shape, glow, stripeMat };
  return car;
}
function setBraking(car, on) {
  car.userData.tailMat.color.setHex(0xff1030).multiplyScalar(on ? 5 : 1.4);
  car.userData.tailGlows.forEach(g => { g.material.opacity = on ? 1 : .18; g.scale.setScalar(on ? 1.5 : .65); });
}
function disposeObject(obj) {
  const shared = new Set(Object.values(sharedCarMats()));
  obj.traverse(o => {
    if (o.isMesh) o.geometry.dispose();
    [].concat(o.material || []).forEach(m => { if (!shared.has(m)) m.dispose(); });
  });
}

// concatenate geometries (position, normal, uv, color) to keep draw calls low
function mergeGeometries(list) {
  const out = new THREE.BufferGeometry(), flat = list.map(g => g.index ? g.toNonIndexed() : g);
  ['position', 'normal', 'uv', 'color'].forEach(name => {
    if (!flat.every(g => g.attributes[name])) return;
    const size = flat[0].attributes[name].itemSize;
    const arr = new Float32Array(flat.reduce((n, g) => n + g.attributes[name].count * size, 0));
    let off = 0;
    flat.forEach(g => { arr.set(g.attributes[name].array, off); off += g.attributes[name].array.length; });
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  });
  list.forEach(g => g.dispose());
  flat.forEach(g => g.dispose());
  return out;
}

/* ---------- oak trees (assets/nature/trees.js) ---------- */
let treeKit = null;
const unpack = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0)).buffer;
async function loadTrees() {
  await loadScript('assets/nature/trees.js');
  const data = window.TREE_DATA;
  if (!data) return;
  const textures = await Promise.all(data.images.map(url => new Promise(resolve => {
    new THREE.TextureLoader().load(url, t => {
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; resolve(t);
    }, undefined, () => resolve(null));
  })));
  const materials = new Map();
  const material = (tex, leaf) => {
    if (materials.has(tex)) return materials.get(tex);
    const m = new THREE.MeshStandardMaterial({ map: textures[tex], roughness: .85, metalness: 0, envMapIntensity: leaf ? .7 : .5 });
    if (leaf) {
      Object.assign(m, { alphaTest: .25, side: THREE.DoubleSide, emissive: new THREE.Color(0x182c0e), emissiveMap: textures[tex], color: new THREE.Color(0x86b878) });
      // keep the rounded crown normals on both faces of every leaf card
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( vNormal );'); };
    }
    if (leaf) GFX.wind(m, .022, .25);
    materials.set(tex, m);
    return m;
  };
  treeKit = data.variants.map(v => ['bark', 'leaf'].map((part, k) => {
    const d = v[part], geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(unpack(d.p)), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(unpack(d.n)), 3, true));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(unpack(d.u)), 2));
    geo.setIndex(new THREE.BufferAttribute(d.big ? new Uint32Array(unpack(d.i)) : new Uint16Array(unpack(d.i)), 1));
    return { geo, mat: material(v.tex[k], k === 1) };
  }));
  delete window.TREE_DATA;
}
/** one InstancedMesh per tree variant and part, so a whole street of oaks costs few draw calls */
const tinted = new Map();
function tintLeaf(mat, hex) {
  if (!tinted.has(hex)) {
    const m = mat.clone();
    m.color.set(hex); m.emissive.set(hex).multiplyScalar(.06); m.emissiveMap = null;
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = diffuse * (0.35 + 1.6 * dot(sampledDiffuseColor.rgb, vec3(0.3, 0.6, 0.1)));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( vNormal );'); };
    m.customProgramCacheKey = () => 'tinted-leaf';
    GFX.wind(m, .022, .25);
    tinted.set(hex, m);
  }
  return tinted.get(hex);
}
function plantTrees(group, list, sphere, tint) {
  if (!treeKit) return;
  const dummy = new THREE.Object3D();
  treeKit.forEach((parts, v) => parts.forEach(({ geo, mat }, k) => {
    const items = list.filter(t => t.v === v && !(t.shrub && k === 0));
    if (!items.length) return;
    const g = new THREE.BufferGeometry();
    Object.entries(geo.attributes).forEach(([name, attr]) => g.setAttribute(name, attr));
    g.setIndex(geo.index);
    g.boundingSphere = sphere || new THREE.Sphere(new THREE.Vector3(0, 6, -CHUNK / 2), CHUNK * .65);   // covers every instance
    const mesh = new THREE.InstancedMesh(g, tint && k ? tintLeaf(mat, tint) : mat, items.length);
    items.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.y = t.turn; dummy.scale.setScalar(t.h); dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = !items[0].shrub; mesh.receiveShadow = k === 0;
    group.add(mesh);
  }));
}

// light-weight traffic vehicles: merged geometry, one mesh per material
const trafficCache = {};
function buildTrafficGeometry(type) {
  if (trafficCache[type]) return trafficCache[type];
  const parts = { paint: [], dark: [], head: [], tail: [], glass: [] };
  const box = (key, w, h, d, x, y, z) => parts[key].push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  // extruded side silhouette gives rounded car shapes
  const profile = (key, pts, width) => {
    const s = new THREE.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y));
    const g = new THREE.ExtrudeGeometry(s, { depth: width - .24, bevelEnabled: true, bevelSize: .1, bevelThickness: .12, bevelSegments: 2, steps: 1 });
    g.translate(0, 0, -(width - .24) / 2).rotateY(-Math.PI / 2);
    parts[key].push(g);
  };
  let L = 4.4, W = 1.95;
  if (type === 'truck') {
    L = 8; W = 2.4;
    profile('paint', [[-4, .6], [-2.2, .6], [-2.2, 2.7], [-3.3, 2.7], [-4, 1.7]], W);
    box('dark', 2.5, 2.7, 5.9, 0, 2.15, 1.05);
    box('glass', 2.1, .6, .1, 0, 2.15, -3.72);
    [-1.26, 1.26].forEach(x => box('head', .02, .06, 5.9, x, .9, 1.05));
  } else if (type === 'van') {
    L = 5; W = 2.05;
    profile('paint', [[-2.5, .4], [2.5, .4], [2.5, 2.2], [-1.4, 2.2], [-2.1, 1.5], [-2.5, 1.2]], W);
    box('glass', 1.7, .55, .08, 0, 1.75, -1.9);
    box('glass', 1.6, .5, .06, 0, 1.75, 2.62);
  } else {
    const tall = type === 'suv' ? .3 : 0;
    profile('paint', [[-2.2, .38], [2.2, .38], [2.2, .95 + tall], [1.4, 1.0 + tall], [-1.1, .92 + tall], [-2.2, .68]], W);
    profile('glass', [[-1.05, .95 + tall], [-.35, 1.46 + tall], [.85, 1.46 + tall], [type === 'suv' ? 2.05 : 1.6, .98 + tall]], 1.72);
    box('paint', 1.6, .06, 1.1, 0, 1.52 + tall, .22);
  }
  const front = -L / 2 - .12, back = L / 2 + .12;
  [-1, 1].forEach(s => {
    box('head', .42, .12, .06, s * W * .3, .72, front);
    box('tail', .46, .13, .06, s * W * .3, .82, back);
    [-L * .32, L * .32].forEach(z => {
      parts.dark.push(new THREE.CylinderGeometry(.4, .4, .3, 16).rotateZ(Math.PI / 2).translate(s * (W / 2 - .12), .4, z));
      parts.head.push(new THREE.TorusGeometry(.2, .018, 4, 16).rotateY(Math.PI / 2).translate(s * (W / 2 + .04), .4, z));
    });
  });
  box('dark', W * .9, .18, .2, 0, .48, back - .1);
  const geo = {};
  Object.entries(parts).forEach(([k, v]) => { if (v.length) geo[k] = mergeGeometries(v); });
  return (trafficCache[type] = { geo, length: L + .3, width: W });
}
const trafficMats = {};
let roadMats = null;
function buildRoadCar(type) {
  const data = modelCache.traffic;
  if (!roadMats) {
    roadMats = data.mats.map(d => {
      const o = { color: new THREE.Color(...d.color).multiplyScalar(.7), metalness: Math.min(d.metal, .7), roughness: Math.max(d.rough, .25),
        side: THREE.DoubleSide, transparent: d.blend, opacity: d.opacity, depthWrite: !d.glass, envMapIntensity: .8 };
      if (d.map !== undefined) o.map = data.textures[d.map];
      return new THREE.MeshStandardMaterial(o);
    });
  }
  // everyday paint colours: white, silver, grey, black, navy, deep red
  const color = pick([0xd8dbe0, 0x9aa1ab, 0x50565f, 0x17191e, 0x1d3f73, 0x8e1d24]);
  let paint = null;
  const g = new THREE.Group();
  data.meshes.forEach(m => {
    let mat = roadMats[m.mat];
    if (data.mats[m.mat].paint) { if (!paint) { paint = mat.clone(); paint.color.set(color); paint.metalness = .6; paint.roughness = .3; } mat = paint; }
    const mesh = new THREE.Mesh(m.geo, mat); mesh.castShadow = !mat.transparent; g.add(mesh);
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(data.width * 1.35, data.length * 1.12).rotateX(-Math.PI / 2), sharedCarMats().under);
  shadow.position.y = .025; g.add(shadow);
  [-1, 1].forEach(s => { const t = glowSprite(0xff2040, .7, .5); t.position.set(s * data.width * .3, .74, data.length / 2 + .03); g.add(t); });
  g.userData = { type, length: data.length, width: data.width };
  return g;
}
function buildTrafficCar(type) {
  if ((type === 'sedan' || type === 'suv') && modelCache.traffic) return buildRoadCar(type);
  if (!trafficMats.dark) {
    trafficMats.dark = new THREE.MeshStandardMaterial({ color: 0x131722, metalness: .5, roughness: .5 });
    trafficMats.head = new THREE.MeshBasicMaterial({ color: 0xbcd8ff });
    trafficMats.tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff1430).multiplyScalar(3) });
    trafficMats.glass = sharedCarMats().glass;
    trafficMats.paint = [0xc92a3f, 0x1668d8, 0xd9a400, 0xc8d2e2, 0x23a383, 0x6a36b8, 0x30394d]
      .map(c => new THREE.MeshPhysicalMaterial({ color: c, metalness: .65, roughness: .28, clearcoat: 1, clearcoatRoughness: .05 }));
  }
  const data = buildTrafficGeometry(type), g = new THREE.Group();
  Object.entries(data.geo).forEach(([k, geo]) => { const m = new THREE.Mesh(geo, k === 'paint' ? pick(trafficMats.paint) : trafficMats[k]); m.castShadow = true; g.add(m); });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(data.width * 1.4, data.length * 1.15).rotateX(-Math.PI / 2), sharedCarMats().under);
  shadow.position.y = .025; g.add(shadow);
  [-1, 1].forEach(s => { const t = glowSprite(0xff2040, .9, .55); t.position.set(s * data.width * .3, .82, data.length / 2 + .05); g.add(t); });
  g.userData = { type, length: data.length, width: data.width };
  return g;
}

/* ---------- 5. WORLD (city, road, bridges, tunnels) ---------- */
const CHUNK = 80, CHUNKS = 7, GAP0 = 54, GAP1 = 68;
const World = {
  build(renderer) {
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xdcd3c3, 70, 470);
    this.renderer = renderer;
    scene.environment = GFX.environment(renderer, 'day');

    this.hemi = new THREE.HemisphereLight(0xbcd4ff, 0x6b5d4a, .9);
    // low golden sun that casts real shadows of the cars
    this.key = new THREE.DirectionalLight(0xffe8c8, 2.4); this.key.position.set(-14, 17, 12);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048, window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
    Object.assign(this.key.shadow.camera, { left: -16, right: 16, top: 30, bottom: -50, near: 1, far: 70 });
    this.key.shadow.bias = -.0004; this.key.shadow.normalBias = .03; this.key.shadow.radius = GFX.COARSE ? 2 : 3.5;
    this.key.target.position.set(0, 0, -8); scene.add(this.key.target);
    this.rimA = new THREE.PointLight(0xfff0dc, 0, 11, 2); this.rimA.position.set(-5, 2.5, 1);
    this.rimB = new THREE.PointLight(0xffd7a8, 0, 11, 2); this.rimB.position.set(5, 2.5, -2);
    scene.add(this.hemi, this.key, this.rimA, this.rimB);
    // extra front light for the menu hero shot
    this.hero = new THREE.PointLight(0xe8f0ff, 0, 18, 1); this.hero.position.set(-2, 4, -10); scene.add(this.hero);

    // sky: gradient colour + skyline cylinder
    scene.background = new THREE.Color(0xdcd3c3);
    const sky = TEX.skyline; sky.wrapS = THREE.RepeatWrapping; sky.repeat.set(3, 1); sky.needsUpdate = true;
    this.sky = new THREE.Mesh(new THREE.CylinderGeometry(600, 600, 260, 48, 1, true),
      new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.position.y = 95; this.sky.renderOrder = -2; scene.add(this.sky);
    this.cap = new THREE.Mesh(new THREE.CircleGeometry(610, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a68ac, fog: false, side: THREE.DoubleSide, depthWrite: false }));
    this.cap.renderOrder = -2; this.cap.position.y = 224; scene.add(this.cap);

    // scrolling wet road
    const road = TEX.road; road.wrapS = road.wrapT = THREE.RepeatWrapping; road.repeat.set(1, 600 / 16); road.needsUpdate = true;
    this.road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 600).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: road, bumpMap: road, bumpScale: .25, metalness: .05, roughness: .88, envMapIntensity: .5 }));
    this.road.position.z = -270; this.road.receiveShadow = true; scene.add(this.road);
    // asphalt grain plus smooth puddle patches that catch the reflection
    const puddle = (u, v) => Math.max(0, Math.sin(u * 6.283 * 2 + Math.sin(v * 6.283) * 2) * Math.sin(v * 6.283 * 3 + u * 4) - .25);
    Object.assign(this.road.material, GFX.maps(road, 2.2, (l, r, g, b, u, v) => .95 + l * .1 - puddle(u, v) * .9), { bumpMap: null });
    this.road.material.normalScale.set(.55, .55);
    GFX.patchRoad(this.road.material);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 700).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x6e6f69, roughness: .95 }));
    this.ground = ground; ground.receiveShadow = true;
    ground.position.set(0, -.08, -270); scene.add(ground);

    this.makeMaterials();
    // glass tower: glossy panes, rough frames; brick and concrete: deep relief
    this.mat.bld.forEach((m, i) => {
      Object.assign(m, GFX.maps(m.map, i ? 3 : 2, i ? (l => .72 + (1 - l) * .1 - (l < .22 ? .4 : 0)) : (l => .25 + l * .9)));
      m.roughness = i ? 1 : .55;
    });
    Object.assign(this.mat.wall, GFX.maps(road, 1.6, l => .9 + l * .1));
    this.chunks = [];
    for (let i = 0; i < CHUNKS; i++) {
      const g = this.makeChunk(i); g.userData.start = (i - 1) * CHUNK; scene.add(g); this.chunks.push(g);
    }
    this.bridge = this.makeBridge(); this.tunnel = this.makeTunnel();
    scene.add(this.bridge, this.tunnel);
    const casters = new Set([this.mat.pole, this.mat.leaf, this.mat.bark, this.mat.rail, this.mat.hydrant, this.mat.bin]);
    this.chunks.forEach(c => c.children.forEach(m => { if (casters.has(m.material)) m.castShadow = true; if (m.isMesh) m.receiveShadow = m.material.isMeshStandardMaterial === true; }));
    // glowing neon and lamp meshes only appear at night
    const nightMats = new Set([...this.mat.neon, this.mat.halo, this.mat.reflect, this.mat.shaft]);
    const decorMats = new Set([this.mat.leaf, this.mat.bark, this.mat.line, this.mat.asphalt, this.mat.hydrant, this.mat.bin, this.mat.tlR, this.mat.tlA, this.mat.tlG]);
    this.chunks.forEach(c => { c.userData.decor = c.children.filter(m => decorMats.has(m.material) || m.isInstancedMesh); });
    this.nightMeshes = [];
    scene.traverse(o => { if (o.isMesh && nightMats.has(o.material)) this.nightMeshes.push(o); });
    this.makeRain();
    this.reset();
    this.update(0, 0);
  },

  makeMaterials() {
    const basic = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
    const bld = (map, lit, rough, metal, env) => {
      map.wrapS = map.wrapT = THREE.RepeatWrapping; lit.wrapS = lit.wrapT = THREE.RepeatWrapping;
      return new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: lit, emissiveIntensity: .0, roughness: rough, metalness: metal, envMapIntensity: env });
    };
    const additive = (map, opacity, fog = true) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, fog });
    const shopTex = canvasTex(256, 64, g => {
      g.fillStyle = '#3a3a3c'; g.fillRect(0, 0, 256, 64);
      const awn = ['#8f2a2a', '#26496e', '#2d5e44', '#9a7a2a'];
      for (let i = 0; i < 4; i++) {
        const x = i * 64, gl = g.createLinearGradient(0, 22, 0, 62);
        gl.addColorStop(0, '#9db4c8'); gl.addColorStop(.5, '#4a5b6c'); gl.addColorStop(1, '#2a3038');
        g.fillStyle = '#1e2024'; g.fillRect(x + 3, 19, 58, 43);
        g.fillStyle = gl; g.fillRect(x + 6, 22, 52, 36);
        g.fillStyle = '#d9a85a'; g.fillRect(x + 12, 40, 40, 3); g.fillRect(x + 12, 50, 40, 3);   // shelves seen through glass
        g.fillStyle = '#1e2024'; g.fillRect(x + 31, 22, 2, 36);
        for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#d8d3c6' : awn[i]; g.fillRect(x + 3 + k * 7.25, 5, 7.25, 13); }
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 3, 16, 58, 3);
      }
    });
    const streak = canvasTex(64, 256, g => {
      const img = g.createImageData(64, 256);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
        const a = Math.pow(Math.max(0, 1 - Math.abs(x - 32) / 32), 2) * Math.pow(Math.sin(y / 255 * Math.PI), 1.5) * (.65 + .35 * Math.random());
        img.data.set([255, 255, 255, a * 255], (y * 64 + x) * 4);
      }
      g.putImageData(img, 0, 0);
    });
    this.mat = {
      bld: [bld(TEX.bldA, TEX.bldA_lit, .22, .35, 1.1), bld(TEX.bldB, TEX.bldB_lit, .85, 0, .35), bld(TEX.bldC, TEX.bldC_lit, .9, 0, .3)],
      roof: new THREE.MeshStandardMaterial({ color: 0x5a5d60, roughness: .9, metalness: 0 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .85 }),
      bark: new THREE.MeshStandardMaterial({ color: 0x4b3a2c, roughness: 1 }),
      rail: new THREE.MeshStandardMaterial({ color: 0xb9bfc6, metalness: .8, roughness: .35 }),
      asphalt: new THREE.MeshStandardMaterial({ color: 0x3d3f43, roughness: .9 }),
      line: new THREE.MeshStandardMaterial({ color: 0xe8e8de, roughness: .7 }),
      tlR: basic(0xff2a1a, 2.2), tlA: basic(0xffb000, 2), tlG: basic(0x20ff70, 2),
      hydrant: new THREE.MeshStandardMaterial({ color: 0xb3241c, roughness: .5, metalness: .3 }),
      bin: new THREE.MeshStandardMaterial({ color: 0x2c4a3a, roughness: .7, metalness: .2 }),
      shop: new THREE.MeshStandardMaterial({ map: shopTex, emissive: 0xffffff, emissiveMap: shopTex, emissiveIntensity: .0, roughness: .4, metalness: .2 }),
      neon: [basic(0x00e5ff, 2.4), basic(0xff2ea0, 2.4), basic(0x087cff, 3), basic(0xffc400, 2)],
      pole: new THREE.MeshStandardMaterial({ color: 0x5b6068, metalness: .7, roughness: .4 }),
      lamp: basic(0xfff0c8, 3.5),
      sign: new THREE.MeshBasicMaterial({ map: TEX.signs, color: new THREE.Color(1.35, 1.35, 1.35), side: THREE.DoubleSide }),
      wall: new THREE.MeshStandardMaterial({ color: 0x8e8d88, roughness: .92, metalness: 0 }),
      reflect: additive(streak, .34),
      halo: additive(sharedCarMats().glowTex, .75),
      shaft: GFX.shaftMaterial(),
    };
  },

  makeChunk(index) {
    const parts = new Map();
    const put = (mat, geo) => { if (!parts.has(mat)) parts.set(mat, []); parts.get(mat).push(geo); };
    const M = this.mat, trees = [];
    const box = (mat, w, h, d, x, y, z) => put(mat, new THREE.BoxGeometry(w, h, d).translate(x, y, z));
    // flat quad carrying a per-vertex colour (for glows and reflections)
    const tinted = (geo, color) => {
      const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return geo;
    };
    const sign = (w, h, x, y, z, ry) => {
      const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
      const cx = (Math.random() * 4) | 0, cy = (Math.random() * 4) | 0;
      // crop the square atlas cell to the sign's aspect ratio
      const sx = Math.min(1, w / h), sy = Math.min(1, h / w);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + .5 + (uv.getX(i) - .5) * sx) / 4, (cy + .5 + (uv.getY(i) - .5) * sy) / 4);
      put(M.sign, g.rotateY(ry).translate(x, y, z));
    };

    [-1, 1].forEach(side => {
      // pavement, curb and guard rail
      [[0, GAP0], [GAP1, CHUNK]].forEach(([za, zb]) => {
        const len = zb - za, zc = -(za + zb) / 2;
        box(M.wall, 4.5, .24, len, side * 10.4, .02, zc);
        box(M.neon[side < 0 ? 0 : 1], .08, .07, len, side * 8.18, .17, zc);
        box(M.rail, .08, .3, len, side * 8.5, .78, zc);
        box(M.rail, .08, .12, len, side * 8.5, .5, zc);
        for (let z = za + 2; z < zb; z += 4) box(M.pole, .12, .85, .12, side * 8.56, .42, -z);
      });
      // cross street, kerbs and its centre line
      box(M.asphalt, 54, .02, GAP1 - GAP0, side * 35.5, .012, -(GAP0 + GAP1) / 2);
      [GAP0, GAP1].forEach(zg => box(M.wall, 54, .24, .6, side * 35.5, .05, -zg));
      for (let x = 12; x < 60; x += 5) box(M.line, 2.4, .012, .16, side * x, .028, -(GAP0 + GAP1) / 2);
      // traffic light on the near corner
      { const zl = -(GAP0 - 1.2); box(M.pole, .22, 6.2, .22, side * 8.9, 3.1, zl); box(M.pole, 5.2, .18, .18, side * 6.3, 6.1, zl);
        box(M.pole, .42, 1.2, .3, side * 4.1, 5.5, zl);
        box(M.tlR, .22, .22, .06, side * 4.1, 5.9, zl + .17); box(M.tlA, .22, .22, .06, side * 4.1, 5.5, zl + .17); box(M.tlG, .22, .22, .06, side * 4.1, 5.1, zl + .17); }
      // street furniture
      [[16, 'hydrant'], [28, 'bin'], [40, 'bench']].forEach(([fz, kind]) => {
        const zz = -(fz + (side > 0 ? 6 : 0)), fx = side * (kind === 'bench' ? 11.9 : 9.4);
        if (kind === 'hydrant') { put(M.hydrant, new THREE.CylinderGeometry(.12, .15, .7, 10).translate(fx, .5, zz)); put(M.hydrant, new THREE.SphereGeometry(.14, 10, 8).translate(fx, .9, zz)); }
        else if (kind === 'bin') put(M.bin, new THREE.CylinderGeometry(.3, .27, .95, 12).translate(fx, .6, zz));
        else { box(M.bark, .5, .08, 1.7, fx, .6, zz); box(M.bark, .08, .5, 1.7, fx + side * .22, .85, zz); [-.7, .7].forEach(o => box(M.pole, .5, .5, .06, fx, .38, zz + o)); }
      });
      if (side > 0) {   // bus shelter with advert panel
        const zz = -(CHUNK - 14);
        [-1.5, 1.5].forEach(o => box(M.pole, .1, 2.6, .1, 11.6, 1.4, zz + o));
        box(M.pole, 1.4, .1, 3.4, 11.8, 2.75, zz);
        const ad = new THREE.PlaneGeometry(3, 1.7); const au = ad.attributes.uv; const cx = (Math.random() * 4) | 0, cy = (Math.random() * 4) | 0;
        for (let i = 0; i < au.count; i++) au.setXY(i, (cx + au.getX(i) * .9 + .05) / 4, (cy + au.getY(i) * .9 + .05) / 4);
        put(M.sign, ad.rotateY(-Math.PI / 2).translate(12.4, 1.4, zz));
      }
      // oak trees along the pavement, small shrubs between them
      for (let tz = 6; tz < CHUNK; tz += 16) {
        const zz = -tz - (side > 0 ? 8 : 0);
        if (-zz > GAP0 - 3 && -zz < GAP1 + 3) continue;
        const v = Math.random() < .22 ? 3 : (Math.random() * 3) | 0;
        trees.push({ v, x: side * 11.2, y: 0, z: zz, h: v === 3 ? rand(6, 7) : rand(6.2, 8), turn: rand(0, 6.28) });
        [-5.5, 5.5].forEach(o => trees.push({ v: (Math.random() * 3) | 0, x: side * 10.3, y: -.55, z: zz + o + rand(-1, 1), h: rand(1.3, 1.8), turn: rand(0, 6.28), shrub: true }));
      }

      // buildings in two rows
      let z = 0;
      while (z < CHUNK - 8) {
        if (z >= GAP0 && z < GAP1) z = GAP1;
        let d = rand(11, 19);
        if (z < GAP0 && z + d > GAP0) d = Math.max(7, GAP0 - z);
        const w = rand(9, 15), h = rand(14, 52), x = side * (14 + w / 2 + rand(0, 3));
        const depth = Math.min(d, CHUNK - z), cz = -z - depth / 2;
        const g = new THREE.BoxGeometry(w, h, depth - 1), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          const face = (i / 4) | 0;
          if (face === 2 || face === 3) uv.setXY(i, 0, 0);
          else uv.setXY(i, uv.getX(i) * (face < 2 ? depth : w) / 12, uv.getY(i) * h / 26);
        }
        put(pick(M.bld), g.translate(x, h / 2, cz));
        box(M.roof, w + .6, .5, depth - .4, x, h + .25, cz);                 // parapet cap
        box(M.roof, w * .5, 1.6, (depth - 1) * .4, x - side * 1, h + 1.3, cz); // roof structure
        for (let k = 0; k < 3; k++) box(M.pole, rand(1, 1.8), .8, rand(1, 1.6), x + rand(-w * .35, w * .35), h + .9, cz + rand(-depth * .3, depth * .3));
        const sg = new THREE.PlaneGeometry(depth - 1, 4.2), su = sg.attributes.uv;
        for (let i = 0; i < su.count; i++) su.setX(i, su.getX(i) * (depth - 1) / 16);
        put(M.shop, sg.rotateY(-side * Math.PI / 2).translate(x - side * (w / 2 + .03), 2.1, cz));
        box(M.wall, .5, .3, depth - 1, x - side * (w / 2 + .2), 4.3, cz);       // cornice above the shops
        const face = x - side * (w / 2 + .12);
        if (Math.random() < .55) box(pick(M.neon), .14, h, .14, face, h / 2, cz + depth / 2 - .6);
        if (Math.random() < .35) box(pick(M.neon), .14, .18, depth - 1, face, rand(4.5, 12), cz);
        if (Math.random() < .8) sign(rand(4, 7), rand(2.6, 4.5), face - side * .05, rand(5, 13), cz, -side * Math.PI / 2);
        // projecting vertical blade sign facing the driver
        if (Math.random() < .55) sign(1.7, rand(5, 9), face - side * 1, rand(8, 15), cz + 1, 0);
        const back = rand(30, 90);
        const bg = new THREE.BoxGeometry(14, back, 14), buv = bg.attributes.uv;
        for (let i = 0; i < buv.count; i++) buv.setXY(i, buv.getX(i), buv.getY(i) * back / 26);
        put(pick(M.bld), bg.translate(side * rand(40, 58), back / 2, cz));
        if (Math.random() < .3) box(pick(M.neon), .4, 8, .4, side * 42, back + 4, cz);
        z += d;
      }

      // street lamps with halo and wet reflection
      for (let lz = 10; lz < CHUNK; lz += 40) {
        const zz = -lz - (side > 0 ? 20 : 0);
        if (zz < -CHUNK || (-zz > GAP0 - 3 && -zz < GAP1 + 3)) continue;
        box(M.pole, .18, 7.2, .18, side * 8.9, 3.6, zz);
        box(M.pole, 2, .12, .16, side * 8, 7.2, zz);
        box(M.lamp, .75, .12, .35, side * 7.1, 7.1, zz);
        [0, Math.PI / 2].forEach(r => put(M.halo, tinted(new THREE.PlaneGeometry(3, 3).rotateY(r).translate(side * 7.1, 7, zz), 0x8a6a30)));
        put(M.shaft, tinted(new THREE.ConeGeometry(2.6, 7.1, 20, 1, true).translate(side * 7.1, 3.55, zz), 0xffffff));
        put(M.reflect, tinted(new THREE.PlaneGeometry(2.4, 17).rotateX(-Math.PI / 2).translate(side * 5.9, .015, zz + 3), 0xffb45a));
      }
      for (let i = 0; i < 4; i++) {
        put(M.reflect, tinted(new THREE.PlaneGeometry(rand(.8, 2), rand(14, 30)).rotateX(-Math.PI / 2)
          .translate(side * rand(2.5, 7.4), .02 + i * .001, -rand(12, CHUNK - 12)), pick([0x00e5ff, 0xff2ea0, 0x087cff, 0x7a3cff])));
      }
    });

    // zebra crossings and stop lines on both sides of the junction
    [GAP0 - 3.2, GAP1 + 3.2].forEach(zc => {
      for (let x = -7.4; x <= 7.5; x += 1.05) box(M.line, .55, .014, 3, x, .032, -zc);
      box(M.line, 16, .014, .35, 0, .032, -(zc + (zc < GAP0 ? -2.4 : 2.4)));
    });
    // overhead direction gantry on a few chunks
    if (index % 3 === 1) {
      [-8.8, 8.8].forEach(x => box(M.pole, .35, 8, .35, x, 4, -40));
      box(M.pole, 18, .45, .3, 0, 7.9, -40);
      [-3.6, 3.6].forEach(x => sign(5, 1.9, x, 6.8, -39.7, 0));
    }

    const group = new THREE.Group();
    parts.forEach((geos, mat) => group.add(new THREE.Mesh(mergeGeometries(geos), mat)));
    plantTrees(group, trees);
    return group;
  },

  // suspension-style bridge with an overpass deck
  makeBridge() {
    const g = new THREE.Group(), M = this.mat;
    const add = (mat, w, h, d, x, y, z, rx = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; g.add(m);
    };
    [-1, 1].forEach(s => {
      [0, -70].forEach(z => add(M.wall, 1.4, 22, 1.4, s * 10, 11, z));
      add(M.neon[0], .16, 22, .16, s * 9.25, 11, 0);
      add(M.neon[0], .16, 22, .16, s * 9.25, 11, -70);
      for (let i = 1; i < 14; i++) {
        const z = -i * 5, h = 7 + 14 * Math.pow((i - 7) / 7, 2);
        add(M.pole, .07, h, .07, s * 10, h / 2, z);
        const next = 7 + 14 * Math.pow((i - 6) / 7, 2), dy = next - h;
        add(M.neon[1], .12, .12, Math.hypot(5, dy), s * 10, (h + next) / 2, z - 2.5, Math.atan2(dy, 5));
      }
    });
    add(M.wall, 40, 1.4, 6, 0, 9.5, -35);
    add(M.neon[3], 40, .14, .1, 0, 8.75, -31.9);
    add(M.neon[2], 21, .2, .2, 0, 21.5, 0);
    return g;
  },

  makeTunnel() {
    const g = new THREE.Group(), M = this.mat, L = 170;
    const add = (mat, w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m);
    };
    [-1, 1].forEach(s => {
      add(M.wall, 1, 8.4, L, s * 9.7, 4.2, -L / 2);
      add(M.neon[0], .1, .16, L, s * 9.15, 2.2, -L / 2);
      add(M.neon[1], .1, .16, L, s * 9.15, 5.4, -L / 2);
    });
    add(M.wall, 20.4, .8, L, 0, 8.8, -L / 2);
    for (let z = 0; z <= L; z += 10) {
      add(M.lamp, 5, .12, .4, 0, 8.3, -z);
      [-1, 1].forEach(s => add(M.pole, .3, 8.4, .5, s * 9.1, 4.2, -z));
    }
    add(M.neon[3], 20.4, .3, .3, 0, 8.4, .2);
    g.userData.length = L;
    return g;
  },

  makeRain() {
    const n = 700, pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = rand(-22, 22), y = rand(0, 18), z = rand(-60, 12);
      pos.set([x, y, z, x, y - .9, z + .25], i * 6);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: .4 }));
    this.rain.visible = false; this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  },

  theme(sky, night, todName = 'day') {
    const t = TOD[todName] || TOD.day;
    const haze = new THREE.Color(night ? 0x070a14 : t.fog);
    this.scene.background.copy(haze);
    this.scene.fog.color.copy(haze);
    this.scene.fog.near = night ? 20 : (todName === 'overcast' ? 45 : 70); this.scene.fog.far = night ? 300 : (todName === 'overcast' ? 380 : 470);
    const look = night ? 'night' : todName;
    this.scene.environment = GFX.environment(this.renderer, look);
    this.grade = GFX.GRADES[look] || GFX.GRADES.day;
    // fog: sun-side glow and a low ground haze
    const sp = night ? [-14, 17, 12] : t.pos, sv = new THREE.Vector3(sp[0], sp[1] * .35, -30).normalize();
    sv.toArray(GFX.fogSunDir);
    new THREE.Color(night ? 0x0a1022 : t.sun).multiplyScalar(night ? 1 : { sunset: .4, dusk: .28, overcast: .05 }[todName] ?? .18).toArray(GFX.fogSunCol);
    GFX.fogLow.set([night ? .42 : { overcast: .4, morning: .3, sunset: .24, dusk: .34 }[todName] ?? .16, .011, .12]);
    this.sky.material.color.set(night ? 0x141a30 : t.tint);
    this.cap.material.color.set(night ? 0x03040a : t.cap);
    this.ground.material.color.set(night ? 0x14161a : 0x595b54);
    this.hemi.color.set(night ? 0x6a7cb0 : t.hemi); this.hemi.groundColor.set(night ? 0x14100c : t.hemiG);
    this.hemi.intensity = night ? .28 : t.hemiI;
    this.key.color.set(night ? 0x8fa6ff : t.sun);
    this.key.intensity = night ? .45 : t.sunI;
    this.sunOffset = night ? [-14, 17, 12] : t.pos;
    const glowing = night || t.neon;
    this.rimA.intensity = this.rimB.intensity = night ? .6 : .32;
    this.rimA.color.set(night ? 0xffb066 : 0xfff0dc); this.rimB.color.set(night ? 0x6ea0ff : 0xffd7a8);
    this.nightMeshes.forEach(m => { m.visible = glowing; });
    this.mat.bld.forEach(m => { m.emissiveIntensity = night ? 1.25 : t.win; });
    this.mat.shop.emissiveIntensity = night ? 1.1 : t.win * .8;
    this.mat.sign.color.setScalar(night ? 1.3 : (todName === 'overcast' ? .7 : .8));
    this.rain.visible = night;
    this.road.material.roughness = night ? .3 : .46;
    this.road.material.color.setScalar(night ? 1 : .74);
    this.road.material.metalness = night ? .25 : .14;
    this.road.material.envMapIntensity = night ? .9 : .8;
    this.night = night;
  },

  reset() {
    this.chunks.forEach((c, i) => c.userData.start = (i - 1) * CHUNK);
    this.bridgeAt = 420; this.tunnelAt = 1000;
  },

  /** dist = metres travelled by the player */
  update(dist, dt) {
    this.chunks.forEach(c => {
      if (c.userData.start + CHUNK < dist - 30) c.userData.start += CHUNK * CHUNKS;
      c.position.z = dist - c.userData.start;
    });
    if (this.bridgeAt + 100 < dist) this.bridgeAt += 1250;
    if (this.tunnelAt + 220 < dist) this.tunnelAt += 1250;
    this.bridge.position.z = dist - this.bridgeAt;
    this.tunnel.position.z = dist - this.tunnelAt;
    const tz = this.tunnel.position.z, tl = this.tunnel.userData.length;
    this.chunks.forEach(c => { const hide = this.tunnelAt - dist < 480 && c.position.z > tz - tl && c.position.z - CHUNK < tz; c.userData.decor.forEach(m => { m.visible = !hide; }); });
    this.bridge.visible = this.bridgeAt - dist < 480;
    this.tunnel.visible = this.tunnelAt - dist < 480;
    this.road.material.map.offset.y = (dist / 16) % 1;
    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 2) {
        let y = p.getY(i) - dt * 24;
        if (y < 0) y += 18;
        p.setY(i, y); p.setY(i + 1, y - .9);
      }
      p.needsUpdate = true;
      this.rain.visible = !this.inTunnel(dist);
    }
  },
  inTunnel(dist) { return dist > this.tunnelAt - 2 && dist < this.tunnelAt + 170; },
};

/* ---------- 6. GARAGE SCENE ---------- */
const Garage = {
  angle: .7, velocity: 0, car: null,
  build() {
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x14171d);
    scene.fog = new THREE.Fog(0x14171d, 18, 50);
    scene.environment = GFX.environment(World.renderer, 'studio');
    this.camera = new THREE.PerspectiveCamera(40, 1, .1, 100);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x20242c, .6));
    const spot = new THREE.SpotLight(0xfff4e6, 2.0, 30, .6, .7, 1); spot.position.set(-3, 9, 4); spot.target.position.set(0, .5, 0);
    spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -.0003; spot.shadow.radius = 5;
    scene.add(spot, spot.target); this.spot = spot;
    [[0xbcd0ff, -6], [0xffe0c0, 6]].forEach(([c, x]) => { const l = new THREE.PointLight(c, .9, 16, 2); l.position.set(x, 2.5, 1); scene.add(l); });

    const std = o => new THREE.MeshStandardMaterial(o);
    const neon = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
    const add = (geo, mat, x = 0, y = 0, z = 0, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
    add(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), std({ color: 0x2a2d33, metalness: .3, roughness: .5, envMapIntensity: .6 })).receiveShadow = true;
    add(new THREE.CylinderGeometry(3.4, 3.55, .16, 64), std({ color: 0x3a3e46, metalness: .6, roughness: .3 }), 0, .08, 0).receiveShadow = true;
    add(new THREE.TorusGeometry(3.45, .035, 8, 90).rotateX(Math.PI / 2), neon(0xcfe4ff, 1.4), 0, .17, 0);
    add(new THREE.TorusGeometry(4.6, .025, 8, 90).rotateX(Math.PI / 2), neon(0xcfe4ff, 1.2), 0, .02, 0);
    // walls, pillars, ceiling strips and shelves
    const wall = std({ color: 0x30343c, roughness: .8, metalness: .1 });
    add(new THREE.BoxGeometry(34, 10, .5), wall, 0, 5, -10);
    [-1, 1].forEach(s => {
      add(new THREE.BoxGeometry(.5, 10, 30), wall, s * 13, 5, 2);
      add(new THREE.BoxGeometry(.12, 5, .12), neon(0xfff2dc, 2), s * 7.5, 3, -9.6);
      add(new THREE.BoxGeometry(.12, 5, .12), neon(0xdfe8ff, 2), s * 11, 3, -9.6);
      for (let i = 0; i < 3; i++) {
        add(new THREE.BoxGeometry(2.6, .12, .7), wall, s * 9.2, 1 + i * 1.3, -9.3);
        for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(.32, .32, .3, 18).rotateX(Math.PI / 2), sharedCarMats().tire, s * 9.2 + (k - 1) * .75, 1.4 + i * 1.3, -9.3);
      }
    });
    for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(.18, .06, 12), neon(0xcfe4ff, 1.8), i * 3.4, 7.2, -3);
    const banner = canvasTex(1024, 192, g => {
      g.font = 'italic 900 120px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#ffffff'; g.shadowBlur = 10; g.fillStyle = '#e6eaf2'; g.fillText('STREET RUSH', 512, 100);
    });
    add(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshBasicMaterial({ map: banner, transparent: true, color: new THREE.Color(1.5, 1.5, 1.5) }), 0, 2.1, -9.6);
    this.turntable = new THREE.Group();
    const fill = new THREE.DirectionalLight(0xdfe8ff, .7); fill.position.set(3, 4, 8); scene.add(fill); this.turntable.position.y = .16; scene.add(this.turntable);
  },
  show(id) {
    if (this.car) { this.turntable.remove(this.car); disposeObject(this.car); }
    this.car = buildCar(carById(id).shape, colorOf(id));
    setBraking(this.car, false);
    neon(this.car, id);
    this.turntable.add(this.car);
  },
  update(dt, aspect) {
    this.angle += dt * .25 + this.velocity * dt;
    this.velocity *= Math.exp(-4 * dt);
    this.turntable.rotation.y = this.angle;
    const portrait = aspect < .9, short = innerHeight < 520;
    const d = portrait ? 8.2 / Math.max(.45, aspect) * .78 : short ? 9 : 8;
    this.camera.aspect = aspect;
    this.camera.position.set(0, d * .32, d);
    this.camera.lookAt(0, .7, 0);
    // shift the car away from the stats panel
    const w = 1000 * aspect, h = 1000;
    this.camera.setViewOffset(w, h, portrait ? 0 : w * .08, portrait ? h * .12 : h * .02, w, h);
    this.camera.updateProjectionMatrix();
  },
};

/* ---------- 7. EFFECTS & POST-PROCESSING ---------- */
// pooled point particles for sparks, smoke and exhaust
function makeParticles(count, size, additive) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).fill(-999), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const mat = new THREE.PointsMaterial({ size, map: sharedCarMats().glowTex, vertexColors: true, transparent: true, depthWrite: false,
    opacity: additive ? 1 : .3, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const data = Array.from({ length: count }, () => ({ life: 0, v: new THREE.Vector3(), c: new THREE.Color() }));
  let cursor = 0;
  const p = geo.attributes.position, col = geo.attributes.color;
  return {
    points,
    emit(x, y, z, vx, vy, vz, color, life) {
      const i = cursor = (cursor + 1) % count, d = data[i];
      p.setXYZ(i, x, y, z); d.v.set(vx, vy, vz); d.c.set(color); d.life = d.max = life;
    },
    update(dt) {
      data.forEach((d, i) => {
        if (d.life <= 0) return;
        d.life -= dt;
        if (d.life <= 0) { p.setY(i, -999); return; }
        p.setXYZ(i, p.getX(i) + d.v.x * dt, p.getY(i) + d.v.y * dt, p.getZ(i) + d.v.z * dt);
        const k = additive ? d.life / d.max : 1;
        col.setXYZ(i, d.c.r * k, d.c.g * k, d.c.b * k);
      });
      p.needsUpdate = col.needsUpdate = true;
    },
    clear() { data.forEach((d, i) => { d.life = 0; p.setY(i, -999); }); p.needsUpdate = true; },
  };
}
// nitro flame: layered additive cones
function makeFlame() {
  const g = new THREE.Group();
  [[.17, 1.9, 0x087cff, .75], [.11, 1.35, 0x00e5ff, .85], [.055, .75, 0xffffff, 1]].forEach(([r, l, c, o]) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, l, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, l / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    g.add(m);
  });
  const glow = glowSprite(0x2aa8ff, 1.3); g.add(glow);
  g.visible = false;
  return g;
}
// tail-light trails and rushing speed streaks
function makeStreaks() {
  const n = 70, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), seeds = [];
  for (let i = 0; i < n; i++) seeds.push({ x: pick([-1, 1]) * rand(3, 11), y: rand(.4, 6), z: rand(-90, 8) });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(0x66dcff).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false;
  return {
    lines,
    update(dt, speed, amount) {
      lines.visible = amount > .02;
      lines.material.opacity = amount * .7;
      seeds.forEach((s, i) => {
        s.z += speed * 1.6 * dt;
        if (s.z > 8) s.z -= 98;
        pos.set([s.x, s.y, s.z, s.x, s.y, s.z + 2 + amount * 5], i * 6);
      });
      geo.attributes.position.needsUpdate = true;
    },
  };
}

// tyre marks: a ring buffer of thin dark quads, one instanced draw call
let skids = null;
function makeSkids(n = 500) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.26, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), n);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D(), marks = Array.from({ length: n }, () => null);
  let at = 0;
  const set = i => {
    const m = marks[i];
    dummy.position.set(m ? m.x : 0, m ? .045 : -50, m ? m.z : 0); dummy.rotation.y = m ? m.a : 0; dummy.scale.set(1, 1, m ? m.len : 1);
    dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.instanceMatrix.needsUpdate = true;
  };
  const add = (x, z, a, len) => { marks[at] = { x, z, a, len }; set(at); at = (at + 1) % n; };
  const clear = () => marks.forEach((m, i) => { marks[i] = null; set(i); });
  clear();
  return {
    mesh, clear, add,
    /** marks under both rear tyres; (vx, vz) is the ground covered since the last frame */
    car(x, z, heading, vx, vz) {
      const fx = -Math.sin(heading), fz = -Math.cos(heading), len = vx === undefined ? 1.6 : Math.hypot(vx, vz) * 1.25 + .2;
      const a = vx === undefined ? heading : Math.atan2(vx, vz);
      [-.82, .82].forEach(o => add(x - fx * 1.45 - fz * o, z - fz * 1.45 + fx * o, a, len));
    },
    // in the race modes the road moves towards the camera
    update(dz) { marks.forEach((m, i) => { if (!m) return; m.z += dz; if (m.z > 14) marks[i] = null; set(i); }); },
  };
}

// bloom + radial motion blur + tone mapping, written without extra libraries
const Post = {
  init(renderer) {
    this.renderer = renderer;
    this.type = renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.scene.add(this.quad);
    const shader = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, fragmentShader, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}' });
    this.bright = shader({ t: { value: null } },
      'uniform sampler2D t;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.15,2.5,l),1.);}');
    this.blur = shader({ t: { value: null }, d: { value: new THREE.Vector2() } },
      `uniform sampler2D t;uniform vec2 d;varying vec2 vUv;void main(){
        vec3 c=texture2D(t,vUv).rgb*.227;
        c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316;
        c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.070;
        gl_FragColor=vec4(c,1.);}`);
    this.final = shader({ t: { value: null }, b1: { value: null }, b2: { value: null }, bloom: { value: 1 }, motion: { value: 0 }, sat: { value: 1.1 }, con: { value: .3 }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, px: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, depth: { value: null }, ao: { value: 0 }, range: { value: new THREE.Vector2(.1, 1000) } },
      `uniform sampler2D t,b1,b2,depth;uniform float bloom,motion,sat,con,ao;uniform vec3 lift,gain;uniform vec2 px,range;varying vec2 vUv;
       float nearness(vec2 uv){float d=texture2D(depth,uv).x*2.-1.;return (range.y+range.x-d*(range.y-range.x))/(2.*range.x*range.y);}   // 1 / distance
       // creases: where both neighbours on opposite sides sit in front of the surface line
       float occlusion(vec2 uv){
         float w=nearness(uv),z=1./w;
         if(z>140.)return 0.;
         float reach=clamp(26./z,2.,26.),sum=0.;
         for(int i=0;i<8;i++){
           float a=float(i)*0.3927+fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*0.39;
           vec2 o=vec2(cos(a),sin(a))*px*reach*(mod(float(i),2.)<1.?1.:0.5);
           float deeper=((nearness(uv+o)+nearness(uv-o))*.5-w)/w*z;
           sum+=smoothstep(.04,.5,deeper)*(1.-smoothstep(1.2,3.,deeper));
         }
         return sum/8.*(1.-smoothstep(90.,140.,z));
       }
       vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
       void main(){
         vec2 dir=vUv-vec2(.5,.52);float r=length(dir);
         vec3 c=texture2D(t,vUv).rgb;
         vec3 nb=texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb;
         c=clamp(c+(c*4.-nb)*.22,0.,60.);
         if(motion>.001){
           float amt=motion*smoothstep(.2,.7,r)*.06;
           for(int i=1;i<5;i++) c+=texture2D(t,vUv-dir*amt*float(i)/4.).rgb;
           c/=5.;
           c.r=mix(c.r,texture2D(t,vUv-dir*amt*.5).r,.5);
         }
         if(ao>0.) c*=1.-min(occlusion(vUv)*1.5,.6)*ao;
         c+=(texture2D(b1,vUv).rgb*.38+texture2D(b2,vUv).rgb*.42)*bloom;
         float lum=dot(c,vec3(.2126,.7152,.0722));
         c=mix(vec3(lum),c,sat);
         c=aces(c*1.08);
         c=mix(c,c*c*(3.-2.*c),con);
         c=c*gain+lift*(1.-c);
         c*=1.-.28*smoothstep(.35,.85,r);
         gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2))+(fract(52.983*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.,1.);}`);
    const rt = (opts = {}) => new THREE.WebGLRenderTarget(4, 4, { type: this.type, depthBuffer: false, ...opts });
    this.main = rt({ depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
    this.q1 = rt(); this.q2 = rt(); this.e1 = rt(); this.e2 = rt();
  },
  setSize(w, h, quality) {
    this.main.samples = quality === 'high' && this.msaa ? 4 : 0;
    this.main.dispose();
    this.main.setSize(w, h);
    this.final.uniforms.px.value.set(1 / w, 1 / h);
    this.q1.setSize(w >> 2, h >> 2); this.q2.setSize(w >> 2, h >> 2);
    this.e1.setSize(w >> 3, h >> 3); this.e2.setSize(w >> 3, h >> 3);
  },
  pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  },
  blurPair(src, a, b, w, h) {
    this.blur.uniforms.t.value = src; this.blur.uniforms.d.value.set(1 / w, 0); this.pass(this.blur, a);
    this.blur.uniforms.t.value = a.texture; this.blur.uniforms.d.value.set(0, 1 / h); this.pass(this.blur, b);
  },
  render(scene, camera, motion, quality, grade) {
    const r = this.renderer;
    const [sat, con, lift, gain] = grade || GFX.GRADES.day, f = this.final.uniforms;
    f.sat.value = sat; f.con.value = con; f.lift.value.fromArray(lift); f.gain.value.fromArray(gain);
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    const bloom = quality === 'high';
    if (bloom) {
      this.bright.uniforms.t.value = this.main.texture;
      this.pass(this.bright, this.q1);
      this.blurPair(this.q1.texture, this.q2, this.q1, this.q1.width, this.q1.height);
      this.blurPair(this.q1.texture, this.e1, this.e2, this.e1.width, this.e1.height);
    }
    const u = this.final.uniforms;
    u.depth.value = this.main.depthTexture; u.ao.value = bloom ? 1 : 0; u.range.value.set(camera.near, camera.far);
    u.t.value = this.main.texture; u.b1.value = this.q1.texture; u.b2.value = this.e2.texture;
    u.bloom.value = bloom ? (World.night ? 1 : .45) : 0; u.motion.value = bloom ? motion : 0;
    this.pass(this.final, null);
  },
};

/* ---------- 8. RACE LOGIC ---------- */
const input = { left: false, right: false, up: false, brake: false, nitro: false, drift: false };
const isRace = m => m === 'career' || m === 'gp';
const Race = {
  active: false, state: 'idle', traffic: [], coins: [], obstacles: [], rivals: [],

  init() {
    const s = World.scene;
    this.fx = new THREE.Group(); s.add(this.fx);
    this.sparks = makeParticles(260, .28, true);
    this.smoke = makeParticles(140, .9, false);
    this.streaks = makeStreaks();
    s.add(this.sparks.points, this.smoke.points, this.streaks.lines);

    // pools
    const types = ['sedan', 'sedan', 'suv', 'suv', 'van', 'truck', 'sedan', 'suv', 'sedan', 'van', 'truck', 'sedan', 'suv', 'sedan'];
    this.traffic = types.map(t => ({ mesh: buildTrafficCar(t), on: false }));

    const coinGeo = new THREE.CylinderGeometry(.55, .55, .11, 28).rotateY(Math.PI / 2).rotateX(Math.PI / 2);
    const edge = new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 1, roughness: .25, emissive: 0x6a4300 });
    const face = new THREE.MeshBasicMaterial({ map: TEX.coin, color: new THREE.Color(1.25, 1.2, 1.1), alphaTest: .4 });
    this.coins = Array.from({ length: 60 }, () => {
      const mesh = new THREE.Mesh(coinGeo, [edge, face, face]);
      const halo = glowSprite(0xffb000, 2, .4); mesh.add(halo);
      return { mesh, on: false };
    });
    this.bottles = Array.from({ length: 3 }, () => {
      const mesh = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x087cff).multiplyScalar(2.5) });
      mesh.add(new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .85, 18), m));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.13, .18, .28, 12), sharedCarMats().rim); cap.position.y = .55; mesh.add(cap);
      mesh.add(glowSprite(0x00a8ff, 2.4, .7));
      return { mesh, on: false };
    });

    const stripes = canvasTex(128, 64, g => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#ff304f';
      for (let x = -64; x < 160; x += 40) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 20, 64); g.lineTo(x + 52, 0); g.lineTo(x + 32, 0); g.fill(); }
    });
    const chevron = canvasTex(256, 96, g => {
      g.fillStyle = '#141414'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#ffc400';
      for (let x = 20; x < 240; x += 74) { g.beginPath(); [[0, 10], [26, 10], [60, 48], [26, 86], [0, 86], [34, 48]].forEach(([a, b], i) => i ? g.lineTo(x + a, b) : g.moveTo(x + a, b)); g.fill(); }
    });
    const orange = new THREE.MeshStandardMaterial({ color: 0xff5a14, emissive: 0x8a2400 });
    const white = new THREE.MeshBasicMaterial({ color: 0xdde8ff });
    const makeObstacle = kind => {
      const g = new THREE.Group();
      const add = (geo, mat, y, x = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); g.add(m); };
      if (kind === 'cone') {
        add(new THREE.ConeGeometry(.34, 1, 18), orange, .56);
        add(new THREE.CylinderGeometry(.17, .22, .17, 18), white, .55);
        add(new THREE.BoxGeometry(.75, .08, .75), orange, .06);
      } else if (kind === 'barrier') {
        add(new THREE.BoxGeometry(2.5, .8, .55), new THREE.MeshStandardMaterial({ map: stripes, emissive: 0xffffff, emissiveMap: stripes, emissiveIntensity: .4 }), .55);
        add(new THREE.BoxGeometry(2.7, .2, .8), orange, .1);
        add(new THREE.SphereGeometry(.12, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa000).multiplyScalar(4) }), 1.08, -1);
      } else {
        add(new THREE.BoxGeometry(2.4, .95, .12), new THREE.MeshBasicMaterial({ map: chevron, color: new THREE.Color(1.3, 1.3, 1.3) }), 1.15);
        [-.9, .9].forEach(x => add(new THREE.BoxGeometry(.1, .8, .1), sharedCarMats().disc, .4, x));
      }
      return { mesh: g, kind, on: false, width: kind === 'cone' ? .75 : 2.4 };
    };
    this.obstacles = ['cone', 'cone', 'cone', 'cone', 'barrier', 'barrier', 'board', 'board'].map(makeObstacle);

    // finish arch
    const checker = canvasTex(256, 32, g => {
      for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#fff' : '#111'; g.fillRect(x * 8, y * 8, 8, 8); }
    });
    this.finish = new THREE.Group();
    const banner = new THREE.Mesh(new THREE.BoxGeometry(17.6, 1.6, .3), new THREE.MeshBasicMaterial({ map: checker, color: new THREE.Color(1.4, 1.4, 1.4) }));
    banner.position.y = 6.6; this.finish.add(banner);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(16, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: checker }));
    line.position.y = .03; this.finish.add(line);
    [-8.8, 8.8].forEach(x => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(.4, 7.4, .4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc400).multiplyScalar(2) }));
      p.position.set(x, 3.7, 0); this.finish.add(p);
    });

    [...this.traffic, ...this.coins, ...this.bottles, ...this.obstacles].forEach(o => { o.mesh.visible = false; this.fx.add(o.mesh); });
    this.finish.visible = false; this.fx.add(this.finish);

    // headlight beam on the road
    const beamTex = radialTexture('rgba(190,230,255,.9)', 'rgba(120,190,255,.35)');
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(5, 17).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.add(this.beam);
  },

  setPlayerCar() {
    if (this.car) { World.scene.remove(this.car); disposeObject(this.car); }
    const def = carById(save.car);
    Sound.init(); Sound.voice(def.id);
    this.car = buildCar(def.shape, colorOf(def.id));
    neon(this.car, def.id);
    this.flames = this.car.userData.exhausts.map(pos => { const f = makeFlame(); f.position.copy(pos); this.car.userData.body.add(f); return f; });
    setBraking(this.car, false);
    World.scene.add(this.car);
  },

  clear() {
    [...this.traffic, ...this.coins, ...this.bottles, ...this.obstacles].forEach(o => { o.on = false; o.mesh.visible = false; });
    this.rivals.forEach(r => { this.fx.remove(r.mesh); disposeObject(r.mesh); });
    this.rivals = [];
    this.finish.visible = false;
    this.sparks.clear(); this.smoke.clear();
    if (skids) skids.clear();
  },

  /** mode: career | endless | night */
  start(mode, level = 0) {
    this.clear();
    this.setPlayerCar();
    World.reset();
    const cfg = mode === 'career' ? CAREER[level] : mode === 'night' ? NIGHT[level]
      // the first CAR RACING road: a straight city run, three gates to pass, no traffic
      : mode === 'gp' ? { name: 'DOWNTOWN RUSH', laps: 3, lap: 1500, dist: 4500, density: .7, sky: 0x1a1450 }
      : { name: 'ENDLESS TRAFFIC', density: .7, sky: 0x1a1450 };

    const st = effectiveStats(save.car);
    this.perf = {
      top: (180 + st.speed * .2) / 3.6,     // m/s: about 200 km/h, 250 with booster
      accel: 9 + st.accel * .2,
      steer: 6 + st.handling * .09,
      grip: 5 + st.handling * .08,
      brake: 18 + st.braking * .4,
      boost: 1.25,
    };
    Object.assign(this, {
      mode, level, cfg, active: true, state: 'countdown', timer: 3.2, lastCount: 4,
      dist: 0, speed: 0, x: isRace(mode) ? -1.75 : 1.75, vx: 0, nitro: 1, nitroOn: false, drifting: false, driftTime: 0,
      score: 0, coinCount: 0, near: 0, elapsed: 0, timeLeft: cfg.time || 0,
      lives: isRace(mode) ? 3 : mode === 'endless' ? 1 : (cfg.lives || 2),
      invulnerable: 0, shake: 0, lapNo: 1, difficulty: 0, nextRow: 55, nextCoins: 35, nextBottle: 400, place: 1, openLane: x0Lane(mode),
      endDelay: 0, result: null,
    });

    if (isRace(mode)) {
      const gp = mode === 'gp';
      const lanes = [1.75, -5.25, 5.25, -1.75, 1.75, -5.25, 5.25, -1.75];
      const field = CARS.filter(c => c.id !== save.car).sort(() => Math.random() - .5);
      this.rivals = field.slice(0, gp ? 8 : 5).map((def, i) => {
        const mesh = buildCar(def.shape, def.model ? null : COLORS[(i + level + 1) % COLORS.length]);
        const gap = 8 + i * (gp ? 6.5 : 7);
        setBraking(mesh, false);
        mesh.position.set(lanes[i], 0, -gap);
        this.fx.add(mesh);
        const flames = mesh.userData.exhausts.map(pos => { const f = makeFlame(); f.position.copy(pos); f.visible = false; mesh.userData.body.add(f); return f; });
        return { mesh, flames, burst: 0, wait: 3 + Math.random() * 6, d: gap, x: lanes[i], lane: lanes[i], speed: 0, pace: gp ? this.perf.top * (.91 + i * .024) : cfg.rival * .6 * (.93 + i * .035), time: 0 };
      });
      this.finish.visible = true;
    }
    this.light();
    UI.hudSetup();
    this.place3D(0);
  },

  // Settings > day/night applies to every mode; rain stays in Night Challenge
  light() {
    const night = this.mode === 'night' || isNight();
    World.theme(night ? 0x070a1c : 0x1a1450, night, 'day');   // one day look and one night look, in every mode
    World.rain.visible = this.mode === 'night';
  },

  spawnTraffic(d) {
    // every row keeps one lane free, and it shifts by at most one lane per row
    const open = this.openLane = clamp(this.openLane + ((Math.random() * 3) | 0) - 1, 0, 3);
    const max = 1 + (Math.random() < .25 + this.difficulty * .5 ? 1 : 0) + (this.difficulty > .7 && Math.random() < .25 ? 1 : 0);
    const lanes = [0, 1, 2, 3].filter(l => l !== open && l !== this.lastOpen).sort(() => Math.random() - .5).slice(0, max);
    this.lastOpen = open;
    lanes.forEach(l => {
      if (Math.random() < .14 + this.difficulty * .1 && this.spawnObstacle(l, d + rand(-4, 4))) return;
      const free = this.traffic.filter(t => !t.on);
      if (!free.length) return;
      const t = pick(free);
      Object.assign(t, { on: true, x: LANES[l], d: d + rand(-5, 5), speed: rand(18, 21) + this.difficulty * 4, passed: false });
      t.mesh.visible = true;
    });
  },
  spawnObstacle(lane, d) {
    const free = this.obstacles.filter(o => !o.on);
    if (!free.length) return false;
    const o = pick(free);
    Object.assign(o, { on: true, x: LANES[lane], d, hit: false, vy: 0, passed: false });
    o.mesh.position.set(o.x, 0, 0); o.mesh.rotation.set(0, 0, 0); o.mesh.visible = true;
    return true;
  },
  spawnCoins(d) {
    let lane = (Math.random() * 4) | 0;
    const free = this.coins.filter(c => !c.on).slice(0, this.mode === 'night' ? 8 : 6);
    const drift = Math.random() < .3 ? (lane < 2 ? 1 : -1) : 0;
    free.forEach((c, i) => {
      const x = LANES[lane] + drift * Math.min(1, i / 5) * 3.5;
      Object.assign(c, { on: true, x, d: d + i * 4.2 });
      c.mesh.visible = true;
    });
  },

  nitroPickup(d) {
    const b = this.bottles.find(o => !o.on);
    if (b) { Object.assign(b, { on: true, x: pick(LANES), d }); b.mesh.visible = true; }
  },

  update(dt) {
    if (!this.active) return;
    const p = this.perf;

    if (this.state === 'countdown') {
      this.timer -= dt;
      const n = Math.ceil(this.timer);
      if (n !== this.lastCount && n <= 3) { this.lastCount = n; UI.countdown(n > 0 ? n : 'GO!'); Sound.beep(n <= 0); }
      if (this.timer <= 0) { this.state = 'racing'; this.speed = 0; setTimeout(() => UI.countdown(''), 600); }
      Sound.engine(true, input.up ? .4 : .08, false, false);
      this.place3D(dt);
      return;
    }

    const racing = this.state === 'racing';
    if (racing) this.elapsed += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.difficulty = this.mode === 'endless' ? clamp(this.dist / 5000, 0, 1) : clamp((this.cfg.density - .5) + this.dist / 12000, 0, 1);

    /* --- speed & nitro --- */
    const braking = racing && input.brake;
    const wantNitro = racing && input.nitro && !braking && this.nitro > (this.nitroOn ? 0 : .12);
    if (wantNitro && !this.nitroOn) Sound.nitroStart();
    this.nitroOn = wantNitro;
    const throttle = racing && (input.up || save.settings.auto || this.nitroOn);
    const ramp = this.mode === 'endless' ? 1 + this.difficulty * .08 : 1;
    const top = p.top * ramp * (this.nitroOn ? p.boost : 1);

    if (!racing) this.speed = damp(this.speed, this.result === 'win' ? 18 : 0, 1.6, dt);
    else if (braking) this.speed -= p.brake * (this.drifting ? .45 : 1) * dt;
    else if (throttle && this.speed < top) this.speed += p.accel * (this.nitroOn ? 2.6 : 1) * (1.15 - .75 * this.speed / top) * dt;
    else this.speed -= (this.speed > top ? 14 : 5) * dt;
    this.speed = clamp(this.speed, 0, 250 / 3.6);

    if (this.nitroOn) this.nitro -= dt * (.34 - this.perf.boost * .06);
    else this.nitro += dt * (.085 + (this.drifting ? .14 : 0));
    this.nitro = clamp(this.nitro, 0, 1);

    /* --- steering & drifting --- */
    const steer = racing ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0;
    this.drifting = racing && (braking || input.drift) && steer !== 0 && this.speed > 24;
    const authority = clamp(this.speed / 22, .35, 1);
    this.vx = damp(this.vx, steer * p.steer * authority * (this.drifting ? 1.3 : 1), this.drifting ? p.grip * .45 : p.grip, dt);
    this.x += this.vx * dt;
    const limit = ROAD_HALF - 1.05;
    if (Math.abs(this.x) > limit) {
      this.x = Math.sign(this.x) * limit;
      // scraping the guard rail
      this.speed -= 12 * dt; this.vx *= .5;
      for (let i = 0; i < 2; i++) this.sparks.emit(this.x + Math.sign(this.x), .5, rand(-1, 2), rand(-2, 2), rand(1, 4), rand(8, 18), 0xffb040, .35);
    }
    if (this.drifting) {
      this.driftTime += dt;
      this.score += dt * this.speed * 3;
      [-.85, .85].forEach(s => this.smoke.emit(this.x + s, .25, 1.6, rand(-1, 1), rand(.4, 1.4), rand(5, 10), 0x8c9ab8, .7));
      if (this.driftTime > .6 && this.driftTime - dt <= .6) UI.message('DRIFT!');
    } else {
      if (this.driftTime > 1) UI.message(`DRIFT +${fmt(this.driftTime * this.speed * 3)}`);
      this.driftTime = 0;
    }
    skids.update(this.speed * dt);
    if (this.drifting) skids.car(this.x, 0, this.car.rotation.y);

    const step = this.speed * dt;
    this.dist += step;
    if (racing) this.score += step * (this.nitroOn ? 2 : 1);

    this.updateObjects(dt);
    if (racing) this.updateRules(dt);
    else if (this.state === 'ending' && (this.endDelay -= dt) <= 0) this.finishRace();

    this.place3D(dt);
    Sound.engine(this.state !== 'done', this.speed / p.top, this.nitroOn, this.drifting);
  },

  updateObjects(dt) {
    const finishAt = isRace(this.mode) ? this.cfg.dist : Infinity;
    const base = lerp(50, 36, this.difficulty) / (this.cfg.density > 1 ? this.cfg.density : lerp(1, this.cfg.density, .5));
    // faster driving spreads the rows out so there is always time to react
    const spacing = Math.max(base, (this.speed - 20) * .75);
    while (this.nextRow < this.dist + 230) {
      if (this.mode !== 'gp' && this.nextRow < finishAt - 60) this.spawnTraffic(this.nextRow);
      this.nextRow += spacing * rand(1, 1.35);
    }
    if (this.nextCoins < this.dist + 200) {
      if (this.nextCoins < finishAt - 60) this.spawnCoins(this.nextCoins);
      this.nextCoins += this.mode === 'night' && this.cfg.type === 'coins' ? rand(55, 75) : rand(75, 140);
    }
    if (this.nextBottle < this.dist + 200) { this.nitroPickup(this.nextBottle); this.nextBottle += rand(380, 620); }

    const px = this.x, pz = this.car.userData.shape.len / 2;
    for (const t of this.traffic) {
      if (!t.on) continue;
      // keep a gap to the vehicle ahead in the same lane
      for (const o of this.traffic) if (o !== t && o.on && o.x === t.x && o.d > t.d && o.d - t.d < 12) t.speed = Math.min(t.speed, o.speed);
      for (const o of this.obstacles) if (o.on && !o.hit && o.x === t.x && o.d > t.d && o.d - t.d < 14) t.speed = o.d - t.d < 7 ? 0 : Math.min(t.speed, 6);
      if (!t.wreck) t.d += t.speed * dt;
      const rel = t.d - this.dist;
      if (rel < -25 || rel > 330) { t.on = false; t.mesh.visible = false; continue; }
      t.mesh.position.set(t.x, 0, -rel);
      const dx = Math.abs(t.x - px), reach = t.mesh.userData.length / 2 + pz - .25;
      if (Math.abs(rel) < reach && dx < (t.mesh.userData.width + 1.9) / 2 - .28 && this.state === 'racing') {
        this.collide(t.x, true);
        t.d = this.dist + (rel >= 0 ? reach + .4 : -reach - .4);
        t.speed = Math.max(t.speed, this.speed + 4);
      } else if (!t.passed && rel < -reach) {
        t.passed = true;
        if (dx < 2.9 && this.speed > 30 && this.state === 'racing' && !this.invulnerable) {
          this.near++; this.score += 250; this.nitro = Math.min(1, this.nitro + .09);
          UI.message('NEAR MISS +250'); Sound.whoosh();
        }
      }
    }

    for (const o of this.obstacles) {
      if (!o.on) continue;
      const rel = o.d - this.dist;
      if (rel < -20) { o.on = false; o.mesh.visible = false; continue; }
      if (o.hit) {
        o.vy -= 18 * dt; o.d += this.speed * .9 * dt; o.mesh.position.y = Math.max(0, o.mesh.position.y + o.vy * dt);
        o.mesh.position.x += (o.x - px >= 0 ? 6 : -6) * dt; o.mesh.rotation.x -= 8 * dt; o.mesh.rotation.z += 5 * dt;
      }
      o.mesh.position.z = -rel;
      if (!o.hit && Math.abs(rel) < pz && Math.abs(o.x - px) < (o.width + 1.4) / 2 && this.state === 'racing') {
        o.hit = true; o.vy = 7;
        if (o.kind === 'cone') { this.speed *= .86; this.shake = .35; Sound.burst(.2, 700, .5); UI.message('CONE!'); }
        else this.collide(o.x, false);
      }
    }

    for (const c of this.coins) {
      if (!c.on) continue;
      const rel = c.d - this.dist;
      if (rel < -10) { c.on = false; c.mesh.visible = false; continue; }
      c.mesh.position.set(c.x, 1.0, -rel);
      c.mesh.rotation.y += dt * 4;
      if (Math.abs(rel) < pz + .6 && Math.abs(c.x - px) < 1.55 && this.state === 'racing') {
        c.on = false; c.mesh.visible = false;
        this.coinCount++; this.score += 100; Sound.coin();
        for (let i = 0; i < 8; i++) this.sparks.emit(c.x, 1, -rel, rand(-3, 3), rand(0, 5), rand(2, 12), 0xffc400, .4);
      }
    }
    for (const b of this.bottles) {
      if (!b.on) continue;
      const rel = b.d - this.dist;
      if (rel < -10) { b.on = false; b.mesh.visible = false; continue; }
      b.mesh.position.set(b.x, 1.05, -rel); b.mesh.rotation.y += dt * 2.5;
      if (Math.abs(rel) < pz + .6 && Math.abs(b.x - px) < 1.6 && this.state === 'racing') {
        b.on = false; b.mesh.visible = false; this.nitro = 1; Sound.nitroStart(); UI.message('NITRO FULL');
      }
    }

    /* --- career rivals --- */
    for (const r of this.rivals) {
      const rel = r.d - this.dist;
      // look ahead and change lane when blocked
      const blocked = x => [...this.traffic, ...this.obstacles].some(t => t.on && Math.abs(t.x - x) < 2 && t.d > r.d - 4 && t.d < r.d + 20)
        || this.rivals.some(o => o !== r && Math.abs(o.x - x) < 2 && o.d > r.d && o.d < r.d + 12);
      if (blocked(r.lane)) {
        const options = LANES.filter(l => !blocked(l)).sort((a, b) => Math.abs(a - r.x) - Math.abs(b - r.x));
        if (options.length) r.lane = options[0];
      }
      // mild rubber band keeps the pack close enough to race
      const band = clamp(1 - rel / 900, .9, 1.1);
      if (this.state === 'racing' && r.burst <= 0 && (r.wait -= dt) <= 0) { r.burst = 2; r.wait = 6 + Math.random() * 7; }
      r.burst -= dt;
      r.flames.forEach(f => { f.visible = r.burst > 0; f.scale.set(rand(.85, 1.2), rand(.85, 1.2), rand(.8, 1.4)); });
      r.speed = damp(r.speed, r.pace * band * (r.burst > 0 ? 1.12 : 1) * (this.state === 'countdown' ? 0 : 1), r.burst > 0 ? 1.4 : .7, dt);
      r.d += r.speed * dt;
      r.x = damp(r.x, r.lane, 3.2, dt);
      // rivals never drive through each other
      for (const o of this.rivals) if (o !== r && Math.abs(o.x - r.x) < 1.9 && o.d >= r.d && o.d - r.d < 4.6) { r.speed = Math.min(r.speed, o.speed); r.d = o.d - 4.6; }
      if (!r.time && r.d >= this.cfg.dist) r.time = this.elapsed;
      const gapZ = r.d - this.dist, gapX = r.x - this.x;
      if (Math.abs(gapZ) < 4.4 && Math.abs(gapX) < 1.95 && this.state === 'racing') {
        const side = Math.sign(gapX) || 1;
        this.vx = -side * 5; r.x += side * .35; this.x -= side * .12;
        if (!this.invulnerable) { this.speed *= .94; this.shake = .4; this.invulnerable = .5; Sound.burst(.25, 1200, .5); }
      }
      r.mesh.position.set(r.x, 0, -gapZ);
      r.mesh.visible = gapZ > -30 && gapZ < 350;
      r.mesh.userData.wheels.forEach(w => w.userData.spin.rotation.x -= r.speed * dt / .38);
    }
  },

  collide(otherX, heavy) {
    if (this.invulnerable > 0) return;
    this.lives--;
    this.invulnerable = 1.8;
    this.shake = 1.1;
    this.speed *= heavy ? .45 : .6;
    this.vx = (this.x >= otherX ? 1 : -1) * 6;
    Sound.crash();
    UI.flash();
    for (let i = 0; i < 70; i++) this.sparks.emit(this.x + rand(-1, 1), rand(.3, 1.2), rand(-2.5, 0), rand(-8, 8), rand(0, 8), rand(-2, 16), pick([0xffb040, 0xff6020, 0xffffff]), rand(.3, .8));
    if (navigator.vibrate) navigator.vibrate(150);
    if (this.lives <= 0) this.end('lose', 'You wrecked your car.');
    else UI.message(`CRASH! ${this.lives} LEFT`);
  },

  updateRules(dt) {
    if (isRace(this.mode)) {
      this.place = 1 + this.rivals.filter(r => r.time || r.d > this.dist).length;
      if (this.dist >= this.cfg.dist) {
        this.place = 1 + this.rivals.filter(r => r.time).length;
        this.end(this.place <= 3 ? 'win' : 'lose', `You finished ${ordinal(this.place)} of ${this.rivals.length + 1}.${this.place > 3 ? ' Top 3 needed.' : ''}`);
      }
    } else if (this.mode === 'night') {
      this.timeLeft -= dt;
      const have = this.nightProgress();
      if (have >= this.cfg.goal) this.end('win', `${this.cfg.name} complete.`);
      else if (this.timeLeft <= 0) { this.timeLeft = 0; this.end('lose', "Time's up."); }
    }
  },
  nightProgress() {
    return this.cfg.type === 'coins' ? this.coinCount : this.cfg.type === 'near' ? this.near : this.dist;
  },

  end(result, reason) {
    if (this.state !== 'racing') return;
    this.state = 'ending';
    this.result = result;
    this.reason = reason;
    this.nitroOn = this.drifting = false;
    this.endDelay = 1.4;
    UI.message(result === 'win' ? 'FINISH!' : 'RACE OVER');
  },

  finishRace() {
    this.state = 'done';
    Sound.engine(false, 0, false, false);
    const win = this.result === 'win';
    let bonus = 0;
    if (this.mode === 'career' && win) {
      bonus = Math.round(this.cfg.reward * [1, .7, .5][this.place - 1]);
      if (!save.careerDone.includes(this.level)) save.careerDone.push(this.level);
      save.careerUnlocked = Math.max(save.careerUnlocked, Math.min(this.level + 1, CAREER.length - 1));
    } else if (this.mode === 'gp' && win) {
      bonus = [2500, 1500, 900][this.place - 1];
    } else if (this.mode === 'night' && win) {
      bonus = this.cfg.reward;
      if (!save.nightDone.includes(this.level)) save.nightDone.push(this.level);
    } else if (this.mode === 'endless') {
      bonus = Math.floor(this.dist / 20);
    }
    const earned = this.coinCount * 10 + bonus;
    save.coins += earned;
    const record = this.mode === 'endless' && this.dist > save.bestDist;
    if (this.mode === 'endless') save.bestDist = Math.max(save.bestDist, Math.floor(this.dist));
    save.bestScore = Math.max(save.bestScore, Math.floor(this.score));
    persist();
    const stats = [['Distance', `${fmt(this.dist)} m`], ['Score', fmt(this.score)], ['Near misses', this.near],
      ['Coins picked up', `${this.coinCount} (×10)`], ['Bonus', fmt(bonus)], ['Coins earned', fmt(earned)]];
    UI.results(win, record ? 'NEW DISTANCE RECORD!' : this.reason, stats);
  },

  // position the car, camera and effects
  place3D(dt) {
    const car = this.car, u = car.userData;
    const steer = this.vx / (this.perf.steer || 1);
    car.position.set(this.x, 0, 0);
    car.rotation.y = damp(car.rotation.y, -steer * (this.drifting ? .55 : .09), 8, dt);
    u.body.rotation.z = damp(u.body.rotation.z, steer * .045, 8, dt);
    u.body.position.y = Math.sin(performance.now() * .03) * .004 * (this.speed / 40);
    u.body.visible = !(this.invulnerable > .6 && Math.floor(this.invulnerable * 12) % 2);
    u.wheels.forEach((w, i) => {
      w.userData.spin.rotation.x -= this.speed * dt / .38;
      if (i < 2) w.rotation.y = -steer * .28 * (this.drifting ? -1 : 1);
    });
    setBraking(car, input.brake && this.state === 'racing');
    this.flames.forEach(f => {
      f.visible = this.nitroOn;
      f.scale.set(rand(.85, 1.2), rand(.85, 1.2), rand(.75, 1.35));
    });
    if (this.state === 'racing' && Math.random() < .35) {
      u.exhausts.forEach(e => this.smoke.emit(this.x + e.x, e.y, e.z, rand(-.3, .3), rand(.2, .7), rand(4, 9), 0x35405a, .35));
    }
    if (this.nitroOn) u.exhausts.forEach(e => this.sparks.emit(this.x + e.x, e.y, e.z + .8, rand(-.8, .8), rand(-.5, .8), rand(10, 24), 0x30b8ff, .28));

    if (World.rain.visible && this.speed > 24 && Math.random() < .5) {
      const s = Math.random() < .5 ? -.85 : .85;
      this.smoke.emit(this.x + s, .15, 1.9, rand(-.5, .5), rand(.3, 1), rand(6, 11), 0x56657f, .4);
    }
    this.beam.position.set(this.x, .04, -11);
    World.update(this.dist, dt);
    World.rimA.position.x = this.x - 4; World.rimB.position.x = this.x + 4;
    this.sparks.update(dt); this.smoke.update(dt);
    this.streaks.update(dt, this.speed, this.nitroOn ? 1 : clamp((this.speed - 62) / 40, 0, .5));
    if (isRace(this.mode)) {
      const lap = this.cfg.lap || this.cfg.dist, gate = Math.min(this.cfg.dist, this.lapNo * lap);
      this.finish.position.z = this.dist - gate;
      if (this.cfg.laps && this.state === 'racing' && this.lapNo < this.cfg.laps && this.dist > gate + 12) {
        this.lapNo++; UI.message(this.lapNo === this.cfg.laps ? 'FINAL LAP!' : `LAP ${this.lapNo} / ${this.cfg.laps}`); Sound.beep(true);
      }
    }
    this.shake = Math.max(0, this.shake - dt * 2.2);
  },

  updateCamera(cam, dt, aspect) {
    const portrait = aspect < .9;
    const boost = this.nitroOn ? 1 : 0;
    const base = portrait ? 70 : 58;
    cam.fov = damp(cam.fov, base + this.speed * .09 + boost * 11, 4, dt || .016);
    const s = this.shake * .22 + boost * .04;
    const view = 0;                 // one view only: behind the car
    this.car.visible = view !== 2;
    if (view === 2) {           // driver / bonnet view
      cam.position.set(this.x + rand(-s, s) * .4, 1.3 + rand(-s, s) * .4, -.5);
      cam.lookAt(this.x, 1.1, -20);
    } else {
      const [up, back, at, ahead] = view === 1 ? [4.6, 12, 1, -10] : view === 3 ? [17, 5.5, 0, -8] : [portrait ? 3.9 : 2.75, portrait ? 8.6 : 7.1, portrait ? .6 : 1.05, -9];
      cam.position.set(this.x * .78 + rand(-s, s), up + rand(-s, s), back + boost * .5);
      cam.lookAt(this.x * .88, at, ahead);
    }
    cam.rotation.z += -this.vx * .0022;
    cam.updateProjectionMatrix();
  },
};
const x0Lane = mode => isRace(mode) ? 1 : 2;
const ordinal = n => n + (['st', 'nd', 'rd'][n - 1] || 'th');

/* ---------- 9. UI & INPUT ---------- */
const UI = {
  screen: 'loading', previous: 'menu', paused: false, preview: 'c4s', playFlow: false, mode: 'career',
  thumbs: {},

  show(name) {
    if (name !== 'settings') this.previous = this.screen;
    this.screen = name;
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === `screen-${name}`));
    // keep the HUD visible behind race dialogs
    if (name === 'pause') $('screen-hud').classList.add('active');
    this.refreshWallet();
  },
  refreshWallet() {
    document.querySelectorAll('[data-coins]').forEach(e => e.textContent = fmt(save.coins));
    document.querySelector('[data-action="mute"]').textContent = save.settings.mute ? '🔇' : '🔊';
  },

  menu() {
    Roam.stop();
    Race.active = false; this.paused = false;
    Sound.engine(false, 0, false, false);
    Menu.enter();
    $('best-line').textContent = `BEST DISTANCE ${fmt(save.bestDist)} m  ·  BEST SCORE ${fmt(save.bestScore)}`;
    this.show('menu');
  },
  maps() {
    $('map-list').innerHTML = Object.entries(TRACKS).map(([id, t]) => `<button class="card map-card" data-map="${id}">
      <img src="assets/ui/map_${id}.jpg" alt=""><strong>${t.name}</strong><p>${t.info}</p><span>${t.km.toFixed(1)} km · 2 LAPS</span></button>`).join('');
    this.show('maps');
  },
  modes() {
    $('night-progress').textContent = `${save.nightDone.length}/${NIGHT.length} challenges cleared`;
    if (Race.active) { Race.active = false; Menu.enter(); }
    this.show('modes');
  },
  levels(mode) {
    this.mode = mode;
    const list = mode === 'career' ? CAREER : NIGHT, done = mode === 'career' ? save.careerDone : save.nightDone;
    $('levels-title').textContent = mode === 'career' ? 'CAREER' : 'NIGHT CHALLENGE';
    $('level-list').innerHTML = '';
    list.forEach((l, i) => {
      const locked = mode === 'career' ? i > save.careerUnlocked : i > 0 && !save.nightDone.includes(i - 1);
      const b = document.createElement('button');
      b.className = 'card';
      b.disabled = locked;
      b.innerHTML = `<strong>${i + 1}. ${l.name}</strong><p>${l.desc}${l.dist ? ` ${fmt(l.dist)} m race.` : ''}</p>
        <span>${locked ? '🔒 LOCKED' : `${done.includes(i) ? '✔ CLEARED · ' : ''}Reward ${fmt(l.reward)} coins`}</span>`;
      b.addEventListener('click', () => this.startRace(mode, i));
      $('level-list').appendChild(b);
    });
    this.show('levels');
  },

  /* garage and car selection share one screen */
  garage(forRace = false) {
    if (Race.active) Race.active = false;
    Sound.engine(false, 0, false, false);
    this.paused = false;
    this.playFlow = forRace;
    this.preview = save.car;
    $('garage-title').textContent = forRace ? 'SELECT CAR' : 'GARAGE';
    Garage.show(this.preview);
    this.show('garage');
    this.refreshGarage();
  },
  refreshGarage() {
    const def = carById(this.preview), st = effectiveStats(def.id), owned = save.owned.includes(def.id);
    $('car-name').textContent = def.name;
    $('car-tag').textContent = def.tag;
    [['speed', st.speed], ['accel', st.accel], ['handling', st.handling], ['braking', st.braking]]
      .forEach(([k, v]) => $(`st-${k}`).style.width = `${Math.min(100, v / 1.15)}%`);
    const colors = $('color-list'); colors.innerHTML = '';
    const paintable = !def.model || (Garage.car && Garage.car.userData.paintable);
    const swatches = !paintable ? [] : def.model ? [null, ...COLORS] : COLORS;
    swatches.forEach(c => {
      const b = document.createElement('button');
      b.style.background = c || 'conic-gradient(#fff, #888, #222, #fff)'; b.setAttribute('aria-label', c ? `Paint ${c}` : 'Original paint');
      b.className = (colorOf(def.id) || '').toLowerCase() === (c || '').toLowerCase() ? 'on' : '';
      b.addEventListener('click', () => {
        Sound.click();
        if (c) save.colors[def.id] = c; else delete save.colors[def.id];
        persist();
        Garage.car.userData.paint.color.set(c); Garage.car.userData.glow.material.color.set(c || '#8fb8ff').multiplyScalar(1.4);
        Garage.car.userData.stripeMat.color.setHex(new THREE.Color(c || '#000').getHSL({}).l > .55 ? 0x15171c : 0xf2f2f0);
        delete this.thumbs[def.id];
        this.refreshGarage();
      });
      colors.appendChild(b);
    });
    const action = $('btn-car-action');
    action.disabled = !owned && save.coins < def.price;
    action.textContent = !owned ? `UNLOCK · ${fmt(def.price)}` : this.playFlow ? 'RACE ›' : save.car === def.id ? '✔ SELECTED' : 'SELECT';
    document.querySelector('#screen-garage [data-action="shop"]').disabled = !owned;
    const lights = $('neon-list'); lights.innerHTML = '';
    [null, '#00e5ff', '#ff2ea0', '#39ff14', '#ff304f', '#ffc400', '#8a2be2'].forEach(c => {
      const b = document.createElement('button');
      b.style.background = c || '#222';
      b.textContent = c ? '' : '✕';
      b.setAttribute('aria-label', c ? `Neon ${c}` : 'Neon off');
      b.className = (save.neon[def.id] || null) === c ? 'on' : '';
      b.addEventListener('click', () => {
        Sound.click();
        if (c) save.neon[def.id] = c; else delete save.neon[def.id];
        persist(); Garage.show(def.id); this.refreshGarage();
      });
      lights.appendChild(b);
    });
    const strip = $('car-strip'); strip.innerHTML = '';
    CARS.forEach(c => {
      const b = document.createElement('button'), has = save.owned.includes(c.id);
      b.className = `car-thumb${c.id === def.id ? ' on' : ''}${has ? '' : ' locked'}`;
      b.innerHTML = `<img src="${this.thumbnail(c.id)}" alt=""><span>${has ? '' : '🔒 '}${c.name}</span>`;
      b.addEventListener('click', () => {
        Sound.click();
        this.preview = c.id;
        if (has) { save.car = c.id; persist(); }
        Garage.show(c.id);
        this.refreshGarage();
      });
      strip.appendChild(b);
    });
    this.refreshWallet();
  },
  // render a small picture of each car with its current paint
  thumbnail(id) {
    if (this.thumbs[id]) return this.thumbs[id];
    const w = 320, h = 160;
    const scene = new THREE.Scene();
    scene.environment = GFX.environment(World.renderer, 'studio');
    scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x201030, 1.2));
    const car = buildCar(carById(id).shape, colorOf(id));
    setBraking(car, false);
    car.rotation.y = .85;
    scene.add(car);
    const cam = new THREE.PerspectiveCamera(30, w / h, .1, 50);
    cam.position.set(0, 2.1, -8); cam.lookAt(0, .55, 0);
    const target = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
    target.texture.encoding = THREE.sRGBEncoding;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x0d1730, 1);
    renderer.clear();
    renderer.render(scene, cam);
    const pixels = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
    renderer.setRenderTarget(null);
    target.dispose(); disposeObject(car);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(pixels.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(img, 0, 0);
    return (this.thumbs[id] = c.toDataURL());
  },
  carAction() {
    const def = carById(this.preview);
    if (!save.owned.includes(def.id)) {
      if (save.coins < def.price) return;
      save.coins -= def.price; save.owned.push(def.id); save.car = def.id; persist();
      Sound.fanfare(); this.refreshGarage();
    } else {
      save.car = def.id; persist();
      if (this.playFlow) this.modes(); else this.refreshGarage();
    }
  },

  shop() {
    if (!save.owned.includes(this.preview)) this.preview = save.car;
    if (this.screen === 'menu') { this.preview = save.car; Garage.show(this.preview); }
    const def = carById(this.preview), up = upgradesOf(def.id);
    $('shop-car').textContent = `Upgrading: ${def.name}`;
    const list = $('upgrade-list'); list.innerHTML = '';
    UPGRADES.forEach(u => {
      const lvl = up[u.id], max = lvl >= MAX_LEVEL, cost = upgradeCost(lvl);
      const el = document.createElement('div');
      el.className = 'card upgrade';
      el.innerHTML = `<strong>${u.name}</strong><img src="assets/ui/${u.img}.png" alt=""><p>${u.desc}</p>
        <div class="pips">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div>
        <p>Lv. ${lvl}</p>
        <button class="btn btn-gold" ${max || save.coins < cost ? 'disabled' : ''}>${max ? 'MAXED' : `<img src="assets/ui/coin.png" alt="coins">${fmt(cost)}`}</button>`;
      el.querySelector('img').addEventListener('error', e => e.target.style.visibility = 'hidden');
      el.querySelector('button').addEventListener('click', () => {
        if (max || save.coins < cost) return;
        save.coins -= cost; up[u.id]++; persist(); Sound.coin(); this.shop();
      });
      list.appendChild(el);
    });
    this.show('shop');
  },

  settings() {
    const s = save.settings;
    $('set-music').value = s.music; $('set-sfx').value = s.sfx;
    $('set-mute').checked = s.mute; $('set-auto').checked = s.auto; $('set-quality').value = s.quality; $('set-theme').value = s.theme; $('set-time').value = s.roamTime;
    this.settingsReturn = this.screen;
    this.show('settings');
  },

  /* ---- race flow ---- */
  startRace(mode, level = 0) {
    Roam.stop();
    this.mode = mode;
    this.paused = false;
    releaseInput();
    World.hero.intensity = 0;
    Race.start(mode, level);
    this.show('hud');
  },
  pause() {
    if (this.paused || !(Roam.active && this.screen === 'hud') && (!Race.active || (Race.state !== 'racing' && Race.state !== 'countdown'))) return;
    this.paused = true;
    releaseInput();
    Sound.engine(false, 0, false, false);
    this.show('pause');
  },
  resume() { this.paused = false; this.show('hud'); },
  hudSetup() {
    $('hud-pos-label').textContent = isRace(Race.mode) ? 'POS' : Race.mode === 'night' ? 'TIME' : 'BEST';
    $('hud-progress').style.visibility = Race.mode === 'endless' ? 'hidden' : 'visible';
    $('hud-message').classList.remove('show');
    $('countdown').textContent = '';
    this.hud();
  },
  hud() {
    const R = Race, kmh = R.speed * 3.6;
    $('hud-speed').textContent = Math.round(kmh);
    $('dial').style.strokeDasharray = `${clamp(kmh / 280, 0, 1) * 235.6} 314.2`;
    $('nitro-fill').style.width = `${R.nitro * 100}%`;
    const nb = document.querySelector('.ctl.nitro'); nb.style.setProperty('--n', R.nitro.toFixed(3)); nb.classList.toggle('ready', R.nitro > .98);
    $('hud-coins').textContent = fmt(R.coinCount);
    $('hud-score').textContent = fmt(R.score);
    $('hud-dist').textContent = `${fmt(R.dist)} m`;
    $('hud-lives').textContent = '♥'.repeat(Math.max(0, R.lives));
    let pos, objective = R.cfg.name, progress = 0;
    if (isRace(R.mode)) {
      pos = `${R.place}/${R.rivals.length + 1}`; progress = R.dist / R.cfg.dist;
      objective = R.cfg.laps ? `LAP ${R.lapNo}/${R.cfg.laps} · ${fmt(Math.max(0, R.cfg.dist - R.dist))} m to go` : `${R.cfg.name} · ${fmt(Math.max(0, R.cfg.dist - R.dist))} m to go`;
    } else if (R.mode === 'night') {
      pos = `${Math.ceil(R.timeLeft)}s`; progress = R.nightProgress() / R.cfg.goal;
      const unit = { dist: 'm', coins: 'coins', near: 'near misses' }[R.cfg.type];
      objective = `${fmt(Math.min(R.nightProgress(), R.cfg.goal))} / ${fmt(R.cfg.goal)} ${unit}`;
    } else pos = `${fmt(save.bestDist)} m`;
    $('hud-pos').textContent = pos;
    $('hud-objective').textContent = objective;
    $('hud-progress').firstElementChild.style.width = `${clamp(progress, 0, 1) * 100}%`;
  },
  countdown(v) { $('countdown').textContent = v; },
  message(text) {
    const el = $('hud-message');
    el.textContent = text;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  },
  flash() { const f = $('hit-flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); },
  results(win, reason, stats) {
    releaseInput();
    const html = stats.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
    if (win) {
      $('win-reason').textContent = reason; $('win-stats').innerHTML = html;
      const list = Race.mode === 'career' ? CAREER : Race.mode === 'night' ? NIGHT : [];
      document.querySelector('[data-action="next"]').style.display = !Roam.active && Race.level < list.length - 1 ? '' : 'none';
      Sound.fanfare(); this.show('victory');
    } else {
      $('over-title').textContent = Roam.active ? 'RACE OVER' : Race.mode === 'endless' ? 'GAME OVER' : Race.lives <= 0 ? 'WRECKED' : 'GAME OVER';
      $('over-reason').textContent = reason; $('over-stats').innerHTML = html;
      this.show('gameover');
    }
  },
};

const ACTIONS = {
  play: () => UI.garage(true),
  menu: () => UI.menu(),
  garage: () => UI.garage(false),
  modes: () => UI.modes(),
  shop: () => UI.shop(),
  settings: () => UI.settings(),
  'settings-back': () => UI.settingsReturn === 'pause' ? UI.show('pause') : UI.menu(),
  mute: () => { save.settings.mute = !save.settings.mute; persist(); Sound.volumes(); UI.refreshWallet(); },
  pause: () => UI.pause(),
  resume: () => UI.resume(),
  restart: () => Roam.active ? Roam.start() : UI.startRace(Race.mode, Race.level),
  next: () => UI.startRace(Race.mode, Race.level + 1),
  'quit-race': () => UI.menu(),
};

const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'brake', KeyS: 'brake', Space: 'nitro', ShiftLeft: 'drift', ShiftRight: 'drift', KeyX: 'drift' };
const applyTheme = () => document.body.classList.toggle('light', save.settings.theme === 'light');
function releaseInput() {
  Object.keys(input).forEach(k => input[k] = false);
  document.querySelectorAll('.ctl').forEach(b => b.classList.remove('pressed'));
}
function bindInput() {
  document.addEventListener('click', e => {
    const mode = e.target.closest('[data-mode]');
    const act = e.target.closest('[data-action]');
    const track = e.target.closest('[data-map]');
    if (e.target.closest('button')) { Sound.init(); Sound.click(); }
    if (mode) {
      if (mode.dataset.mode === 'mountain') UI.maps();
      else if (mode.dataset.mode === 'endless') UI.startRace(mode.dataset.mode);
      else UI.levels(mode.dataset.mode);
    } else if (track) Roam.choose(track.dataset.map);
    else if (act && !act.disabled) ACTIONS[act.dataset.action]();
  });
  $('btn-car-action').addEventListener('click', () => UI.carAction());

  addEventListener('keydown', e => {
    Sound.init();
    if (e.code === 'Escape' && !e.repeat) {
      if (UI.screen === 'hud') UI.pause();
      else if (UI.screen === 'pause') UI.resume();
      else if (UI.screen === 'settings') ACTIONS['settings-back']();
      else if (UI.screen === 'maps') UI.modes();
      else if (['garage', 'modes'].includes(UI.screen)) UI.menu();
      return;
    }
    const k = KEYMAP[e.code];
    if (k && UI.screen === 'hud') { input[k] = true; e.preventDefault(); }
  });
  const tools = {
    horn: () => Sound.horn(),
  };
  document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => { if (!UI.paused) tools[b.dataset.tool](); b.blur(); }));
  addEventListener('keydown', e => {
    const t = { KeyH: 'horn' }[e.code];
    if (t && !e.repeat && UI.screen === 'hud' && (Roam.active || t === 'horn')) tools[t]();
  });
  addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) input[k] = false; });

  // multi-touch driving buttons via pointer events
  document.querySelectorAll('.ctl').forEach(btn => {
    const key = btn.dataset.key, pointers = new Set();
    const release = e => {
      pointers.delete(e.pointerId);
      if (!pointers.size) { input[key] = false; btn.classList.remove('pressed'); }
    };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); Sound.init();
      pointers.add(e.pointerId);
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
      input[key] = true; btn.classList.add('pressed');
      if (navigator.vibrate) try { navigator.vibrate(key === 'nitro' ? 25 : 10); } catch (err) { /* ignore */ }
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => btn.addEventListener(t, release));
  });
  document.addEventListener('contextmenu', e => e.preventDefault());

  // drag to rotate the garage car
  let lastX = null;
  const zone = $('drag-zone');
  zone.addEventListener('pointerdown', e => { lastX = e.clientX; zone.setPointerCapture(e.pointerId); });
  zone.addEventListener('pointermove', e => {
    if (lastX === null) return;
    const dx = e.clientX - lastX; lastX = e.clientX;
    Garage.angle += dx * .01; Garage.velocity = dx * .35;
  });
  ['pointerup', 'pointercancel'].forEach(t => zone.addEventListener(t, () => lastX = null));

  const s = save.settings;
  const change = (id, fn) => $(id).addEventListener('input', e => { fn(e.target); persist(); Sound.init(); Sound.volumes(); });
  change('set-music', t => s.music = +t.value);
  change('set-sfx', t => s.sfx = +t.value);
  change('set-mute', t => s.mute = t.checked);
  change('set-auto', t => s.auto = t.checked);
  change('set-quality', t => { s.quality = t.value; resize(); });
  change('set-theme', t => { s.theme = t.value; applyTheme(); });
  change('set-time', t => {
    s.roamTime = t.value;
    if (Roam.active) Roam.light(); else if (Race.active) Race.light(); else Menu.enter();
  });
  // two-step reset so progress is never lost by one stray tap
  let armed = 0;
  $('btn-reset').addEventListener('click', e => {
    if (!armed) {
      e.target.textContent = 'TAP AGAIN TO ERASE';
      armed = setTimeout(() => { armed = 0; e.target.textContent = 'RESET PROGRESS'; }, 3000);
      return;
    }
    clearTimeout(armed); armed = 0; e.target.textContent = 'RESET PROGRESS';
    save = defaultSave(); persist(); UI.thumbs = {}; UI.preview = save.car;
    Sound.volumes(); resize(); applyTheme(); Garage.show(save.car); UI.menu();
  });

  addEventListener('blur', () => { releaseInput(); UI.pause(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { UI.pause(); if (Sound.ctx) Sound.ctx.suspend(); }
    else if (Sound.ctx) Sound.ctx.resume();
  });
  addEventListener('resize', resize);
}

/* ---------- car racing (mountain.js) ---------- */
// every circuit of the CAR RACING mode; all but the first come from imported models in assets/maps/
const TRACKS = {
  alpine: { name: 'ALPINE CITY CIRCUIT', info: 'Mountains, tunnel, bridge and a rain-wet city.', km: 4.0 },
  fjord: { name: 'FROZEN FJORD PASS', info: 'Snow road with tight switchbacks and a big climb.', km: 2.5,
    theme: { decor: 'snow', stands: true, sheen: .42, mist: .3, sky: ['#24497c', '#4f7db0', '#9cbbd8', '#dfe9f3', '#d2dce7'], haze: 0xd3deea, near: 140, far: 720, floor: 0xd5dde8, tint: .8, shoulder: 0xc3ccd6, frost: true, snowLine: 45, peaks: [0x4a5a66, 0x76818f, 0xaab4c2], pineSize: [6, 13] } },
  lake: { name: 'LAKESIDE GRAND PRIX', info: 'A real circuit by the water, with a crossover loop.', km: 2.9,
    theme: { decor: 'lake', stands: true, sheen: .42, mist: .26, sky: ['#1d5296', '#4b86c4', '#9cc3e2', '#e2ecf0', '#c2d1d8'], floor: 0x56683a, oaks: 3, patch: 0x8d8a52, oakSize: [5, 9], pineSize: [6, 11] } },
  desert: { name: 'DESERT SPEEDWAY', info: 'Long, fast and dusty, with blind crests.', km: 4.2,
    theme: { decor: 'desert', sheen: .28, mist: .2, sky: ['#1f5598', '#4f8cc6', '#a3c4df', '#f0e2c6', '#ddcfb3'], haze: 0xe0d2b7, near: 220, far: 880, floor: 0xab8f64, shoulder: 0xa2875e, patch: 0xb0764a, snowLine: 999, peaks: [0x7d6444, 0x9c7c58, 0x8a6a50], oaks: 1, oakSize: [2.5, 4.5], leaf: 0x7d7a44 } },
};
const trackMaps = {};
async function loadPhotos() {
  if (window.REAL_IMG) return;
  const list = await Promise.all(Object.entries(window.REAL_TEX || {}).map(([name, url]) => new Promise(resolve => {
    const img = new Image(); img.onload = () => resolve([name, img]); img.onerror = () => resolve([name, null]); img.src = url;
  })));
  window.REAL_IMG = Object.fromEntries(list.filter(e => e[1]));
}
async function loadTrackMap(id) {
  await loadPhotos();
  if (id === 'alpine' || trackMaps[id]) return true;
  await loadScript(`assets/maps/${id}.js`);
  const data = (window.TRACK_MAPS || {})[id];
  if (!data) return false;
  const textures = await Promise.all(data.images.map(url => new Promise(resolve => {
    new THREE.TextureLoader().load(url, t => {
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; resolve(t);
    }, undefined, () => resolve(null));
  })));
  trackMaps[id] = { ...data, textures };
  delete window.TRACK_MAPS[id];
  return true;
}
let roam = null;
const worlds = {};
const Roam = {
  get active() { return !!roam && roam.active; },
  setStage(on) {
    World.chunks.forEach(c => { c.visible = !on; });
    World.road.visible = !on; World.ground.visible = !on;
    if (on) { World.bridge.visible = World.tunnel.visible = World.rain.visible = false; }
    Object.assign(World.key.shadow.camera, on ? { left: -34, right: 34, top: 34, bottom: -34 } : { left: -16, right: 16, top: 30, bottom: -50 });
    World.key.shadow.camera.updateProjectionMatrix();
    $('screen-hud').classList.toggle('roam', on);
    $('screen-hud').classList.toggle('mountain', on && this.kind === 'mountain');
    World.sky.visible = World.cap.visible = !(on && this.kind === 'mountain');
    if (!on) { World.sky.position.x = World.sky.position.z = World.cap.position.x = World.cap.position.z = 0; dust.points.position.set(0, 0, 0); dust.points.rotation.y = 0; }
  },
  kind: 'mountain',
  mapId: 'alpine',
  loading: false,
  async choose(id) {
    if (this.loading) return;
    this.loading = true;
    const card = document.querySelector(`[data-map="${id}"] span`), label = card && card.textContent;
    if (card) card.textContent = 'LOADING…';
    await new Promise(r => setTimeout(r, 60));
    const ok = await loadTrackMap(id).catch(() => false);
    if (card) card.textContent = label;
    this.loading = false;
    if (!ok) { UI.message('MAP COULD NOT LOAD'); return; }
    if (UI.screen !== 'maps') return;          // left the screen while it was loading
    this.mapId = id;
    this.start('mountain');
  },
  start(kind = this.kind) {
    this.stop();
    this.kind = kind;
    Race.clear(); Race.active = false; Race.beam.visible = false; Race.streaks.lines.visible = false;
    if (Race.car) Race.car.visible = false;
    if (Menu.car) Menu.car.visible = false;
    UI.paused = false; releaseInput(); World.hero.intensity = 0; World.rimA.intensity = World.rimB.intensity = 0;
    const ctx = { World, TEX, input, rand, pick, clamp, damp, fmt, mergeGeometries, canvasTex, buildCar, buildTrafficCar, setBraking, disposeObject, plantTrees, makeFlame, makeParticles, glowSprite, skids, Sound, neon, carId: () => save.car, view: () => save.settings.cam,
      hud: (text, hp) => { $('mission-text').textContent = text; $('mission-text').hidden = !text; $('hp-fill').style.width = `${hp}%`; $('hp-fill').style.background = hp > 50 ? '#39e07a' : hp > 25 ? '#ffc400' : '#ff304f'; },
      message: t => UI.message(t),
      earn: n => { save.coins += n; persist(); },
      night: isNight, countdown: v => UI.countdown(v),
      map: trackMaps[this.mapId], theme: TRACKS[this.mapId].theme,
      field: () => CARS.filter(c => c.id !== save.car).map((def, i) => ({ def, color: def.model ? def.color : COLORS[(i + 1) % COLORS.length] })),
      finish: (win, reason, stats) => UI.results(win, reason, stats) };
    roam = worlds[this.mapId] || (worlds[this.mapId] = window.makeMountain(ctx));
    const st = effectiveStats(save.car);
    skids.clear();
    this.setStage(true);
    this.light();
    Sound.init(); Sound.voice(save.car);
    roam.start(carById(save.car), colorOf(save.car), kind === 'mountain'
      ? { top: (180 + st.speed * .2) / 3.6, accel: 10 + st.accel * .14, brake: 30 + st.braking * .4, boost: 1.25 }
      : { top: 38 + st.speed * .55, accel: 12 + st.accel * .19, brake: 26 + st.braking * .25, boost: 1.45 });
    camera.clearViewOffset();
    $('countdown').textContent = ''; $('hud-message').classList.remove('show');
    UI.show('hud');
    UI.message(kind === 'mountain' ? `${TRACKS[this.mapId].name} · 2 LAPS` : 'OPEN WORLD · DRIVE ANYWHERE');
  },
  // day or night lighting for free roam (no rain: that stays in Night Challenge)
  light() {
    if (this.kind === 'mountain') { if (roam) roam.light(); return; }
    const night = save.settings.roamTime === 'night';
    World.theme(night ? 0x070a1c : 0x1a1450, night, 'day');
    World.rain.visible = false; World.rimA.intensity = World.rimB.intensity = 0; World.hero.intensity = 0;
    if (roam && roam.active && roam.wet) roam.wet();
  },
  stop() { if (this.active) { roam.stop(); skids.clear(); this.setStage(false); } },
  frame(dt, aspect) {
    if (!UI.paused) {
      roam.update(dt, save.settings.auto);
      roam.camera(camera, dt, aspect);
      World.sky.position.x = World.cap.position.x = roam.x; World.sky.position.z = World.cap.position.z = roam.z;
      dust.points.position.set(roam.x, roam.y || 0, roam.z); dust.points.rotation.y = roam.h;
      if (UI.screen === 'hud') {
        const kmh = Math.abs(roam.speed) * 3.6;
        $('hud-speed').textContent = Math.round(kmh);
        $('dial').style.strokeDasharray = `${clamp(kmh / 280, 0, 1) * 235.6} 314.2`;
        $('nitro-fill').style.width = `${roam.nitro * 100}%`;
        document.querySelector('.ctl.nitro').style.setProperty('--n', roam.nitro.toFixed(3));
        $('hud-coins').textContent = fmt(roam.coins);
        roam.map($('minimap'));
      }
    }
    return roam;
  },
};

/* ---------- 10. MAIN MENU SCENE & LOOP ---------- */
const Menu = {
  t: 0, dist: 0,
  enter() {
    Race.clear();
    Race.active = false;
    Race.beam.visible = false;
    Race.streaks.lines.visible = false;
    if (Race.car) Race.car.visible = false;
    World.reset();
    World.theme(0x1a1450, isNight(), 'day');
    World.rain.visible = false;
    World.update(0, 0);
    World.hero.intensity = 1.1;
    if (this.car) { World.scene.remove(this.car); disposeObject(this.car); }
    this.car = buildCar(carById(save.car).shape, colorOf(save.car));
    setBraking(this.car, false);
    neon(this.car, save.car);
    this.car.position.set(0, 0, -4);
    this.car.rotation.y = .12;
    World.scene.add(this.car);
  },
  // slow cinematic orbit around the hero car
  update(dt, cam, aspect) {
    this.t += dt;
    const portrait = aspect < .9;
    const a = Math.PI + .55 + Math.sin(this.t * .17) * .55;
    const r = portrait ? 11.5 : 6.7 + Math.sin(this.t * .11) * .7;
    cam.fov = portrait ? 52 : 44;
    cam.position.set(Math.sin(a) * r, 1.35 + Math.sin(this.t * .23) * .35, -4 + Math.cos(a) * r);
    cam.lookAt(0, .7, -4);
    const w = 1000 * aspect, h = 1000;
    // keep the car clear of the buttons
    cam.setViewOffset(w, h, portrait ? 0 : w * .12, portrait ? h * .08 : -h * .04, w, h);
    cam.updateProjectionMatrix();
    World.rimA.position.set(-4, 2.2, -5);
    World.rimB.position.set(4, 2.2, -3);
  },
};

const COARSE = window.matchMedia('(pointer: coarse)').matches;
let renderer, camera, dust, last = 0, slowFrames = 0, autoScale = 1;
function resize() {
  const high = save.settings.quality === 'high';
  // pixel budget: sharp on phones with huge screens, without MSAA on high-density displays
  const budget = COARSE ? 1.5e6 : high ? 3.2e6 : 1.2e6;
  const ratio = Math.min(devicePixelRatio || 1, high ? 2 : 1.25, Math.sqrt(budget / (innerWidth * innerHeight))) * autoScale;
  Post.msaa = !COARSE && ratio < 1.4;
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  Post.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio), save.settings.quality);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000 || .016;
  last = now;
  const dt = Math.min(raw, .05), aspect = innerWidth / innerHeight;

  // lower the render resolution if the device cannot keep up
  slowFrames = raw > 1 / 28 && raw < .5 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
  if (slowFrames > 120 && autoScale > .8) { autoScale -= .1; slowFrames = 0; resize(); }

  const bl = sharedCarMats().blur;
  bl.opacity = Race.active && !UI.paused ? clamp((Race.speed - 26) / 60, 0, .62) : 0;
  World.key.castShadow = save.settings.quality === 'high';
  const focus = Roam.active ? roam.car : Race.active ? Race.car : Menu.car;
  if (focus) {
    const fx = focus.position.x, fz = focus.position.z;
    const so = World.sunOffset || [-14, 17, 12]; const fy = Roam.active ? focus.position.y : 0;
    World.key.position.set(fx + so[0], fy + so[1], fz + so[2] + 8); World.key.target.position.set(fx, fy, fz - 8);
  }
  let scene = World.scene, cam = camera, motion = 0;
  const inGarage = UI.screen === 'garage' || UI.screen === 'shop';
  if (inGarage) {
    Garage.update(dt, aspect);
    scene = Garage.scene; cam = Garage.camera;
  } else if (Roam.active) {
    if (Menu.car) Menu.car.visible = false;
    Roam.frame(dt, aspect);
    motion = COARSE ? 0 : roam.boost ? .6 : Roam.kind === 'mountain' ? clamp((roam.speed - 40) / 90, 0, .25) : 0;
  } else if (Race.active) {
    if (Menu.car) Menu.car.visible = false;
    Race.car.visible = true; Race.beam.visible = true;
    if (!UI.paused) {
      Race.update(dt);
      camera.clearViewOffset();
      Race.updateCamera(camera, dt, aspect);
      if (UI.screen === 'hud') UI.hud();
    }
    motion = COARSE ? 0 : Race.nitroOn ? .7 : clamp((Race.speed - 55) / 90, 0, .25);
  } else {
    if (Menu.car) Menu.car.visible = true;
    Menu.update(dt, camera, aspect);
  }
  $('speed-lines').classList.toggle('on', Race.active && Race.nitroOn && !UI.paused);
  const high = save.settings.quality === 'high';
  dust.points.visible = high && !World.night && !(Roam.active && Roam.kind === 'mountain') && !(Race.active && World.inTunnel(Race.dist));
  if (!UI.paused) dust.update(dt, Race.active ? Race.speed : Roam.active ? Math.max(0, roam.speed) : 0);
  World.mat.reflect.opacity = high ? .15 : .34;
  // planar reflection: strong on the wet night road, faint sheen by day
  const sheen = !inGarage && high ? (Roam.active ? (World.night ? 1.2 : .26) : World.night ? 1.1 : .7) : 0;
  const wet = Roam.active ? roam.mirror() : null;
  GFX.frame(World.scene, cam, World.night, !inGarage && save.settings.quality === 'high' && !World.rain.visible && !(Race.active && World.inTunnel(Race.dist)));
  GFX.reflect(renderer, World.scene, cam, [World.road, World.ground, World.rain, dust.points, Race.beam, GFX.clouds, ...(wet ? wet.hidden : [])], wet && wet.off ? 0 : sheen, wet);
  Post.render(scene, cam, motion, save.settings.quality, inGarage ? GFX.GRADES.garage : World.grade);
}

async function boot() {
  const progress = (p, text) => { $('load-fill').style.width = `${p}%`; $('load-text').textContent = text; };
  const nextPaint = () => new Promise(r => setTimeout(r, 30));
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('game-canvas'), powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  } catch (e) {
    progress(100, 'WebGL is not available. Try another browser or enable hardware acceleration.');
    return;
  }
  camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .1, 900);
  progress(5, 'Loading textures…');
  await loadTextures(p => progress(5 + p * 30, 'Loading textures…'));
  progress(35, 'Planting trees…');
  try { await loadTrees(); } catch (e) { console.warn('trees failed', e); }
  const models = [...CARS.filter(c => c.model), { id: 'traffic', name: 'traffic' }];
  for (let i = 0; i < models.length; i++) {
    progress(35 + i / models.length * 20, `Loading ${models[i].name}…`);
    try { await loadCarModel(models[i].id); } catch (e) { console.warn('car model failed', models[i].id, e); }
  }
  progress(55, 'Building the city…'); await nextPaint();
  World.build(renderer);
  progress(72, 'Tuning engines…'); await nextPaint();
  Race.init();
  Garage.build();
  progress(88, 'Polishing paint…'); await nextPaint();
  save.owned = CARS.map(c => c.id);             // every car is free
  if (!save.owned.includes(save.car)) save.car = 'c4s';
  Post.init(renderer);
  dust = GFX.motes(); World.scene.add(dust.points);
  skids = makeSkids(); World.scene.add(skids.mesh);
  applyTheme();
  bindInput();
  resize();
  Garage.show(save.car);
  progress(100, 'Ready');
  UI.menu();
  requestAnimationFrame(frame);
  // handle used for automated testing and debugging
  window.StreetRush = { Race, UI, World, Garage, Roam, get roam() { return roam; }, input, get save() { return save; } };
}
canvasContextGuard();
function canvasContextGuard() {
  $('game-canvas').addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
}
boot();
})();
