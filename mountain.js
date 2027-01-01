/* STREET RUSH — Mountain Pass: a sunset hill-climb race on a winding, rising and falling road. */
'use strict';
window.makeMountain = function (k) {
  const { World, input, rand, pick, clamp, damp, fmt, mergeGeometries, canvasTex, buildCar, setBraking, disposeObject, plantTrees, makeFlame, makeParticles, glowSprite, Sound } = k;
  // with k.map the circuit and scenery come from an imported track (assets/maps/*.js)
  const map = k.map || null, theme = k.theme || {};
  const HALF = map ? Math.max(11.5, map.half + 1.5) : 11.5, STEP = 4, LIMIT = HALF - 1.3;   // four lanes
  const coarse = matchMedia('(pointer: coarse)').matches;

  /* ---------- the circuit: [length m, turn degrees (+ right), climb m, feature] — the turns add to 360 and the climbs to 0 ---------- */
  const ROUTE = [
    [220, 0, 0], [90, 40, 2], [100, -80, 3], [90, 40, 3], [120, 0, 4], [130, 90, 2], [80, 0, 1],
    [190, 0, 0, 'bridge'], [90, 0, 0], [80, -25, 0], [110, 50, 0], [80, -25, 0],
    [220, 30, 0, 'tunnel'], [130, 60, 0],
    // down through the switchbacks
    [80, 0, -1], [90, 90, -2], [110, 0, -2], [110, -180, -2], [110, 0, -3], [90, 90, -2], [300, 0, -2], [130, 90, -1],
    // city, then home
    [160, 0, 0, 'town'], [90, 28, 0, 'town'], [110, -28, 0, 'town'], [300, 0, 0, 'town'], [130, 90, 0], [120, 0, 0],
  ];
  const pts = [];
  if (map) {
    const n = map.pts.length / 3, v = i => map.pts.slice((((i % n) + n) % n) * 3, (((i % n) + n) % n) * 3 + 3);
    let last = 0;
    const raw = [];
    for (let i = 0; i <= n; i++) {
      const a = v(i - 1), p = v(i), b = v(i + 1);
      let h = Math.atan2(b[0] - a[0], -(b[2] - a[2]));
      if (i) h -= Math.PI * 2 * Math.round((h - last) / (Math.PI * 2));
      last = h;
      raw.push({ x: p[0], y: p[1], z: p[2], h, g: (b[1] - a[1]) / (STEP * 2), tag: undefined });
    }
    raw.forEach((p, i) => {
      let kk = 0;
      for (let j = -3; j <= 3; j++) { const m = (((i + j) % n) + n) % n; let d = raw[m + 1].h - raw[m].h; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); kk += d; }
      pts.push(Object.assign(p, { k: kk / 7 / STEP }));
    });
  } else {
    // two straights that point different ways (south and west) are stretched until the loop meets itself
    const SOUTH = 20, WEST = ROUTE.length - 3;
    const trace = () => {
      const raw = [];
      ROUTE.forEach(([len, turn, climb, tag]) => {
        const n = Math.round(len / STEP);
        for (let i = 0; i < n; i++) raw.push({ k: turn * Math.PI / 180 / (n * STEP), g: climb / (n * STEP), tag });
      });
      while (raw.length % 4) raw.push({ ...raw[raw.length - 1] });     // lane dashes meet cleanly at the line
      const N = raw.length, out = [];
      let x = 0, y = 0, z = 0, h = 0;
      for (let i = 0; i <= N; i++) {
        let kk = 0, g = 0;
        for (let j = -3; j <= 3; j++) { const o = raw[(i + j + N) % N]; kk += o.k; g += o.g; }
        kk /= 7; g /= 7;
        out.push({ x, y, z, h, k: kk, g, tag: raw[i % N].tag });
        h += kk * STEP; x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP; y += g * STEP;
      }
      return out;
    };
    for (let pass = 0; pass < 3; pass++) {
      const e = trace().pop();
      ROUTE[SOUTH][0] -= e.z; ROUTE[WEST][0] += e.x;          // heading south gains +z, heading west gains -x
    }
    const out = trace(), e = out[out.length - 1], N = out.length - 1;
    out.forEach((p, i) => { p.x -= e.x * i / N; p.y -= e.y * i / N; p.z -= e.z * i / N; pts.push(p); });
  }
  const LENGTH = (pts.length - 1) * STEP, START = 60, LAPS = 2, LINE = START + 8, FINISH = LINE + LAPS * LENGTH;
  const TURN = pts[pts.length - 1].h - pts[0].h;          // heading gained in one lap
  /** shortest way round the loop between two distances */
  const wrap = d => d - LENGTH * Math.round(d / LENGTH);

  /** position and direction at distance s */
  const at = s => {
    const lap = Math.floor(s / LENGTH), u = clamp((s - lap * LENGTH) / STEP, 0, pts.length - 1.001), i = u | 0, f = u - i, a = pts[i], b = pts[i + 1];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, h: a.h + (b.h - a.h) * f + lap * TURN, k: a.k + (b.k - a.k) * f, g: a.g, tag: a.tag };
  };
  const side = (p, o) => ({ x: p.x + Math.cos(p.h) * o, z: p.z + Math.sin(p.h) * o });

  /* ---------- terrain heights ---------- */
  const noise = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    const r = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    return (r(xi, zi) * (1 - u) + r(xi + 1, zi) * u) * (1 - v) + (r(xi, zi + 1) * (1 - u) + r(xi + 1, zi + 1) * u) * v;
  };
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const CELL = 6, PAD = 190;
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
  const X0 = Math.min(...xs) - PAD, X1 = Math.max(...xs) + PAD, Z0 = Math.min(...zs) - PAD, Z1 = Math.max(...zs) + PAD;
  const NX = Math.ceil((X1 - X0) / CELL) + 1, NZ = Math.ceil((Z1 - Z0) / CELL) + 1;
  let heights = null, dists = null;
  const bridgePts = pts.filter(p => p.tag === 'bridge');
  const riverY = map ? -1e4 : bridgePts[0].y - 26, bridgeMid = map ? null : bridgePts[bridgePts.length >> 1];

  const BIN = 90, bins = new Map();
  pts.forEach((p, i) => { if (i % 2) return; const key = `${Math.floor(p.x / BIN)},${Math.floor(p.z / BIN)}`; if (!bins.has(key)) bins.set(key, []); bins.get(key).push(p); });
  const around = (x, z, reach, fn) => {
    const bx = Math.floor(x / BIN), bz = Math.floor(z / BIN);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) { const list = bins.get(`${bx + i},${bz + j}`); if (list) list.forEach(fn); }
  };
  /** distance from a spot to the middle of the nearest piece of road */
  const roadDist = (x, z) => { let best = 4e4; around(x, z, 2, p => { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < best) best = q; }); return Math.sqrt(best); };

  function computeHeights() {
    heights = new Float32Array(NX * NZ); dists = new Float32Array(NX * NZ);
    // the general lie of the land changes slowly, so it is worked out on a much wider grid
    const far = pts.filter((p, i) => i % 6 === 0), GAP = 4, BX = Math.ceil(NX / GAP) + 2, BZ = Math.ceil(NZ / GAP) + 2, broad = new Float32Array(BX * BZ);
    for (let j = 0; j < BZ; j++) for (let i = 0; i < BX; i++) {
      const x = X0 + i * GAP * CELL, z = Z0 + j * GAP * CELL;
      let sum = 0, weight = 0;
      for (const p of far) { const q = (p.x - x) ** 2 + (p.z - z) ** 2, w = 1 / (q * q + 1e4); sum += p.y * w; weight += w; }
      broad[j * BX + i] = sum / weight;
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = X0 + i * CELL, z = Z0 + j * CELL;
      let d2 = 4e4, cap = 1e9, tunnel = 1e12, ty = 0, town = 1e12, flat = 0;
      around(x, z, 2, p => {
        const q = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (q < d2) d2 = q;
        if (p.tag === 'tunnel' && q < tunnel) { tunnel = q; ty = p.y; }
        if (p.tag === 'town' && q < town) { town = q; flat = p.y; }
        if (q < 22 * 22 && p.tag !== 'bridge') cap = Math.min(cap, p.y);
      });
      const u = i / GAP, v = j / GAP, a = u | 0, b = v | 0, fu = u - a, fv = v - b, at4 = (m, n) => broad[(b + n) * BX + a + m];
      const d = Math.sqrt(d2), base = (at4(0, 0) * (1 - fu) + at4(1, 0) * fu) * (1 - fv) + (at4(0, 1) * (1 - fu) + at4(1, 1) * fu) * fv;
      const crest = 1 - Math.abs(noise(x / 75 + 3, z / 75) * 2 - 1);
      const ridge = noise(x / 90, z / 90) * .4 + crest * crest * .35 + noise(x / 31, z / 31) * .18 + noise(x / 13, z / 13) * .07;
      let y = base - .8 + smooth(18, 110, d) * (ridge * 70 - 20) + smooth(120, 190, d) * 26;
      // ridged noise carves spurs and gullies into the far slopes
      let spur = 0;
      for (let o = 0, f = 1 / 110, amp = 1; o < 4; o++, f *= 2.1, amp *= .5) { const r = 1 - Math.abs(noise(x * f + o * 7.3, z * f + o * 3.1) * 2 - 1); spur += r * r * amp; }
      y += smooth(45, 140, d) * (spur - .9) * 24;
      const t = Math.sqrt(tunnel);
      if (t < 75) y = Math.max(y, ty - 1 + 20 * smooth(12.5, 23.5, t) * (1 - smooth(45, 75, t)) + ridge * 6);
      // the city sits on level ground
      const level = 1 - smooth(55, 110, Math.sqrt(town));
      y = y * (1 - level) + (flat - .8) * level;
      // the gorge under the bridge
      const along = Math.abs((x - bridgeMid.x) * Math.sin(bridgeMid.h) - (z - bridgeMid.z) * Math.cos(bridgeMid.h));
      const gorge = 1 - smooth(48, 84, along);
      if (gorge > 0 && Math.hypot(x - bridgeMid.x, z - bridgeMid.z) < 210) y = y * (1 - gorge) + (riverY - 2 + ridge * 4) * gorge;
      if (cap < 1e9) y = Math.min(y, cap - .7);
      heights[j * NX + i] = y; dists[j * NX + i] = d;
    }
  }
  const ground = (x, z) => {
    const u = clamp((x - X0) / CELL, 0, NX - 1.001), v = clamp((z - Z0) / CELL, 0, NZ - 1.001), i = u | 0, j = v | 0, fx = u - i, fz = v - j;
    const h = (a, b) => heights[(j + b) * NX + i + a];
    return (h(0, 0) * (1 - fx) + h(1, 0) * fx) * (1 - fz) + (h(0, 1) * (1 - fx) + h(1, 1) * fx) * fz;
  };

  /* ---------- lakes: shallow bowls pressed into the land beside the road ---------- */
  const lakes = [];
  const inLake = (x, z, pad = 0) => lakes.some(l => Math.hypot(x - l.x, z - l.z) < l.r + 6 + pad);
  function carveLakes() {
    for (let i = 40; i < pts.length - 40 && lakes.length < 6; i += 6) {
      const p = pts[i];
      if (p.tag || lakes.some(l => Math.abs(l.i - i) < 130)) continue;
      for (const sd of [1, -1]) {
        const r = 32, q = side(p, sd * 60);
        const d = dists[clamp(Math.round((q.z - Z0) / CELL), 0, NZ - 1) * NX + clamp(Math.round((q.x - X0) / CELL), 0, NX - 1)];
        if (d < r + 20 || Math.hypot(q.x - bridgeMid.x, q.z - bridgeMid.z) < 250) continue;
        const level = p.y - 2.4, OUT = r + 18;
        lakes.push({ i, x: q.x, z: q.z, r, level });
        const i0 = Math.max(0, Math.floor((q.x - OUT - X0) / CELL)), i1 = Math.min(NX - 1, Math.ceil((q.x + OUT - X0) / CELL));
        const j0 = Math.max(0, Math.floor((q.z - OUT - Z0) / CELL)), j1 = Math.min(NZ - 1, Math.ceil((q.z + OUT - Z0) / CELL));
        for (let b = j0; b <= j1; b++) for (let a = i0; a <= i1; a++) {
          const k = b * NX + a, away = Math.hypot(X0 + a * CELL - q.x, Z0 + b * CELL - q.z);
          if (away > OUT || dists[k] < 20) continue;
          const shore = away < r ? level - 2.4 : level + .9;
          const h = away < r + 9 ? shore : shore + (heights[k] - shore) * smooth(r + 9, OUT, away);
          heights[k] = h;
        }
        break;
      }
    }
  }
  function buildLakes() {
    lakes.forEach(l => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(l.r + 4, 48).rotateX(-Math.PI / 2), GFX.water);
      m.position.set(l.x, l.level, l.z); root.add(m);
    });
  }

  /* ---------- scenery ---------- */
  let built = false, root, terrainMat, crown = [], sky, ranges, chunks = [], nightOnly = [], undergrowth = [], railNeon = [], arches = [], paneMat, wetSpan = [0, 0], neonMats = [], lampGlow, lightPools, pads = [], padMat, wheel, mills = [], anims = [], water, smoke, sparks, textures = {}, edgeGlow = [];
  const cloudAmount = { value: 1 }, cloudDrift = { value: 0 };

  const tex = (w, h, draw, repeat) => {
    const t = canvasTex(w, h, draw);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const speckle = (g, w, h, base, colours, n, size) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.fillStyle = colours[i % colours.length]; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * size, 1 + Math.random() * size); }
  };

  // tileable layered noise, used to paint ground, rock and clouds
  const wrapNoise = (x, y, px, py) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const r = (a, b) => { const s = Math.sin(((a % px) + px) % px * 127.1 + ((b % py) + py) % py * 311.7) * 43758.5453; return s - Math.floor(s); };
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return (r(xi, yi) * (1 - u) + r(xi + 1, yi) * u) * (1 - v) + (r(xi, yi + 1) * (1 - u) + r(xi + 1, yi + 1) * u) * v;
  };
  const fbm = (x, y, px, py, oct) => { let a = .5, sum = 0; for (let i = 0, f = 1; i < oct; i++, f *= 2, a *= .5) sum += a * wrapNoise(x * f, y * f, px * f, py * f); return sum / (1 - a * 2); };
  const paintNoise = (size, shade) => tex(size, size, g => {
    const img = g.createImageData(size, size), d = img.data;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const c = shade(x / size, y / size), i = (y * size + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, true);
  // a photograph as a tiling texture; falls back to the painted one if it did not load
  const photo = (name, size, fallback) => {
    const img = (window.REAL_IMG || {})[name];
    return img ? tex(size, size, g => g.drawImage(img, 0, 0, size, size), true) : fallback();
  };
  // a box with rounded, chamfered edges that catch the light; thin slats stay plain
  const bevel = (w, h, d) => {
    const small = Math.min(w, h, d);
    if (small < .22) return new THREE.BoxGeometry(w, h, d);
    const r = Math.min(.16, small * .16), geo = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = geo.attributes.position, n = geo.attributes.normal;
    const half = [w / 2, h / 2, d / 2], v = [0, 0, 0], off = [0, 0, 0];
    for (let i = 0; i < p.count; i++) {
      v[0] = p.getX(i); v[1] = p.getY(i); v[2] = p.getZ(i);
      for (let k = 0; k < 3; k++) {
        if (Math.abs(v[k]) < half[k] - 1e-4) v[k] = Math.sign(v[k]) * (half[k] - r);      // inner grid lines move out to the start of the curve
        const inner = clamp(v[k], -(half[k] - r), half[k] - r); off[k] = v[k] - inner; v[k] = inner;
      }
      const len = Math.hypot(...off) || 1;
      p.setXYZ(i, v[0] + off[0] / len * r, v[1] + off[1] / len * r, v[2] + off[2] / len * r);
      n.setXYZ(i, off[0] / len, off[1] / len, off[2] / len);
    }
    return geo;
  };
  const blend = (a, b, t) => { t = clamp(t, 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

  // a flat strip that follows the road between two sideways offsets
  function ribbon(from, to, a, b, ya, yb, mat, vScale) {
    const pos = [], uv = [], idx = [];
    for (let i = from, n = 0; i <= to; i++, n++) {
      const p = pts[i], l = side(p, a), r = side(p, b);
      pos.push(l.x, p.y + ya, l.z, r.x, p.y + yb, r.z);
      uv.push(0, i * STEP / vScale, 1, i * STEP / vScale);
      if (n) { const v = n * 2; idx.push(v - 2, v - 1, v, v - 1, v + 1, v); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = !!mat.isMeshStandardMaterial;
    return m;
  }
  function instanced(group, geo, mat, list, shadow) {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo.clone(), mat, list.length), dummy = new THREE.Object3D();
    const box = new THREE.Box3();
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z); dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0, t.order || 'XYZ'); dummy.scale.set(t.sx || 1, t.sy || 1, t.sz || 1);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); box.expandByPoint(dummy.position);
    });
    mesh.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); mesh.geometry.boundingSphere.radius += 30;
    mesh.castShadow = !!shadow;
    group.add(mesh);
  }

  function buildTerrain() {
    const grass = photo('grass', 512, () => paintNoise(512, (u, v) => {
      const patch = fbm(u * 6, v * 6, 6, 6, 4), blade = fbm(u * 96, v * 96, 96, 96, 2), dry = fbm(u * 3 + 7, v * 3, 3, 3, 3);
      let c = blend([52, 66, 40], [98, 104, 66], (patch - .3) * 2.2);
      c = blend(c, [122, 110, 80], (dry - .5) * 3.0);
      return c.map(k => k * (.62 + blade * .78));
    }));
    const rock = photo('rock', 512, () => paintNoise(512, (u, v) => {
      const warp = fbm(u * 4, v * 4, 4, 4, 3), layer = fbm(u * 3, v * 14 + warp * 4, 3, 14, 4), grit = fbm(u * 80, v * 80, 80, 80, 2);
      const crack = Math.abs(fbm(u * 9 + warp * 2, v * 9, 9, 9, 4) - .5);
      let c = blend([72, 72, 76], [156, 150, 142], (layer - .32) * 2.8);
      c = blend(c, [112, 96, 80], (warp - .57) * 3);
      return c.map(k => k * (.7 + grit * .62) * (crack < .022 ? .55 : 1));
    }));
    const layer = (lo, hi, specks) => paintNoise(256, (u, v) => {
      const a = fbm(u * 7, v * 7, 7, 7, 4), grit = fbm(u * 64, v * 64, 64, 64, 2);
      return blend(lo, hi, (a - .35) * 2.6).map(k => k * (1 - specks / 2 + grit * specks));
    });
    textures.rock = rock;
    const dirt = photo('soil', 512, () => layer([104, 78, 52], [158, 124, 84], .7)), sand = photo('sand', 512, () => layer([186, 160, 112], [226, 204, 156], .35)), snow = photo('snow', 512, () => layer([206, 218, 236], [250, 252, 255], .12));
    const roadTop = Math.max(...pts.map(p => p.y));
    const mat = terrainMat = new THREE.MeshStandardMaterial({ map: grass, vertexColors: true, roughness: .97, metalness: 0, envMapIntensity: .3, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { rockMap: { value: rock }, dirtMap: { value: dirt }, sandMap: { value: sand }, snowMap: { value: snow } });
      sh.vertexShader = 'attribute vec3 splat;\nvarying vec3 vSplat;\nvarying vec3 vPlace;\nvarying vec3 vFacing;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vSplat = splat; vPlace = (modelMatrix * vec4(position, 1.0)).xyz; vFacing = normal;');
      sh.fragmentShader = 'uniform sampler2D rockMap, dirtMap, sandMap, snowMap;\nvarying vec3 vSplat;\nvarying vec3 vPlace;\nvarying vec3 vFacing;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec3 n = normalize(vFacing), w = abs(n); w /= (w.x + w.y + w.z);
        vec3 turf = texture2D(map, vPlace.xz / 11.0).rgb * (0.78 + 1.0 * texture2D(map, vPlace.zx / 97.0).g);
        vec3 stone = texture2D(rockMap, vPlace.zy / 19.0).rgb * w.x + texture2D(rockMap, vPlace.xz / 19.0).rgb * w.y + texture2D(rockMap, vPlace.xy / 19.0).rgb * w.z;
        stone *= 0.6 + 1.6 * texture2D(rockMap, (vPlace.xy + vPlace.zz) / 130.0).g;
        float steep = smoothstep(0.065, 0.2, 1.0 - n.y + (texture2D(rockMap, vPlace.xz / 53.0).r - 0.45) * 0.3);
        stone *= 0.88 + 0.24 * step(0.5, fract(vPlace.y / 7.0 + texture2D(rockMap, vPlace.xz / 90.0).g * 3.0));
        float edge = (texture2D(rockMap, vPlace.xz / 27.0).g - 0.35) * 0.9;      // ragged borders between layers
        vec3 land = turf * 1.08;
        land = mix(land, texture2D(dirtMap, vPlace.xz / 9.0).rgb, smoothstep(0.35, 0.65, vSplat.x + edge));
        land = mix(land, texture2D(sandMap, vPlace.xz / 8.0).rgb, smoothstep(0.35, 0.65, vSplat.y + edge * 0.6));
        land = mix(land, stone, steep);
        land = mix(land, texture2D(snowMap, vPlace.xz / 21.0).rgb, smoothstep(0.3, 0.7, vSplat.z + edge) * (1.0 - steep * 0.55));
        land *= 0.6 + 0.9 * texture2D(rockMap, vPlace.xz / 4.3).g;      // close-up grit
        diffuseColor.rgb *= land;
      `);
    };
    const tint = new THREE.Color();
    const TILE = 28;
    for (let tj = 0; tj < NZ - 1; tj += TILE) for (let ti = 0; ti < NX - 1; ti += TILE) {
      const w = Math.min(TILE, NX - 1 - ti), h = Math.min(TILE, NZ - 1 - tj), pos = [], nor = [], col = [], uv = [], idx = [], splat = [];
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
        const gi = ti + i, gj = tj + j, x = X0 + gi * CELL, z = Z0 + gj * CELL, y = heights[gj * NX + gi];
        pos.push(x, y, z); uv.push(x / 14, z / 14);
        // normals come from the whole height field, so there are no seams between tiles
        const n = new THREE.Vector3(heights[gj * NX + Math.max(0, gi - 1)] - heights[gj * NX + Math.min(NX - 1, gi + 1)], CELL * 2,
          heights[Math.max(0, gj - 1) * NX + gi] - heights[Math.min(NZ - 1, gj + 1) * NX + gi]).normalize();
        nor.push(n.x, n.y, n.z);
        tint.setRGB(1, 1, 1).lerp(new THREE.Color(.68, .76, .62), smooth(.4, .75, noise(x / 46, z / 46)));
        col.push(tint.r, tint.g, tint.b);
        const k = gj * NX + gi, lake = lakes.reduce((m, l) => Math.min(m, Math.hypot(x - l.x, z - l.z) - l.r), 1e9);
        splat.push(
          Math.max(1 - smooth(9, 15, dists[k]), smooth(.62, .8, noise(x / 38 + 40, z / 38)) * .9),                       // dirt: verge and patches
          Math.max(1 - smooth(6, 11, lake), Math.hypot(x - bridgeMid.x, z - bridgeMid.z) < 190 ? 1 - smooth(riverY + 2, riverY + 7, y) : 0),                                      // sand: shores and river bed
          smooth(roadTop + 40, roadTop + 58, y + (noise(x / 24, z / 24) - .5) * 16));                                     // snow: the high tops
        if (i < w && j < h) { const a = j * (w + 1) + i, b = a + w + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('splat', new THREE.Float32BufferAttribute(splat, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; root.add(m);
    }
  }

  function buildRoad() {
    const asphalt = tex(1024, 1024, g => {
      // fine aggregate, not pebbles: thousands of tiny low-contrast stones
      speckle(g, 1024, 1024, '#46474a', ['#3e3f42', '#505154', '#393a3d', '#5b5b5c', '#4b4a48'], 70000, 2);
      for (let i = 0; i < 26; i++) {                       // uneven ageing
        const x = Math.random() * 1024, y = Math.random() * 1024, r = 60 + Math.random() * 150, f = g.createRadialGradient(x, y, 0, x, y, r), c = i % 2 ? '255,250,240' : '0,0,0';
        f.addColorStop(0, `rgba(${c},.05)`); f.addColorStop(1, `rgba(${c},0)`); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      [.125, .375, .625, .875].forEach(u => { const f = g.createLinearGradient(u * 1024 - 52, 0, u * 1024 + 52, 0); f.addColorStop(0, 'rgba(12,12,14,0)'); f.addColorStop(.5, 'rgba(12,12,14,.3)'); f.addColorStop(1, 'rgba(12,12,14,0)'); g.fillStyle = f; g.fillRect(u * 1024 - 52, 0, 104, 1024); });   // rubbered-in racing grooves
      g.strokeStyle = 'rgba(14,14,16,.2)'; g.lineWidth = 1.2;                                                     // sealed cracks
      for (let n = 0; n < 5; n++) { let x = 80 + Math.random() * 860, y = Math.random() * 800; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 9; i++) { x += Math.random() * 26 - 13; y += 8 + Math.random() * 18; g.lineTo(x, y); } g.stroke(); }
      g.fillStyle = 'rgba(226,224,214,.92)'; g.fillRect(34, 0, 15, 1024); g.fillRect(975, 0, 15, 1024);           // edge lines
      g.fillStyle = 'rgba(228,226,216,.88)';                                                                  // four lanes
      for (const x of [252, 764]) { g.fillRect(x, 0, 9, 300); g.fillRect(x, 512, 9, 300); }
      g.fillStyle = 'rgba(214,170,52,.92)'; g.fillRect(499, 0, 8, 1024); g.fillRect(517, 0, 8, 1024);           // double centre line
    }, true);
    // wet asphalt: grain in the normal map, standing puddles in the roughness map
    const mat = textures.road = new THREE.MeshStandardMaterial(Object.assign({ map: asphalt, roughness: .42, metalness: .12, envMapIntensity: .8 },
      GFX.maps(asphalt, .55, (l, r, g, b, u, v) => l > .55 ? .75 : noise(u * 7, v * 9) > .56 ? .12 : .55 + l * .4)));
    GFX.patchRoad(mat);
    if (map) mat.roughnessMap = null;       // no puddle blotches on the imported tracks, only an even sheen
    // wet only in the city: a per-vertex value blends to dry asphalt over the last 60 m on each side
    const mirrorPatch = mat.onBeforeCompile;
    mat.onBeforeCompile = sh => {
      mirrorPatch(sh);
      sh.vertexShader = 'attribute float wet; varying float vWet;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWet = wet;');
      sh.fragmentShader = 'varying float vWet;\n' + sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( 0.92, roughnessFactor, vWet );')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix( 0.05, metalnessFactor, vWet );')
        .replace('reflStrength * ( 0.25', 'reflStrength * vWet * ( 0.25');
    };
    const first = pts.findIndex(p => p.tag === 'town'), last = pts.map(p => p.tag).lastIndexOf('town');
    wetSpan = first < 0 ? [1e9, -1e9] : [first * STEP, last * STEP];
    const wetAt = i => first < 0 ? theme.sheen || 0 : smooth(first - 15, first + 2, i) * (1 - smooth(last - 2, last + 15, i));
    const kerb = tex(64, 128, g => { g.fillStyle = '#a9282d'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#d6d3ca'; g.fillRect(0, 64, 64, 64); }, true);
    const kerbMat = new THREE.MeshStandardMaterial({ map: kerb, roughness: .6 });
    const shoulder = new THREE.MeshStandardMaterial({ color: theme.shoulder || 0x5b5148, roughness: .95 });
    // corrugated, weathered galvanised steel
    const beam = tex(64, 16, g => { const f = g.createLinearGradient(0, 0, 64, 0); [[0, '#6d7275'], [.18, '#d2d6d6'], [.36, '#8a8f92'], [.5, '#4d5154'], [.64, '#8a8f92'], [.82, '#d2d6d6'], [1, '#6d7275']].forEach(([at, c]) => f.addColorStop(at, c)); g.fillStyle = f; g.fillRect(0, 0, 64, 16); });
    const rail = new THREE.MeshStandardMaterial({ color: 0xb9bdbf, map: beam, roughness: .48, metalness: .65, side: THREE.DoubleSide });
    neonMats = [0x7fdcff, 0xffb347].map(c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    railNeon = neonMats.map(m => m.clone());
    const seg = 32;
    // where the circuit passes close to itself (a crossing) nothing may stand on the other lane
    const N = pts.length - 1, blocked = pts.map((p, i) => pts.some((q, j) => { const gap = Math.abs(i - j); return Math.min(gap, N - gap) > 16 && Math.abs(q.x - p.x) < HALF * 2 + 3 && Math.hypot(q.x - p.x, q.z - p.z) < HALF * 2 + 3; }));
    const runs = (a, b, make) => { let from = -1; for (let i = a; i <= b; i++) { if (!blocked[i] && from < 0) from = i; if (from >= 0 && (blocked[i] || i === b)) { const to = blocked[i] ? i - 1 : i; if (to > from) make(from, to); from = -1; } } };
    for (let a = 0; a < pts.length - 1; a += seg) {
      const b = Math.min(pts.length - 1, a + seg), g = new THREE.Group();
      const lane = ribbon(a, b, -HALF, HALF, .02, .02, mat, 16), wet = [];
      for (let i = a; i <= b; i++) wet.push(wetAt(i), wetAt(i));
      lane.geometry.setAttribute('wet', new THREE.Float32BufferAttribute(wet, 1));
      g.add(lane);
      runs(a, b, (a, b) => {
        g.add(ribbon(a, b, -HALF - 1.7, -HALF, -.04, .01, shoulder, 6), ribbon(a, b, HALF, HALF + 1.7, .01, -.04, shoulder, 6));
        const drop = map ? -.9 : -2.4;
        g.add(ribbon(a, b, -HALF - 1.7, -HALF - 1.75, -.04, drop, shoulder, 6), ribbon(a, b, HALF + 1.7, HALF + 1.75, -.04, drop, shoulder, 6));
        if (theme.rails !== false) [-1, 1].forEach((s, n) => {
          const o = s * (HALF + .9);
          g.add(ribbon(a, b, o, o, .5, .95, rail, 4), ribbon(a, b, o - s * .02, o - s * .02, .98, 1.1, railNeon[n], 4), ribbon(a, b, s * (HALF + .12), s * (HALF + .34), .06, .06, railNeon[n], 4));
        });
      });
      root.add(g);
    }
    // kerbs on the bends
    let from = -1;
    for (let i = 0; i < pts.length; i++) {
      const bend = Math.abs(pts[i].k) > 1 / (map ? 90 : 140) && i < pts.length - 1 && !blocked[i];
      if (bend && from < 0) from = i;
      if (!bend && from >= 0) {
        root.add(ribbon(from, i, -HALF, -HALF + .9, .045, .045, kerbMat, 4), ribbon(from, i, HALF - .9, HALF, .045, .045, kerbMat, 4));
        from = -1;
      }
    }
    // posts, lamps and arrow boards
    const arrow = dir => tex(128, 128, g => {
      g.fillStyle = '#111419'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#ffc400'; g.translate(64, 64); g.scale(dir, 1);
      for (const x of [-42, 6]) { g.beginPath(); g.moveTo(x, -46); g.lineTo(x + 36, 0); g.lineTo(x, 46); g.lineTo(x - 0, 20); g.lineTo(x + 16, 0); g.lineTo(x, -20); g.fill(); }
    });
    const posts = [], tyres = [[], []], boards = [[], []], legs = [], lamps = [], arms = [], heads = [], pools = [];
    pts.forEach((p, i) => {
      if (blocked[i]) return;
      if (theme.rails !== false) [-1, 1].forEach(s => { const q = side(p, s * (HALF + .95)); posts.push({ x: q.x, y: p.y + .5, z: q.z, ry: -p.h }); });
      if (theme.rails !== false && Math.abs(p.k) > 1 / 110 && p.tag !== 'tunnel' && p.tag !== 'bridge' && p.tag !== 'town') {
        const o = -Math.sign(p.k) * (HALF + .45);
        [0, 1.33, 2.66].forEach((along, n) => { const q = side(at(i * STEP + along), o); tyres[(i * 3 + n) % 8 < 4 ? 0 : 1].push({ x: q.x, y: p.y + (p.g || 0) * along + .48, z: q.z }); });
      }
      if (Math.abs(p.k) > 1 / 90 && i % 3 === 0 && p.tag !== 'tunnel') {
        const s = -Math.sign(p.k), q = side(p, s * (HALF + 1.9));
        boards[p.k > 0 ? 0 : 1].push({ x: q.x, y: p.y + 2.1, z: q.z, ry: -p.h - Math.sign(p.k) * .35 });
        legs.push({ x: q.x, y: p.y + .8, z: q.z });
      }
      if (i % 10 === 4 && p.tag !== 'tunnel') {
        [-1, 1].forEach(s => {
          const q = side(p, s * (HALF + 2.3)), arm = side(p, s * (HALF + .9)), tip = side(p, s * (HALF - .5));
          lamps.push({ x: q.x, y: p.y + 4.6, z: q.z });
          arms.push({ x: arm.x, y: p.y + 9.55, z: arm.z, ry: -p.h, rz: s * .2 });
          heads.push({ x: tip.x, y: p.y + 9.82, z: tip.z, ry: -p.h });
          const pool = side(p, s * 3.6); pools.push({ x: pool.x, y: p.y + .14, z: pool.z, rx: Math.atan(p.g), ry: -p.h, order: 'YXZ' });
        });
      }
    });
    const spot = tex(128, 128, g => { const f = g.createRadialGradient(64, 64, 4, 64, 64, 64); f.addColorStop(0, 'rgba(255,200,135,.38)'); f.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); });
    lightPools = new THREE.Group(); root.add(lightPools);
    instanced(lightPools, new THREE.PlaneGeometry(10, 22).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), pools);
    instanced(root, bevel(.14, 1.1, .14), rail, posts);
    const beamMat = GFX.shaftMaterial(), cone = new THREE.ConeGeometry(3, 9.4, 14, 1, true).translate(0, -4.7, 0);
    for (let n = 0; n < heads.length; n += 24) lightPools.add(new THREE.Mesh(mergeGeometries(heads.slice(n, n + 24).map(h => cone.clone().translate(h.x, h.y - .1, h.z))), beamMat));
    const tyre = (y, turn) => new THREE.TorusGeometry(.31, .16, coarse ? 6 : 8, coarse ? 12 : 18).rotateX(Math.PI / 2).rotateY(turn).translate(0, y, 0);
    const rubber = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: .82, metalness: 0, envMapIntensity: .6 });
    const lower = mergeGeometries([tyre(-.32, 0), tyre(0, .5)]), top = tyre(.32, 1);
    tyres.forEach((list, n) => {
      instanced(root, lower, rubber, list, true);
      instanced(root, top, new THREE.MeshStandardMaterial({ color: n ? 0x85837c : 0x561316, roughness: .85, envMapIntensity: .3 }), list, true);
    });
    boards.forEach((list, n) => instanced(root, new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: arrow(n ? -1 : 1), side: THREE.DoubleSide }), list));
    const steel = new THREE.MeshStandardMaterial({ color: 0x343a44, roughness: .4, metalness: .7 });
    instanced(root, bevel(.16, 1.8, .16), steel, legs);
    const pole = new THREE.MeshStandardMaterial({ color: 0xaeb6c2, roughness: .35, metalness: .85 });
    instanced(root, new THREE.CylinderGeometry(.12, .24, 10, 8), pole, lamps, true);
    instanced(root, bevel(2.9, .14, .16), pole, arms);
    instanced(root, bevel(1.1, .22, .5), pole, heads);
    instanced(root, bevel(.85, .08, .38), new THREE.MeshBasicMaterial({ color: 0xfff0c4 }), heads.map(h => ({ ...h, y: h.y - .15 })));
    // one cloud of points draws every halo in a single pass
    const halo = tex(64, 64, g => { const f = g.createRadialGradient(32, 32, 1, 32, 32, 32); f.addColorStop(0, 'rgba(255,255,240,1)'); f.addColorStop(.25, 'rgba(255,205,120,.6)'); f.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(heads.flatMap(h => [h.x, h.y - .2, h.z]), 3));
    // low lamp posts down both edges, each with a lit cap and a halo
    edgeGlow = [];
    [-1, 1].forEach((s, n) => {
      const stems = [], caps = [], spots = [];
      pts.forEach((p, i) => { if (i % 3 || blocked[i]) return; const q = side(p, s * (HALF + .62)); stems.push({ x: q.x, y: p.y + .66, z: q.z, ry: -p.h }); caps.push({ x: q.x, y: p.y + 1.4, z: q.z, ry: -p.h }); spots.push(q.x, p.y + 1.42, q.z); });
      const tint = n ? 0xffb347 : 0x7fdcff;
      for (let a = 0; a < stems.length; a += 40) {
        instanced(root, new THREE.CylinderGeometry(.06, .08, 1.35, 6), new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: .4, metalness: .8 }), stems.slice(a, a + 40));
        instanced(root, new THREE.BoxGeometry(.2, .2, .2), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(2.2) }), caps.slice(a, a + 40));
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
      const glow = new THREE.Points(geo, new THREE.PointsMaterial({ map: halo, color: tint, size: 2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.frustumCulled = false; root.add(glow); edgeGlow.push(glow);
    });
    lampGlow = new THREE.Points(geo, new THREE.PointsMaterial({ map: halo, size: 6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    root.add(lampGlow);
  }

  function buildBridgeAndTunnel() {
    const concrete = new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: .8 });
    const red = new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: .45, metalness: .75 });
    const first = pts.findIndex(p => p.tag === 'bridge'), last = first + bridgePts.length - 1;
    root.add(ribbon(first, last, -HALF - 1.8, HALF + 1.8, -1.1, -1.1, new THREE.MeshStandardMaterial({ color: 0x6f6c69, roughness: .9, side: THREE.DoubleSide }), 8));
    const put = (mat, geo, p, o, y, rx) => {
      const q = side(p, o), m = new THREE.Mesh(geo, mat); m.position.set(q.x, p.y + y, q.z);
      m.rotation.order = 'YXZ'; m.rotation.set(rx || 0, -p.h, 0); m.castShadow = true; root.add(m);
    };
    for (let i = first; i <= last; i += 2) {
      const t = (i - first) / (last - first), arc = 3 + 13 * Math.pow(Math.abs(t * 2 - 1), 2);
      [-1, 1].forEach(s => {
        put(red, bevel(.1, arc, .1), pts[i], s * (HALF + 1.4), arc / 2);
        const next = 3 + 13 * Math.pow(Math.abs((i + 2 - first) / (last - first) * 2 - 1), 2);
        if (i + 2 <= last) put(red, bevel(.3, .3, Math.hypot(8, next - arc)), pts[i + 1], s * (HALF + 1.4), (arc + next) / 2, Math.atan2(next - arc, 8));
      });
    }
    [first, last].forEach(i => [-1, 1].forEach(s => put(red, bevel(1.1, 18, 1.1), pts[i], s * (HALF + 1.6), 8)));
    for (let i = first + 6; i < last - 3; i += 9) put(concrete, bevel(12, pts[i].y - riverY + 4, 3), pts[i], 0, -(pts[i].y - riverY + 4) / 2 - 1.2);

    buildTunnel();
  }

  function buildTunnel() {
    const t0 = pts.findIndex(p => p.tag === 'tunnel'), t1 = t0 + pts.filter(p => p.tag === 'tunnel').length - 1;
    const RW = HALF + 2.6, RH = 8.8, N = 24;
    const geometry = (pos, uv, idx) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
      g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    /** join rows of points (one row per step) into a surface */
    const skin = (rows, mat, uScale) => {
      const pos = [], uv = [], idx = [], w = rows[0].length;
      rows.forEach((row, i) => row.forEach((v, j) => {
        pos.push(...v); uv.push(i / uScale, j / (w - 1));
        if (i && j) { const a = i * w + j, b = a - w; idx.push(b - 1, a - 1, b, b, a - 1, a); }
      }));
      const m = new THREE.Mesh(geometry(pos, uv, idx), mat); root.add(m); return m;
    };
    const point = (i, o, y) => { const p = pts[i], q = side(p, o); return [q.x, p.y + y, q.z]; };

    // inside: dark vault, tiled walls, painted safety stripe
    const lining = tex(256, 1024, g => {
      // across = along the tunnel, down = from one foot of the arch to the other
      speckle(g, 256, 1024, '#4a4d55', ['#42454c', '#53565e', '#3b3e45'], 7000, 3);
      for (const [y0, dir] of [[0, 1], [1024, -1]]) {
        const band = (a, b, c) => { g.fillStyle = c; g.fillRect(0, Math.min(y0 + dir * a, y0 + dir * b), 256, b - a); };
        band(0, 200, '#cdd6de');
        g.strokeStyle = 'rgba(30,40,60,.4)'; g.lineWidth = 2;
        for (let x = 0; x <= 256; x += 32) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + dir * 200); g.stroke(); }
        for (let y = 0; y <= 200; y += 40) { g.beginPath(); g.moveTo(0, y0 + dir * y); g.lineTo(256, y0 + dir * y); g.stroke(); }
        band(200, 232, '#14305c'); band(208, 214, '#ffb21c');
      }
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 4;
      [2, 130].forEach(x => { g.beginPath(); g.moveTo(x, 232); g.lineTo(x, 792); g.stroke(); });
    }, true);
    const inner = [];
    for (let i = t0; i <= t1; i++) inner.push(Array.from({ length: N + 1 }, (_, j) => { const a = Math.PI * j / N; return point(i, Math.cos(a) * RW, -.5 + Math.sin(a) * RH); }));
    skin(inner, new THREE.MeshStandardMaterial({ map: lining, emissive: 0x555a66, emissiveMap: lining, roughness: .35, metalness: .15, side: THREE.DoubleSide }), 4);

    const bright = c => new THREE.MeshBasicMaterial({ color: c });
    const put = (mat, geo, i, o, y) => {
      const q = point(i, o, y), m = new THREE.Mesh(geo, mat); m.position.set(...q); m.rotation.y = -pts[i].h; root.add(m); return m;
    };
    // light strips along the vault and glowing ribs every 20 m
    const strip = bright(0xfff1cf), ribs = [bright(0x8fa3b0), bright(0xb9a27c)];
    [.36, .64].forEach(f => { const a = Math.PI * f; for (let i = t0 + 1; i < t1; i += 2) put(strip, bevel(.55, .08, 4.6), i, Math.cos(a) * (RW - .15), -.5 + Math.sin(a) * (RH - .15)); });
    for (let i = t0 + 3, n = 0; i < t1 - 1; i += 5, n++) put(ribs[n % 2], new THREE.TorusGeometry(RW - .12, .07, 6, 56, Math.PI).scale(1, (RH - .12) / (RW - .12), 1), i, 0, -.5);
    [-1, 1].forEach((s, n) => root.add(ribbon(t0, t1, s * (RW - .22), s * (RW - .22), 1.5, 1.66, neonMats[n], 4)));
    const fan = new THREE.MeshStandardMaterial({ color: 0x8b939e, roughness: .3, metalness: .9 });
    for (let i = t0 + 11; i < t1 - 6; i += 14) [-1.3, 1.3].forEach(o => put(fan, new THREE.CylinderGeometry(.55, .55, 3, 14).rotateX(Math.PI / 2), i, o, 6.9));

    // the mountain above, skinned like the rest of the hillside
    const M = 30, hill = [], over = [];
    for (let i = t0; i <= t1; i++) {
      const end = Math.min(i - t0, t1 - i), swell = smooth(0, 16, end);
      hill.push(Array.from({ length: M + 1 }, (_, j) => {
        const a = Math.PI * j / M, up = Math.sin(a), rough = noise(i * .23, j * .45) * 7 + noise(i * .7, j * 1.1) * 2.5;
        const width = 17 + (1 - up) * (18 + swell * 14), height = up * (17 + swell * 13) + rough * up * (.35 + swell * .65);
        const v = point(i, Math.cos(a) * width, -2.2 + height);
        if (up > .55 && end > 2 && Math.random() < .2) over.push({ x: v[0], y: v[1], z: v[2], i });
        return v;
      }));
    }
    skin(hill, terrainMat, 4);
    crown = over;

    // portals: cut stone face, arch blocks, sign and a neon hoop that reads from far away
    const stone = tex(256, 256, g => {
      g.fillStyle = '#5f5a54'; g.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 8; row++) for (let x = -(row % 2) * 24; x < 256; x += 48) {
        const l = 48 + Math.random() * 20;
        g.fillStyle = `hsl(32,${8 + Math.random() * 8}%,${l}%)`; g.fillRect(x + 2, row * 32 + 2, 44, 28);
        g.fillStyle = 'rgba(0,0,0,.12)'; for (let k = 0; k < 14; k++) g.fillRect(x + 2 + Math.random() * 42, row * 32 + 2 + Math.random() * 26, 2, 2);
      }
    }, true);
    stone.repeat.set(.14, .14);
    const face = new THREE.MeshStandardMaterial({ map: stone, roughness: .9 });
    const blocks = [new THREE.MeshStandardMaterial({ color: 0xd9d0c2, roughness: .8 }), new THREE.MeshStandardMaterial({ color: 0xa79d90, roughness: .8 })];
    const name = new THREE.MeshBasicMaterial({ map: tex(1024, 192, g => {
      g.fillStyle = '#0b1230'; g.fillRect(0, 0, 1024, 192); g.strokeStyle = '#00e5ff'; g.lineWidth = 10; g.strokeRect(8, 8, 1008, 176);
      g.fillStyle = '#ffd23f'; g.font = 'italic 900 112px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RUSH  TUNNEL', 512, 102, 940);
    }) });
    [[t0, -1, 0], [t1, 1, M]].forEach(([i, out]) => {
      const row = hill[i - t0], p = pts[i], fx = Math.sin(p.h) * out * 1.1, fz = -Math.cos(p.h) * out * 1.1;
      // one outline: over the outer edge of the hill and back along the mouth, so nothing covers the hole
      const shape = new THREE.Shape();
      row.forEach((v, j) => { const o = (v[0] - p.x) * Math.cos(p.h) + (v[2] - p.z) * Math.sin(p.h), y = v[1] - p.y; j ? shape.lineTo(o, y) : shape.moveTo(o, y); });
      // bare rock fills the cross-section; a narrower band of cut stone frames the mouth
      const rock = shape, FW = RW + 4.4, FH = RH + 6;
      for (let j = N; j >= 0; j--) { const a = Math.PI * j / N; rock.lineTo(Math.cos(a) * FW, -.5 + Math.sin(a) * FH); }
      const rockGeo = new THREE.ShapeGeometry(rock, 1);
      rockGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rockGeo.attributes.position.count * 3).fill(1), 3));
      const cliff = new THREE.Mesh(rockGeo, terrainMat); cliff.position.set(p.x, p.y, p.z); cliff.rotation.y = -p.h; root.add(cliff);
      const frame = new THREE.Shape();
      for (let j = 0; j <= N; j++) { const a = Math.PI * j / N, o = Math.cos(a) * (FW + .2), y = -.5 + Math.sin(a) * (FH + .2); j ? frame.lineTo(o, y) : frame.moveTo(o, y); }
      for (let j = N; j >= 0; j--) { const a = Math.PI * j / N; frame.lineTo(Math.cos(a) * RW, -.5 + Math.sin(a) * RH); }
      const wall = new THREE.Mesh(new THREE.ShapeGeometry(frame, 1), face);
      wall.material.side = THREE.DoubleSide; wall.position.set(p.x + fx * .15, p.y, p.z + fz * .15); wall.rotation.y = -p.h; wall.receiveShadow = true; root.add(wall);
      const at3 = (o, y, lift) => { const q = side(p, o); return [q.x + fx * lift, p.y + y, q.z + fz * lift]; };
      for (let j = 0; j < 17; j++) {
        const a = Math.PI * (j + .5) / 17, m = new THREE.Mesh(bevel(1.7, 2, 1.4), blocks[j % 2]);
        m.position.set(...at3(Math.cos(a) * (RW + .9), -.5 + Math.sin(a) * (RH + .9), .2));
        m.rotation.order = 'YXZ'; m.rotation.set(0, -p.h, Math.atan2(Math.sin(a) * RW, Math.cos(a) * RH) - Math.PI / 2); m.castShadow = true; root.add(m);
      }
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(RW + 2.1, .24, 8, 64, Math.PI).scale(1, (RH + 2.1) / (RW + 2.1), 1), neonMats[0]);
      hoop.position.set(...at3(0, -.5, .9)); hoop.rotation.y = -p.h; root.add(hoop);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.45), name);
      sign.position.set(...at3(0, 12.4, .5)); sign.rotation.y = -p.h + (out > 0 ? Math.PI : 0); root.add(sign);
      [-1, 1].forEach(s => {
        const tower = new THREE.Mesh(bevel(2.6, 12, 2.6), blocks[1]);
        tower.position.set(...at3(s * (RW + 3.4), 4.6, .4)); tower.rotation.y = -p.h; tower.castShadow = true; root.add(tower);
        const lamp = glowSprite(0xffc070, 4, .9); lamp.position.set(...at3(s * (RW + 3.4), 11.4, .4)); root.add(lamp);
      });
    });
  }

  function buildWaterfall() {
    const p = bridgeMid;
    // falling water: soft vertical streaks that fade out at both sides
    const falls = tex(256, 512, g => {
      g.lineCap = 'round';
      for (let i = 0; i < 900; i++) {
        const u = Math.random(), x = u * 256, edge = Math.sin(u * Math.PI), y = Math.random() * 512, len = 20 + Math.random() * 90;
        g.strokeStyle = `rgba(${215 + Math.random() * 40 | 0},240,255,${edge * (.12 + Math.random() * .5)})`; g.lineWidth = 1 + Math.random() * 5;
        for (const o of [0, -512]) { g.beginPath(); g.moveTo(x, y + o); g.lineTo(x + rand(-3, 3), y + o + len); g.stroke(); }
      }
    }, true);
    water = { falls, ripples: tex(512, 512, g => {
      g.fillStyle = '#1d5266'; g.fillRect(0, 0, 512, 512); g.lineCap = 'round';
      for (let i = 0; i < 700; i++) {
        const x = Math.random() * 512, y = Math.random() * 512, w = 8 + Math.random() * 44;
        g.strokeStyle = i % 3 ? 'rgba(120,190,205,.22)' : 'rgba(8,30,42,.3)'; g.lineWidth = 1 + Math.random() * 3;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 4, x + w, y); g.stroke();
      }
    }, true) };
    water.ripples.repeat.set(7, 1.6);
    const river = new THREE.Mesh(new THREE.PlaneGeometry(420, 70).rotateX(-Math.PI / 2), GFX.water);
    const c = side(p, 0); river.position.set(c.x, riverY + 1.4, c.z); river.rotation.y = -p.h; root.add(river);
    const strata = tex(256, 256, g => {
      speckle(g, 256, 256, '#66584d', ['#4b3f37', '#86766a', '#3d342e', '#9a8a7a'], 3500, 7);
      for (let y = 0; y < 256; y += 18 + Math.random() * 14) { g.fillStyle = 'rgba(30,22,18,.35)'; g.fillRect(0, y, 256, 2 + Math.random() * 5); }
    }, true);
    strata.repeat.set(3, 3);
    const rockMat = new THREE.MeshStandardMaterial({ map: strata, color: 0xa59c94, roughness: .95 });
    const fall = new THREE.MeshBasicMaterial({ map: falls, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    [[46, 16, 36], [-58, 11, 30]].forEach(([off, width, height]) => {
      const out = Math.sign(off), back = side(p, off + out * 9);
      const cliff = boulder(5, .72, .55);
      const rock = new THREE.Mesh(cliff, rockMat); rock.position.set(back.x, riverY + height * .3, back.z); rock.scale.set(11, height * .8, width * 1.5); rock.rotation.y = -p.h; root.add(rock);
      // three uneven sheets that arc out from the lip to the river
      [[0, 1, 0], [-.34, .34, 1.1], [.3, .45, 1.8]].forEach(([shift, share, lift]) => {
        const g = new THREE.PlaneGeometry(width * share, height, 4, 16), v = g.attributes.position;
        for (let i = 0; i < v.count; i++) {
          const t = .5 - v.getY(i) / height;                 // 0 at the lip, 1 at the river
          v.setZ(i, Math.sqrt(t) * 4 + lift + noise(v.getX(i) * .7, v.getY(i) * .4) * .8);
          v.setX(i, v.getX(i) * (.7 + t * .5));
        }
        const sheet = new THREE.Mesh(g, fall), at0 = side(p, off - out * 2);
        const along = shift * width;
        sheet.position.set(at0.x + Math.sin(p.h) * along, riverY + height / 2 + 1, at0.z - Math.cos(p.h) * along);
        sheet.rotation.y = -p.h - out * Math.PI / 2;
        root.add(sheet);
      });
      const foot = side(p, off - out * 7);
      for (let i = 0; i < 10; i++) { const mist = glowSprite(0xdcefff, rand(5, 11), .2); mist.position.set(foot.x + rand(-4, 4), riverY + 2 + rand(0, 3), foot.z + rand(-width / 2, width / 2)); root.add(mist); }
    });
  }

  /** a lumpy stone with smooth shading */
  function boulder(detail, base, rough) {
    const geo = new THREE.IcosahedronGeometry(1, detail), a = geo.attributes.position, sum = new Map(), keys = [];
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i), f = base + noise(x * 2.4 + 5, y * 2.4 + z * 2) * rough * .7 + noise(x * 6 + z * 5, y * 6) * rough * .3;
      keys.push(`${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`);
      a.setXYZ(i, x * f, y * f, z * f);
    }
    geo.computeVertexNormals();
    const n = geo.attributes.normal;
    keys.forEach((k, i) => { const v = sum.get(k) || new THREE.Vector3(); sum.set(k, v.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)))); });
    keys.forEach((k, i) => { const v = sum.get(k).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); });
    return geo;
  }

  const soft = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize( vNormal );'); };
  function makePine() {
    const needles = tex(512, 256, g => {
      g.lineCap = 'round';
      // shaded core, so distant trees do not thin out to nothing
      g.fillStyle = 'rgb(26,38,24)'; g.beginPath(); g.moveTo(0, 104); g.quadraticCurveTo(250, 84, 480, 128); g.quadraticCurveTo(250, 172, 0, 152); g.fill();
      g.strokeStyle = '#3a2b1d'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 128); g.lineTo(480, 128); g.stroke();
      const needle = (x, y, angle, len, light) => {
        g.strokeStyle = `hsl(${88 + Math.random() * 42},${18 + Math.random() * 20}%,${light}%)`; g.lineWidth = 1.2 + Math.random();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len); g.stroke();
      };
      for (let x = 8; x < 490; x += 13) {
        const reach = 108 * (1 - x / 540);
        for (const side of [-1, 1]) {
          const lean = side * rand(.55, 1.1), far = reach * rand(.6, 1.1);
          for (let d = 0; d < far; d += 4) {
            const tx = x + Math.cos(lean) * d, ty = 128 + Math.sin(lean) * d, light = 9 + 20 * (d / far) + Math.random() * 9;
            needle(tx, ty, lean - rand(.5, 1), rand(7, 15), light); needle(tx, ty, lean + rand(.5, 1), rand(7, 15), light + 3);
            if (theme && theme.frost && Math.random() < .42 && side < 0) { g.fillStyle = `rgba(232,240,248,${rand(.55, .95)})`; g.beginPath(); g.ellipse(tx, ty, rand(2, 6), rand(1.5, 3.5), lean, 0, 7); g.fill(); }
          }
        }
      }
    });
    // one pine, height 1: a trunk and whorls of drooping branches
    const pine = (() => {
      const list = [new THREE.CylinderGeometry(.008, .024, .7, 5, 1, true).translate(0, .35, 0)];
      const flat = list[0].attributes.uv; for (let i = 0; i < flat.count; i++) flat.setXY(i, .05 + flat.getX(i) * .1, .5);
      for (let t = 0; t < 14; t++) {
        const y = .13 + t * .062, reach = .3 * (1 - t / 16);
        for (let b = 0; b < 6; b++) {
          const len = reach * rand(.7, 1.18);       // uneven limbs give a natural outline
          const card = new THREE.PlaneGeometry(len, len * .62).rotateX(-Math.PI / 2 + rand(-.25, .25)).translate(len / 2, 0, 0);
          card.rotateZ(-.34 + t * .025 + rand(-.1, .1)).rotateY(b * Math.PI / 3 + t * .55 + rand(-.3, .3)).translate(0, y + rand(-.018, .018), 0);
          list.push(card);
        }
      }
      list.push(...[0, Math.PI / 2].map(a => new THREE.PlaneGeometry(.2, .1).rotateZ(Math.PI / 2).rotateY(a).translate(0, .98, 0)));
      const g = mergeGeometries(list), p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), .16, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
      return g;
    })();
    const pineMat = new THREE.MeshStandardMaterial({ map: needles, color: 0x8c9c80, alphaTest: .3, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: .3 });
    pineMat.onBeforeCompile = soft;
    return { pine, pineMat };
  }

  function buildNature() {
    const rockGeo = boulder(2, .65, .7);
    const rockMat = new THREE.MeshStandardMaterial({ map: textures.rock, color: 0xc4beb6, roughness: .97 });
    const { pine, pineMat } = makePine();
    const tuft = tex(128, 128, g => {
      g.lineCap = 'round';
      for (let i = 0; i < 90; i++) {
        const x = rand(14, 114), lean = rand(-22, 22), tall = rand(34, 112);
        g.strokeStyle = `hsl(${60 + Math.random() * 45},${35 + Math.random() * 20}%,${22 + Math.random() * 26}%)`; g.lineWidth = 1.5 + Math.random() * 2.5;
        g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + lean * .2, 128 - tall * .7, x + lean, 128 - tall); g.stroke();
      }
    });
    const card = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
    const cross = mergeGeometries([card, card.clone().rotateY(Math.PI / 3), card.clone().rotateY(-Math.PI / 3)]);
    for (let i = 0; i < cross.attributes.normal.count; i++) cross.attributes.normal.setXYZ(i, 0, 1, 0);
    const tuftMat = new THREE.MeshStandardMaterial({ map: tuft, alphaTest: .4, side: THREE.DoubleSide, roughness: 1, envMapIntensity: .4 });
    tuftMat.onBeforeCompile = soft;
    const flowers = tex(128, 128, g => {
      for (let i = 0; i < 40; i++) {
        const x = rand(14, 114), y = rand(30, 104);
        g.strokeStyle = '#3f6b2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 128); g.lineTo(x, y); g.stroke();
        g.fillStyle = pick(['#e8d27a', '#f1efe6', '#f1efe6', '#b9a6cf']); g.beginPath(); g.arc(x, y, rand(2, 3.5), 0, 7); g.fill();
      }
    });
    const bloomMat = new THREE.MeshStandardMaterial({ map: flowers, alphaTest: .4, side: THREE.DoubleSide, roughness: 1 });
    bloomMat.onBeforeCompile = soft;
    // one Poisson grid per kind of thing, so neighbours never overlap, chunk borders included
    const space = { tree: GFX.poisson(5), grove: GFX.poisson(4.2), pine: GFX.poisson(3.4), sapling: GFX.poisson(2.2), tuft: GFX.poisson(.9), bloom: GFX.poisson(1.1), rock: GFX.poisson(5) };
    undergrowth = [tuftMat, bloomMat];
    GFX.wind(pineMat, .03, .2); GFX.wind(tuftMat, .14); GFX.wind(bloomMat, .11);
    const SEG = 50;
    for (let a0 = 0; a0 < pts.length; a0 += SEG) {
      const g = new THREE.Group(), trees = [], pines = [], tufts = [], blooms = [], rocks = [], mid = pts[Math.min(pts.length - 1, a0 + SEG / 2)];
      const scatter = (n, min, max, fn, free) => {
        if (min < 30) { min += HALF - 8; max += HALF - 8; }     // clear of the wider road
        for (let i = 0, placed = 0; i < n * 3 && placed < n; i++) {
          const p = pts[Math.min(pts.length - 1, a0 + ((Math.random() * SEG) | 0))], o = rand(min, max) * pick([-1, 1]), q = side(p, o);
          const d = dists[clamp(Math.round((q.z - Z0) / CELL), 0, NZ - 1) * NX + clamp(Math.round((q.x - X0) / CELL), 0, NX - 1)];
          const y = ground(q.x, q.z);
          if (d < min - 2 || (p.tag === 'tunnel' && d < 22.5) || y < riverY + 3 || (p.tag === 'bridge' && Math.abs(o) < 40)) continue;
          if (p.tag === 'town' && Math.abs(o) < 58) continue;
          if (inLake(q.x, q.z, 3) || (free && !free(q.x, q.z))) continue;
          placed++;
          fn(q.x, y, q.z);
        }
      };
      scatter(coarse ? 8 : 14, 14, 34, (x, y, z) => trees.push({ v: (Math.random() * 3) | 0, x, y: y - .3, z, h: rand(6, 10), turn: rand(0, 6.28) }), space.tree);
      // pines grow in groves, thick on some slopes and absent from others
      const pineAt = (x, y, z) => { if (noise(x / 52 + 11, z / 52) < .42) return; const s = rand(7, 15); pines.push({ x, y: y - .6, z, sx: s, sy: s, sz: s, ry: rand(0, 6.3) }); };
      scatter(coarse ? 70 : 130, 13.5, 45, pineAt, space.pine);
      scatter(coarse ? 240 : 520, 40, 180, pineAt, space.pine);
      scatter(coarse ? 260 : 700, 10.2, 24, (x, y, z) => { const s = rand(.5, 1.25); tufts.push({ x, y: y - .08, z, sx: s * 1.4, sy: s, sz: s * 1.4, ry: rand(0, 3) }); }, space.tuft);
      scatter(coarse ? 16 : 34, 10.4, 16, (x, y, z) => { const s = rand(.6, 1.1); blooms.push({ x, y: y - .05, z, sx: s * 1.5, sy: s, sz: s * 1.5, ry: rand(0, 3) }); }, space.bloom);
      scatter(coarse ? 40 : 90, 13, 30, (x, y, z) => { const s = rand(2, 4); pines.push({ x, y: y - .4, z, sx: s, sy: s, sz: s, ry: rand(0, 6.3) }); }, space.sapling);
      scatter(22, 12, 45, (x, y, z) => { const s = rand(.6, 3.4); rocks.push({ x, y: y + s * .15, z, sx: s, sy: s * rand(.6, 1.3), sz: s, ry: rand(0, 6), rx: rand(-.3, .3) }); }, space.rock);
      crown.filter(c => c.i >= a0 && c.i < a0 + SEG).forEach(c => { const s = rand(5, 10); pines.push({ x: c.x, y: c.y - 1, z: c.z, sx: s, sy: s, sz: s, ry: rand(0, 6.3) }); });
      const ball = new THREE.Sphere(new THREE.Vector3(mid.x, mid.y, mid.z), SEG * STEP / 2 + 60);
      plantTrees(g, trees, ball, 0x52653a);
      // one colour per stretch of road, so each grove reads as a place of its own
      const grove = [], tone = [0x4b5f33, 0x5f6638, 0x3a5030, 0x6a5f36, 0x506238][(a0 / SEG) % 5 | 0];
      scatter(coarse ? 26 : 46, 11, 21, (x, y, z) => grove.push({ v: (Math.random() * 3) | 0, x, y: y - .3, z, h: rand(5, 8), turn: rand(0, 6.28) }), space.grove);
      plantTrees(g, grove, ball, tone);
      instanced(g, pine, pineMat, pines, true);
      instanced(g, cross, tuftMat, tufts);
      instanced(g, cross, bloomMat, blooms);
      instanced(g, rockGeo, rockMat, rocks, true);
      chunks.push({ g, mid }); root.add(g);
    }
  }

  function buildRaceDress() {
    const banner = (text, bg, fg) => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: tex(1024, 160, g => {
      g.fillStyle = bg; g.fillRect(0, 0, 1024, 160); g.fillStyle = fg; g.font = 'italic 900 96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 86, 960);
      for (let i = 0; i < 64; i++) { g.fillStyle = i % 2 ? '#fff' : '#111'; g.fillRect(i * 16, 0, 16, 14); g.fillRect(i * 16 + (i % 2 ? -16 : 16), 146, 16, 14); }
    }) });
    const steel = new THREE.MeshStandardMaterial({ color: 0x252b36, roughness: .35, metalness: .8 });
    const checker = new THREE.MeshBasicMaterial({ map: tex(256, 32, g => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#f5f5f5' : '#101010'; g.fillRect(i * 8, j * 8, 8, 8); } }) });
    const add = (mat, geo, p, o, y) => { const q = side(p, o), m = new THREE.Mesh(geo, mat); m.position.set(q.x, p.y + y, q.z); m.rotation.y = -p.h; root.add(m); return m; };
    const gantry = (s, mat) => {
      const p = at(s);
      [-1, 1].forEach(x => add(steel, bevel(.7, 9, .7), p, x * (HALF + 1.5), 4.5));
      add(steel, bevel(HALF * 2 + 3.7, 3.1, .5), p, 0, 8.4);
      const front = at(s - .3); add(mat, new THREE.PlaneGeometry(HALF * 2 + 3, 2.7), front, 0, 8.4);
      add(checker, new THREE.PlaneGeometry(HALF * 2, 2).rotateX(-Math.PI / 2), p, 0, .07);
    };
    gantry(LINE, banner('STREET RUSH  ·  START / FINISH', '#10142c', '#ffffff'));
    const crowd = tex(512, 128, g => {
      g.fillStyle = '#20242f'; g.fillRect(0, 0, 512, 128);
      for (let i = 0; i < 900; i++) { const x = Math.random() * 512, y = 8 + Math.random() * 112; g.fillStyle = `hsl(${Math.random() * 360},38%,42%)`; g.fillRect(x, y, 6, 9); g.fillStyle = `hsl(25,45%,${35 + Math.random() * 35}%)`; g.beginPath(); g.arc(x + 3, y - 2, 3, 0, 7); g.fill(); }
    }, true);
    const people = new THREE.MeshBasicMaterial({ map: crowd, color: 0x8a8a90 }), base = new THREE.MeshStandardMaterial({ color: 0x6b6e76, roughness: .8 });
    const roof = new THREE.MeshStandardMaterial({ color: 0xaab0b8, roughness: .45, metalness: .65 });
    (map && !theme.stands ? [] : [START - 30, START + 36]).forEach(s => [-1, 1].forEach(x => {
      const p = at(s);
      for (let row = 0; row < 4; row++) {
        const o = x * (HALF + 4 + row * 1.6);
        add(base, bevel(1.6, 1 + row * 1.1, 26), p, o, (1 + row * 1.1) / 2 - .3);
        const face = add(people, new THREE.PlaneGeometry(26, 1.15), p, o - x * .81, .4 + row * 1.1 + .35);
        face.rotation.y = -p.h - x * Math.PI / 2;
      }
      add(roof, bevel(7.6, .3, 27), p, x * (HALF + 6.6), 7.6);
      [-12, 12].forEach(dz => { const q = at(s + dz); add(steel, bevel(.3, 8, .3), q, x * (HALF + 9.6), 3.6); });
    }));
    const ads = [banner('EVOTECH STUDIO', '#087cff', '#ffffff'), banner('NITRO  X', '#111419', '#ffc400'), banner('APEX TYRES', '#d8232f', '#ffffff')];
    for (let s = 300, n = 0; s < LENGTH - 100; s += 210, n++) {
      const p = at(s), x = n % 2 ? 1 : -1;
      if (p.tag) continue;
      const m = add(ads[n % 3], new THREE.PlaneGeometry(11, 2), p, x * (HALF + 3.4), 2.6);
      m.rotation.y = -p.h - x * .6;
      [-4.5, 4.5].forEach(d => { const q = at(s + d * .55); add(steel, bevel(.2, 2, .2), q, x * (HALF + 3.4), .8); });
    }
  }

  function buildExtras() {
    const arrows = tex(128, 256, g => {
      g.fillStyle = 'rgba(0,30,70,.75)'; g.fillRect(0, 0, 128, 256);
      g.strokeStyle = '#3ff6ff'; g.lineWidth = 18; g.lineJoin = 'miter';
      for (let y = 40; y < 256; y += 70) { g.beginPath(); g.moveTo(16, y + 34); g.lineTo(64, y); g.lineTo(112, y + 34); g.stroke(); }
    });
    arrows.wrapT = THREE.RepeatWrapping;
    padMat = new THREE.MeshBasicMaterial({ map: arrows, transparent: true, depthWrite: false, opacity: map ? .4 : 1 });
    pads = [];
    for (let s = 200, n = 0; s < LENGTH - 80; s += 190, n++) {
      let d = s; while (Math.abs(at(d).k) > 1 / 200 && d < s + 120) d += 10;          // only where the road is straight enough
      pads.push({ s: d, off: [-3.6, 3.6, 0][n % 3] });
    }
    pads.forEach(pad => {
      const p = at(pad.s), q = side(p, pad.off), m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 7).rotateX(-Math.PI / 2), padMat);
      m.position.set(q.x, p.y + .1, q.z); m.rotation.order = 'YXZ'; m.rotation.set(Math.atan(p.g), -p.h, 0); root.add(m);
    });
    // gates of light over the longer straights
    arches = [];
    [.04, .27, .5, .63, .9].forEach((f, n) => {
      const p = at(f * LENGTH), m = new THREE.Mesh(new THREE.TorusGeometry(HALF + 2.2, .22, 8, 56, Math.PI).scale(1, .82, 1), neonMats[n % 2]);
      m.position.set(p.x, p.y, p.z); m.rotation.y = -p.h; root.add(m); arches.push(m);
    });
  }

  const streakTex = () => tex(64, 256, g => {
    const f = g.createRadialGradient(32, 128, 2, 32, 128, 32);
    g.save(); g.translate(32, 128); g.scale(1, 4); g.translate(-32, -128);
    f.addColorStop(0, 'rgba(255,255,255,.9)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 96, 64, 64); g.restore();
  });

  function buildCity() {
    const M = World.mat, groups = new Map(), taken = [];
    const put = (i, mat, geo) => {
      const key = Math.floor(i / 50);
      if (!groups.has(key)) groups.set(key, new Map());
      const parts = groups.get(key);
      if (!parts.has(mat)) parts.set(mat, []);
      parts.get(mat).push(geo);
    };
    // a plot is free when it clears every road and every other building
    const claim = (x, z, r) => {
      if (roadDist(x, z) < r + HALF + 3.5 || taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r + r)) return false;
      taken.push({ x, z, r }); return true;
    };
    const tower = (i, x, y, z, ry, w, h, d, street) => {
      const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
      for (let v = 0; v < uv.count; v++) {
        const face = (v / 4) | 0;
        if (face === 2 || face === 3) uv.setXY(v, 0, 0); else uv.setXY(v, uv.getX(v) * (face < 2 ? d : w) / 12, uv.getY(v) * h / 26);
      }
      put(i, pick(M.bld), g.translate(0, h / 2, 0).rotateY(ry).translate(x, y, z));
      put(i, M.roof, bevel(w + .6, .6, d + .6).translate(0, h + .3, 0).rotateY(ry).translate(x, y, z));
      put(i, M.roof, bevel(w * .45, 1.8, d * .4).translate(0, h + 1.5, 0).rotateY(ry).translate(x, y, z));
      const shop = new THREE.PlaneGeometry(d, 4.4), su = shop.attributes.uv;
      for (let v = 0; v < su.count; v++) su.setX(v, su.getX(v) * d / 16);
      put(i, M.shop, shop.rotateY(-street * Math.PI / 2).translate(-street * (w / 2 + .06), 2.2, 0).rotateY(ry).translate(x, y, z));
      const face = -street * (w / 2 + .2), place = g => g.rotateY(ry).translate(x, y, z);
      if (Math.random() < .85) put(i, M.sign, place(signGeo(rand(5, 8), rand(3, 4.5)).rotateY(-street * Math.PI / 2).translate(face, rand(6, Math.max(7, Math.min(16, h - 3))), rand(-2, 2))));
      if (Math.random() < .65) put(i, M.sign, place(signGeo(1.8, rand(5, 9)).translate(face - street * 1, rand(9, 14), rand(-d / 3, d / 3))));
      if (Math.random() < .6) put(i, pick(M.neon), place(bevel(.16, h, .16).translate(face, h / 2, pick([-1, 1]) * d * .47)));
      if (Math.random() < .35) put(i, neonMats[(Math.random() * 2) | 0], bevel(w + .8, .22, d + .8).translate(0, h - .6, 0).rotateY(ry).translate(x, y, z));
    };
    const glows = [0xff2ea0, 0x00e5ff, 0xffb45a, 0x8a5cff].map(c => new THREE.MeshBasicMaterial({ color: c, map: streakTex(), transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    nightOnly = [];
    const signGeo = (w, h) => {
      const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, cx = (Math.random() * 4) | 0, cy = (Math.random() * 4) | 0;
      const sx = Math.min(1, w / h), sy = Math.min(1, h / w);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + .5 + (uv.getX(i) - .5) * sx) / 4, (cy + .5 + (uv.getY(i) - .5) * sy) / 4);
      return g;
    };
    const pave = new THREE.MeshStandardMaterial({ color: 0x8f8c86, roughness: .9 });
    const town = pts.map((p, i) => i).filter(i => pts[i].tag === 'town');
    const tiles = [0x7d4636, 0x5a4a44, 0x46535c].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .8 }));
    // a big wheel over the city
    const steel = new THREE.MeshStandardMaterial({ color: 0xdfe4ee, roughness: .35, metalness: .7 });
    for (let n = Math.floor(town.length * .35); n < town.length; n += 3) {
      const p = pts[town[n]], q = side(p, 70);
      if (roadDist(q.x, q.z) < 50) continue;
      const stand = new THREE.Group(); stand.position.set(q.x, p.y - 1, q.z); stand.rotation.y = -p.h + Math.PI / 2;
      wheel = new THREE.Group(); wheel.position.y = 36;
      [30, 27].forEach((r, i) => {
        wheel.add(new THREE.Mesh(new THREE.TorusGeometry(r, .35, 8, 72), steel));
        const lit = new THREE.Mesh(new THREE.TorusGeometry(r, .42, 8, 72), neonMats[i]); wheel.add(lit); arches.push(lit);
      });
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2, spoke = new THREE.Mesh(bevel(.25, 30, .25), steel);
        spoke.position.set(-Math.sin(a) * 15, Math.cos(a) * 15, 0); spoke.rotation.z = a; wheel.add(spoke);
        const car = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.1, 2.2, 10), steel); car.position.set(-Math.sin(a) * 30, Math.cos(a) * 30, 0); wheel.add(car);
      }
      stand.add(wheel);
      [-1, 1].forEach(x => [-1, 1].forEach(z => { const leg = new THREE.Mesh(bevel(.9, 39, .9), steel); leg.position.set(x * 7, 18, z * 3); leg.rotation.z = x * .38; stand.add(leg); }));
      root.add(stand);
      taken.push({ x: q.x, z: q.z, r: 66 });          // an open square, so the wheel shows from the road
      break;
    }

    town.forEach(i => {
      const p = pts[i];
      if (i % 2 === 0 && i < pts.length - 2) [-1, 1].forEach(sd => root.add(ribbon(i, i + 2, sd < 0 ? -15 : HALF + 1.7, sd < 0 ? -HALF - 1.7 : 15, .03, .03, pave, 6)));
      if (i % 3 === 0 && i < pts.length - 4) for (let n = 0; n < 2; n++) {
        const o = rand(2, HALF - 1) * (n ? 1 : -1), q = side(p, o);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(rand(1, 2.2), rand(12, 24)).rotateX(-Math.PI / 2), pick(glows));
        m.position.set(q.x, p.y + .16, q.z); m.rotation.order = 'YXZ'; m.rotation.set(Math.atan(p.g), -p.h, 0); root.add(m); nightOnly.push(m);
      }
      if (i % 4) return;
      for (const sd of [-1, 1]) for (const [off, tall] of [[24, [10, 26]], [48, [22, 58]]]) {
        const w = rand(10, 15), d = rand(11, 15), q = side(p, sd * (off + rand(-2, 3)));
        if (claim(q.x, q.z, Math.max(w, d) * .55)) tower(i, q.x, p.y - 1.2, q.z, -p.h, w, rand(...tall), d, sd);
      }
    });

    // hillside houses with pitched roofs elsewhere along the route
    const walls = [0xd8d0c2, 0xbfae94, 0xc9c9c4, 0xa98e78].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .85 }));
    const glass = paneMat = new THREE.MeshStandardMaterial({ color: 0x243240, roughness: .12, metalness: .7 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: .8 });
    const gable = (w, h, d) => {
      const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
    };
    for (let i = 8; i < pts.length - 8; i += 3) {
      const p = pts[i];
      if (p.tag || Math.random() < .55) continue;
      const q = side(p, pick([-1, 1]) * rand(22, 40)), y = ground(q.x, q.z);
      if (y < riverY + 6 || Math.abs(y - p.y) > 9 || inLake(q.x, q.z, 4) || !claim(q.x, q.z, 6)) continue;
      const ry = -p.h + rand(-.3, .3), w = rand(5, 7), d = rand(6, 9), h = rand(3.6, 4.6);
      const place = g => g.rotateY(ry).translate(q.x, y - 1, q.z);
      put(i, pick(walls), place(bevel(w, h + 1.5, d).translate(0, (h + 1.5) / 2, 0)));
      const attic = pick(walls), tile = pick(tiles), wall = h + 1.5, rise = w * .34, slope = Math.atan2(rise, w / 2), run = Math.hypot(w / 2, rise) + .5;
      put(i, attic, place(gable(w, rise, d).toNonIndexed().translate(0, wall, 0)));
      for (const sx of [-1, 1]) put(i, tile, place(bevel(run, .18, d + .8).rotateZ(-sx * slope).translate(sx * (w / 4 + .12), wall + rise / 2 + .1, 0)));
      put(i, wood, place(bevel(.6, 1.5, .6).translate(w * .22, wall + rise * .75, -d * .28)));
      for (const sz of [-1, 1]) {
        put(i, wood, place(bevel(1.15, 2.2, .1).translate(0, 2.1, sz * (d / 2 + .02))));
        put(i, glass, place(new THREE.PlaneGeometry(.9, .9).rotateY(sz > 0 ? 0 : Math.PI).translate(-w * .3, h * .62 + 1, sz * (d / 2 + .04))));
      }
      for (const sx of [-1, 1]) for (const dz of [-d / 4, d / 4]) {
        put(i, glass, place(new THREE.PlaneGeometry(1.1, 1.1).rotateY(sx * Math.PI / 2).translate(sx * (w / 2 + .03), h * .62 + 1, dz)));
        const x = sx * (w / 2 + .07), y = h * .62 + 1;
        [[.64, 0, .09, 1.36], [-.64, 0, .09, 1.36]].forEach(([oz, oy, tz, ty]) => put(i, wood, place(new THREE.BoxGeometry(.1, ty, tz).translate(x, y + oy, dz + oz))));
        put(i, wood, place(new THREE.BoxGeometry(.1, .09, 1.36).translate(x, y + .62, dz)));
        put(i, wood, place(new THREE.BoxGeometry(.06, 1.1, .05).translate(x, y, dz)));
        put(i, M.roof, place(bevel(.28, .24, 1.5).translate(sx * (w / 2 + .1), y - .72, dz)));
      }
    }
    groups.forEach((parts, key) => {
      const g = new THREE.Group();
      parts.forEach((geos, mat) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = !!mat.isMeshStandardMaterial; m.receiveShadow = !!mat.isMeshStandardMaterial; g.add(m); });
      chunks.push({ g, mid: pts[Math.min(pts.length - 1, key * 50 + 25)] }); root.add(g);
    });

    // windmills turning on the slopes
    mills = [];
    for (let i = 60; i < pts.length - 40 && mills.length < 9; i += 45) {
      const p = pts[i], q = side(p, (mills.length % 2 ? 1 : -1) * rand(55, 90));
      if (p.tag || roadDist(q.x, q.z) < 42 || ground(q.x, q.z) < riverY + 8) continue;
      const y = ground(q.x, q.z), mast = new THREE.Mesh(new THREE.CylinderGeometry(.45, 1.1, 30, 10), steel);
      mast.position.set(q.x, y + 14, q.z); root.add(mast);
      const rotor = new THREE.Group(); rotor.position.set(q.x - Math.sin(p.h) * 1.4, y + 29, q.z + Math.cos(p.h) * 1.4); rotor.rotation.y = -p.h;
      const blades = new THREE.Group();
      for (let b = 0; b < 3; b++) { const blade = new THREE.Mesh(bevel(1.1, 13, .18).translate(0, 6.8, 0), steel); blade.rotation.z = b * Math.PI * 2 / 3; blades.add(blade); }
      rotor.add(blades); root.add(rotor); mills.push(blades);
    }
  }

  function buildSigns() {
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3b0, roughness: .35, metalness: .85 });
    const board = (top, bottom) => new THREE.MeshBasicMaterial({ map: tex(1024, 256, g => {
      g.fillStyle = '#0b6b3a'; g.fillRect(0, 0, 1024, 256); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(12, 12, 1000, 232);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 92px sans-serif'; g.fillText(top, 512, 86, 960);
      g.fillStyle = '#ffe66b'; g.font = '800 66px sans-serif'; g.fillText(bottom, 512, 186, 960);
    }) });
    const tunnelAt = pts.findIndex(p => p.tag === 'tunnel') * STEP, bridgeAt = pts.findIndex(p => p.tag === 'bridge') * STEP, townAt = pts.findIndex(p => p.tag === 'town') * STEP;
    [
      [330, 'M-9 CIRCUIT', `${LAPS} LAPS  ·  ${(LENGTH / 1000).toFixed(1)} km  ↑`],
      [bridgeAt - 130, 'VALLEY BRIDGE', '↑  150 m'],
      [tunnelAt - 130, 'RUSH TUNNEL', 'LIGHTS ON'],
      [townAt - 200, 'CITY CENTRE', '↑  200 m'],
      [LENGTH + LINE - 260, 'START / FINISH', '↑  250 m'],
    ].forEach(([s, top, bottom]) => {
      const p = at(s), add = (mat, geo, o, y, lift) => { const q = side(at(s - lift), o), m = new THREE.Mesh(geo, mat); m.position.set(q.x, p.y + y, q.z); m.rotation.y = -p.h; root.add(m); };
      [-1, 1].forEach(x => add(steel, bevel(.45, 9.4, .45), x * (HALF + 1.6), 4.7, 0));
      add(steel, bevel(HALF * 2 + 3.6, .35, .35), 0, 9.2, 0);
      add(steel, bevel(HALF * 2 + 3.6, .25, .25), 0, 7.4, 0);
      add(board(top, bottom), new THREE.PlaneGeometry(10.4, 2.6), 0, 8.3, .35);
    });
  }

  function buildSky() {
    const W = 1024, H = 384;
    const paint = night => tex(W, H, g => {
      const grad = g.createLinearGradient(0, 0, 0, H);
      (night ? [[0, '#02040f'], [.55, '#0d1334'], [.75, '#25234a'], [1, '#141020']] : (theme.sky || ['#34619f', '#5d8fc6', '#9dbfdc', '#dbe6ee', '#c2d1e0']).map((c, i) => [[0, .4, .62, .75, 1][i], c])).forEach(([s, c]) => grad.addColorStop(s, c));
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      const img = g.getImageData(0, 0, W, H), d = img.data;
      for (let y = 0; y < 0; y++) for (let x = 0; x < W; x++) {
        const u = x / W, v = y / H, base = fbm(u * 9, v * 14, 9, 14, 5), cover = smooth(.5, .74, base) * smooth(.04, .25, v) * (1 - smooth(.62, .78, v));
        if (cover <= 0) continue;
        const lit = clamp((base - fbm(u * 9, v * 14 + .45, 9, 14, 5)) * 5 + .55, 0, 1);       // bright tops, grey bellies
        const c = night ? blend([18, 22, 46], [70, 78, 120], lit) : blend([150, 160, 186], [255, 248, 236], lit);
        const i = (y * W + x) * 4, a = cover * (night ? .7 : .93);
        for (let j = 0; j < 3; j++) d[i + j] += (c[j] - d[i + j]) * a;
      }
      g.putImageData(img, 0, 0);
      const sun = g.createRadialGradient(W / 2, H * .58, 3, W / 2, H * .58, night ? 36 : 150);
      sun.addColorStop(0, night ? '#eef4ff' : '#fffdf2'); sun.addColorStop(night ? .25 : .07, night ? '#cfdcff' : '#fff0c4'); sun.addColorStop(1, 'rgba(255,215,160,0)');
      g.fillStyle = sun; g.fillRect(0, 0, W, H);
      if (night) for (let i = 0; i < 450; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .8})`; g.fillRect(Math.random() * W, Math.random() * H * .6, 1, 1); }
    });
    textures.sky = [paint(false), paint(true)];
    sky = new THREE.Mesh(new THREE.SphereGeometry(780, 48, 24, 0, Math.PI * 2, 0, Math.PI * .62), new THREE.MeshBasicMaterial({ map: textures.sky[0], side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.renderOrder = -2;
    const noiseMap = paintNoise(512, (u, v) => { const w = fbm(u * 6 + 4, v * 6, 6, 6, 4); const n = fbm(u * 8 + w * 1.6, v * 8 + w * 1.6, 8, 8, 6) * 255; return [n, n, n]; });
    noiseMap.encoding = THREE.LinearEncoding;
    sky.material.onBeforeCompile = sh => {
      sh.uniforms.cloudMap = { value: noiseMap }; sh.uniforms.cloudAmount = cloudAmount; sh.uniforms.cloudDrift = cloudDrift;
      sh.vertexShader = 'varying vec3 vDir;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDir = position;');
      sh.fragmentShader = 'uniform sampler2D cloudMap; uniform float cloudAmount, cloudDrift; varying vec3 vDir;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec3 dir = normalize(vDir);
        if (cloudAmount > 0.0 && dir.y > 0.0) {
          vec2 st = dir.xz / (dir.y + 0.16) * 0.23 + vec2(cloudDrift, 0.0);
          float body = texture2D(cloudMap, st).g + (texture2D(cloudMap, st * 3.7 + 0.31).g - 0.5) * 0.3;
          float cover = smoothstep(0.47, 0.74, body);
          float above = texture2D(cloudMap, st * 0.965).g + (texture2D(cloudMap, st * 3.57 + 0.31).g - 0.5) * 0.3;   // a sample towards the zenith side
          float lit = clamp(0.62 + (body - above) * 4.0 - (cover * cover) * 0.22, 0.0, 1.0);
          vec3 cloud = mix(vec3(0.34, 0.40, 0.52), vec3(1.0, 0.96, 0.9), lit);
          float veil = smoothstep(0.42, 0.7, texture2D(cloudMap, st * vec2(0.6, 2.6) + 0.57).g) * 0.28;   // high streaks
          float fade = smoothstep(0.02, 0.2, dir.y) * cloudAmount;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.88, 0.93), veil * fade);
          diffuseColor.rgb = mix(diffuseColor.rgb, cloud, cover * fade * 0.95);
        }`);
    };
    // two ranges with ridges, snow on the high peaks and haze at their feet
    const haze = new THREE.Color(0x9fc2ee);
    const sunDir = new THREE.Vector3(-.55, .5, -.67).normalize();
    ranges = [[720, 175, .5, 0], [600, 105, .28, 5]].map(([radius, tall, mist, seed]) => {
      const N = coarse ? 420 : 640, R = coarse ? 22 : 34, pos = [], col = [], idx = [];
      const ridged = (u, v, f) => { let sum = 0, amp = 1, total = 0; for (let o = 0; o < 5; o++, f *= 2, amp *= .52) { const r = 1 - Math.abs(noise2(u * f, v * f * .08 + o * 9.7 + seed, f) * 2 - 1); sum += r * r * amp; total += amp; } return sum / total; };
      // value noise that wraps round the ring after `period` cells
      const noise2 = (x, y, period) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const h = (a, b) => { const s = Math.sin((((a % period) + period) % period) * 127.1 + b * 311.7 + seed) * 43758.5453; return s - Math.floor(s); };
        return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v; };
      for (let i = 0; i <= N; i++) {
        const u = (i % N) / N, a = u * Math.PI * 2;
        const peak = tall * (.15 + Math.pow(ridged(u, 0, 13), 1.4) * 1.25);
        for (let j = 0; j < R; j++) {
          const t = j / (R - 1), rock = ridged(u, t * 9, 34);
          const rr = radius - (1 - t) * 95 - (rock - .5) * 55 * Math.sin(Math.min(1, t * 1.1) * Math.PI);
          const y = -120 + (peak + 100) * t + (rock - .55) * 46 * Math.sin(t * Math.PI);
          pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
          if (i && j) { const v = i * R + j, q = v - R; idx.push(q - 1, v - 1, q, q, v - 1, v); }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      // colour is baked from each face's slope and its angle to the sun
      const n = g.attributes.normal, haze = new THREE.Color(0x9fc2ee), c = new THREE.Color(), tone = new THREE.Color(), nv = new THREE.Vector3();
      for (let i = 0; i <= N; i++) for (let j = 0; j < R; j++) {
        const k = i * R + j, y = pos[k * 3 + 1], t = j / (R - 1);
        nv.set(n.getX(k), n.getY(k), n.getZ(k)); if (nv.x * pos[k * 3] + nv.z * pos[k * 3 + 2] > 0) nv.negate();
        const flat = Math.abs(nv.y), jag = noise2(i / N * 160, j * .7, 160) - .5;
        // soft borders: forest at the foot, bare rock above, a little snow caught on the highest ledges
        const [low, mid, high] = theme.peaks || [0x3b5540, 0x6c6f78, 0x7d756b];
        c.setHex(low).lerp(tone.setHex(mid), smooth(18, 70, y + jag * 46));
        c.lerp(tone.setHex(high), smooth(.05, .4, jag));
        const snow = theme.snowLine ?? 128;
        if (!seed || theme.frost) c.lerp(tone.setHex(0xe6ebf2), smooth(snow, snow + 37, y + jag * 60) * smooth(.12, .45, flat));
        const sun = Math.max(0, nv.dot(sunDir));
        c.multiplyScalar(.66 + sun * .55 + jag * .08).lerp(haze, Math.min(.85, mist + (1 - t) * .22));
        col.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
      const stoneShot = (window.REAL_IMG || {}).rock;
      if (stoneShot) {
        const uv = []; for (let i = 0; i <= N; i++) for (let j = 0; j < R; j++) uv.push(i / N * 26, j / (R - 1) * 2.4);
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        m.map = photo('rock', 512, () => null); m.map.encoding = THREE.LinearEncoding;
        m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
          vec2 st = vUv;
          float big = texture2D(map, st * vec2(0.37, 0.8)).g, fine = texture2D(map, st * vec2(2.3, 2.9)).g, gully = texture2D(map, st * vec2(3.0, 0.35)).g;
          float k = clamp(1.0 + (big - 0.33) * 1.5 + (fine - 0.33) * 0.9 + (gully - 0.33) * 0.35, 0.45, 1.6);
          // light the slopes from the sun side, so ridges and gullies stand out
          vec2 sun = vec2(-0.004, 0.012);
          float near1 = texture2D(map, st * vec2(1.1, 0.9)).g, near2 = texture2D(map, (st + sun) * vec2(1.1, 0.9)).g;
          float far1 = texture2D(map, st * vec2(0.37, 0.8) + 0.2).g, far2 = texture2D(map, (st + sun * 3.0) * vec2(0.37, 0.8) + 0.2).g;
          k *= clamp(1.0 + (near1 - near2) * 1.0 + (far1 - far2) * 1.3, 0.65, 1.35);
          diffuseColor.rgb = mix(diffuseColor.rgb * k, vec3(0.42, 0.56, 0.78), 0.16);`); };
      } else if (map) {
        const uv = []; for (let i = 0; i <= N; i++) for (let j = 0; j < R; j++) uv.push(i / N * 26, j / (R - 1) * 2.4);
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        // gullies and ledges running down the slopes
        m.map = paintNoise(512, (u, v) => { const gully = Math.abs(fbm(u * 14 + fbm(u * 5, v * 5, 5, 5, 3) * 2, v * 3, 14, 3, 5) - .5), grit = fbm(u * 60, v * 60, 60, 60, 3); const k = 190 + Math.min(gully * 420, 80) * .9 + (grit - .5) * 130; return [k, k, k]; });
        m.map.encoding = THREE.LinearEncoding;
      }
      return new THREE.Mesh(g, m);
    });
    sky.add(...ranges);
  }

  /** scenery of an imported track: its meshes, a floor under it and extra trees */
  function buildImported() {
    const detail = paintNoise(256, (u, v) => { const n = fbm(u * 8, v * 8, 8, 8, 4) * .65 + fbm(u * 64, v * 64, 64, 64, 2) * .35; return [n * 255, n * 255, n * 255]; });
    detail.encoding = THREE.LinearEncoding;
    const ground2 = photo({ snow: 'snow', lake: 'grass', desert: 'sand' }[theme.decor] || 'grass', 512, () => detail);
    const cliff = photo('rock', 512, () => detail);
    const gain = { snow: .72, lake: 1.15, desert: .7 }[theme.decor] || 1;
    // the old ground textures are blurry up close, so grain is laid over them in world space
    const grain = mat => {
      mat.onBeforeCompile = sh => {
        sh.uniforms.grainMap = { value: detail };
        sh.uniforms.cliffMap = { value: cliff }; sh.uniforms.groundMap = { value: ground2 }; sh.uniforms.groundGain = { value: gain };
        sh.uniforms.patchColor = { value: new THREE.Color(theme.patch || 0) }; sh.uniforms.patchAmount = { value: theme.patch ? .75 : 0 };
        sh.vertexShader = 'varying vec3 vPlace;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlace = (modelMatrix * vec4(position, 1.0)).xyz;');
        sh.fragmentShader = 'uniform sampler2D grainMap, groundMap, cliffMap; uniform float groundGain; uniform vec3 patchColor; uniform float patchAmount; varying vec3 vPlace;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          // photographed ground, sampled at two scales so it does not visibly repeat
          vec3 shot = texture2D(groundMap, vPlace.xz / 6.0).rgb * (0.55 + 0.9 * texture2D(grainMap, vPlace.zx / 47.0).g);
          shot = mix(shot, texture2D(groundMap, vPlace.zx / 29.0).rgb, 0.35) * groundGain;
          diffuseColor.rgb = mix(diffuseColor.rgb, shot, 0.82);
          vec3 face = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
          float steep = smoothstep(0.1, 0.38, 1.0 - abs(face.y));
          if (steep > 0.0) {
            vec2 side = abs(face.x) > abs(face.z) ? vPlace.zy : vPlace.xy;
            float stone = texture2D(cliffMap, side / 13.0).g * 0.65 + texture2D(cliffMap, side / 57.0).g * 0.35;
            float bed = texture2D(grainMap, vec2(vPlace.y / 23.0, vPlace.x / 900.0)).g;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.25 + stone * 7.0) * (0.7 + bed * 0.6), steep * 0.85);
          }
          diffuseColor.rgb *= (0.62 + 0.76 * texture2D(grainMap, vPlace.xz / 7.0).g) * (0.74 + 0.52 * texture2D(grainMap, vPlace.zx / 61.0).g) * (0.7 + 0.6 * texture2D(grainMap, vPlace.xz / 2.3).g);
          diffuseColor.rgb = mix(diffuseColor.rgb, patchColor * dot(diffuseColor.rgb, vec3(0.9, 1.6, 0.5)), smoothstep(0.46, 0.66, texture2D(grainMap, vPlace.xz / 173.0).g) * patchAmount);`);
      };
      return mat;
    };
    const bytes = str => Uint8Array.from(atob(str), ch => ch.charCodeAt(0)).buffer;
    const mats = map.mats.map(d => {
      const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, envMapIntensity: .35, side: THREE.DoubleSide, alphaTest: d.cut ? .45 : 0 });
      if (d.map !== undefined) m.map = map.textures[d.map]; else m.color.setRGB(...d.color);
      if (theme.decor === 'lake' && (d.map === 14 || d.map === 22)) { m.map = map.textures[19]; m.color.set(0xc9c7c0); }
      if (d.ground) { m.color.multiplyScalar(theme.tint || 1); grain(m); }
      return m;
    });
    // the road corridor, and a coarse survey of where open ground is, for planting
    const near = new Map(), ground = new Map(), built = new Map();
    pts.forEach(p => { const key = `${Math.floor(p.x / 16)},${Math.floor(p.z / 16)}`; if (!near.has(key)) near.set(key, []); near.get(key).push(p); });
    const roadAt = (x, z, reach) => {
      let best = null, d = reach;
      const span = Math.ceil(reach / 16), ci = Math.floor(x / 16), cj = Math.floor(z / 16);
      for (let i = ci - span; i <= ci + span; i++) for (let j = cj - span; j <= cj + span; j++) for (const p of near.get(`${i},${j}`) || []) { const h = Math.hypot(p.x - x, p.z - z); if (h < d) { d = h; best = p; } }
      return best && { p: best, d };
    };
    const clearRoad = (v, index) => {
      const keep = [];
      for (let t = 0; t < index.length; t += 3) {
        const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
        const hit = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [1 / 3, 1 / 3, 1 / 3]].some(([u, w, q]) => {
          const x = v[a] * u + v[b] * w + v[c] * q, y = v[a + 1] * u + v[b + 1] * w + v[c + 1] * q, z = v[a + 2] * u + v[b + 2] * w + v[c + 2] * q;
          const r = roadAt(x, z, HALF - .2);
          return r && y - r.p.y > -.25 && y - r.p.y < 3;
        });
        if (!hit) keep.push(index[t], index[t + 1], index[t + 2]);
      }
      return new index.constructor(keep);
    };
    const survey = (v, index, isGround) => {
      for (let t = 0; t < index.length; t += 3) {
        const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
        const det = (v[b + 2] - v[c + 2]) * (v[a] - v[c]) + (v[c] - v[b]) * (v[a + 2] - v[c + 2]);
        const x0 = Math.min(v[a], v[b], v[c]), x1 = Math.max(v[a], v[b], v[c]), z0 = Math.min(v[a + 2], v[b + 2], v[c + 2]), z1 = Math.max(v[a + 2], v[b + 2], v[c + 2]);
        for (let i = Math.ceil(x0 / 4); i <= x1 / 4; i++) for (let j = Math.ceil(z0 / 4); j <= z1 / 4; j++) {
          if (Math.abs(det) < 1e-6) continue;
          const x = i * 4, z = j * 4;
          const u = ((v[b + 2] - v[c + 2]) * (x - v[c]) + (v[c] - v[b]) * (z - v[c + 2])) / det, w = ((v[c + 2] - v[a + 2]) * (x - v[c]) + (v[a] - v[c]) * (z - v[c + 2])) / det;
          if (u < 0 || w < 0 || u + w > 1) continue;
          const y = u * v[a + 1] + w * v[b + 1] + (1 - u - w) * v[c + 1], key = `${i},${j}`, into = isGround ? ground : built;
          if (!into.has(key) || (isGround ? y > into.get(key) : y < into.get(key))) into.set(key, y);
        }
      }
    };
    // the fjord's own hills were thin, broken shells: they are replaced by one unbroken snow field
    const rebuilt = theme.decor === 'snow', far = pts.filter((p, i) => !(i % 4)), close = pts.filter((p, i) => !(i % 2));
    const land = (x, z) => {
      let sum = 0, total = 0, d = 1e9, at = 0, cap = 1e9;
      for (const p of far) { const h = (p.x - x) ** 2 + (p.z - z) ** 2, w = 1 / (h + 400) ** 2; sum += p.y * w; total += w; }
      for (const p of close) { const h = Math.hypot(p.x - x, p.z - z); if (h < d) { d = h; at = p.y; } cap = Math.min(cap, p.y - .3 + Math.max(0, h - HALF - 7) * .75); }
      const out = smooth(HALF + 6, HALF + 60, d), hills = fbm(x / 190 + 9, z / 190 + 9, 64, 64, 4), peaks = fbm(x / 420 + 3, z / 420 + 3, 64, 64, 3);
      const open = sum / total - 2 + (hills - .42) * 46 + Math.max(0, peaks - .5) * 150 * smooth(HALF + 60, HALF + 220, d);
      return Math.min(cap, at - .3 + (open - at + .3) * out);
    };
    if (rebuilt) {
      const xs = pts.map(p => p.x), zs = pts.map(p => p.z), cell = coarse ? 8 : 6, edge = 320;
      const x0 = Math.min(...xs) - edge, z0 = Math.min(...zs) - edge, nx = Math.ceil((Math.max(...xs) + edge - x0) / cell), nz = Math.ceil((Math.max(...zs) + edge - z0) / cell);
      const pos = [], uv = [], idx = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = x0 + i * cell, z = z0 + j * cell, rim = !i || !j || i === nx || j === nz;
        pos.push(x, rim ? map.floor - 2 : land(x, z), z); uv.push(x / 14, z / 14);
        if (i && j) { const v = j * (nx + 1) + i, q = v - nx - 1; idx.push(q - 1, v - 1, q, q, v - 1, v); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, grain(new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: .95, envMapIntensity: .35 })));
      m.receiveShadow = true; root.add(m);
      survey(g.attributes.position.array, g.index.array, true);
    }
    const dropFloating = (v, index) => {
      const ids = new Map(), up = [], tri = [];
      const id = i => { const key = `${v[i * 3].toFixed(1)},${v[i * 3 + 1].toFixed(1)},${v[i * 3 + 2].toFixed(1)}`; if (!ids.has(key)) { ids.set(key, up.length); up.push(up.length); } return ids.get(key); };
      const root = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
      for (let t = 0; t < index.length; t += 3) { const a = id(index[t]), b = id(index[t + 1]), c = id(index[t + 2]); up[root(a)] = root(b); up[root(b)] = root(c); tri.push(a); }
      const parts = new Map();
      tri.forEach((a, n) => { const k = root(a); if (!parts.has(k)) parts.set(k, { low: 1e9, x: 0, z: 0, at: [] }); const p = parts.get(k); p.at.push(n * 3);
        for (let j = 0; j < 3; j++) { const i = index[n * 3 + j] * 3; p.low = Math.min(p.low, v[i + 1]); p.x += v[i]; p.z += v[i + 2]; } });
      const keep = [];
      parts.forEach(p => {
        const x = p.x / p.at.length / 3, z = p.z / p.at.length / 3;
        const gap = p.low - land(x, z);
        if (roadAt(x, z, HALF + 8) ? gap > 10 : Math.abs(gap) > 3) return;
        p.at.forEach(t => keep.push(index[t], index[t + 1], index[t + 2]));
      });
      return new index.constructor(keep);
    };
    map.meshes.forEach(d => {
      if (rebuilt && (d.m === 2 || d.m === 4)) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(bytes(d.p)), v => v / map.q), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bytes(d.u)), 2));
      g.setIndex(new THREE.BufferAttribute(clearRoad(g.attributes.position.array, d.big ? new Uint32Array(bytes(d.i)) : new Uint16Array(bytes(d.i))), 1));
      if (theme.decor === 'snow' && map.mats[d.m].map === 5) {
        const t = g.attributes.uv.array, ix = g.index.array, keep = [];
        for (let k = 0; k < ix.length; k += 3) {
          const u = [0, 1, 2].reduce((a, j) => a + t[ix[k + j] * 2], 0) / 3, v = [0, 1, 2].reduce((a, j) => a + t[ix[k + j] * 2 + 1], 0) / 3;
          const fu = u - Math.floor(u), fv = v - Math.floor(v);
          if (!(fu > .84 && fv > .82)) keep.push(ix[k], ix[k + 1], ix[k + 2]);     // drop the cloud cards
        }
        g.setIndex(new THREE.BufferAttribute(new ix.constructor(keep), 1));
      }
      // pieces that stood on the removed hills would now hang in the air, so they go too
      if (rebuilt) g.setIndex(new THREE.BufferAttribute(dropFloating(g.attributes.position.array, g.index.array), 1));
      survey(g.attributes.position.array, g.index.array, map.mats[d.m].ground);
      g.computeVertexNormals();
      // slivers with no area would leave empty normals, which render as black blocks
      const nm = g.attributes.normal;
      for (let i = 0; i < nm.count; i++) if (!(nm.getX(i) ** 2 + nm.getY(i) ** 2 + nm.getZ(i) ** 2 > .5)) nm.setXYZ(i, 0, 1, 0);
      const m = new THREE.Mesh(g, mats[d.m]); m.receiveShadow = true; m.castShadow = !map.mats[d.m].ground; root.add(m);
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), grain(new THREE.MeshStandardMaterial({ color: theme.floor, roughness: 1, envMapIntensity: .3 })));
    floor.position.y = map.floor; root.add(floor);

    const { pine, pineMat } = makePine();
    GFX.wind(pineMat, .03, .2);
    if (theme.frost) { pineMat.emissive.set(0x0c1216); pineMat.color.set(0xc4ccc8); }
    const cells = new Map();
    map.trees.forEach(([x, y, z], i) => {
      if (rebuilt) { const r = roadAt(x, z, HALF + 3); if (r) return; y = land(x, z); }
      const key = `${Math.floor(x / 160)},${Math.floor(z / 160)}`;
      if (!cells.has(key)) cells.set(key, { pines: [], oaks: [], x: (Math.floor(x / 160) + .5) * 160, y, z: (Math.floor(z / 160) + .5) * 160 });
      const c = cells.get(key), oak = theme.oaks && i % theme.oaks === 0;
      if (oak) c.oaks.push({ v: i % 3, x, y: y - .3, z, h: rand(...theme.oakSize), turn: rand(0, 6.28) });
      else { const h = rand(...theme.pineSize); c.pines.push({ x, y: y - .5, z, sx: h, sy: h, sz: h, ry: rand(0, 6.3) }); }
    });
    cells.forEach(c => {
      const g = new THREE.Group();
      instanced(g, pine, pineMat, c.pines, true);
      if (c.oaks.length) plantTrees(g, c.oaks, new THREE.Sphere(new THREE.Vector3(c.x, c.y, c.z), 160), theme.leaf);
      chunks.push({ g, mid: c }); root.add(g);
    });

    // roadside life, as on the Alpine circuit: trees, grass tufts and boulders on open ground only
    const card = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), cross = mergeGeometries([card, card.clone().rotateY(Math.PI / 3), card.clone().rotateY(-Math.PI / 3)]);
    for (let i = 0; i < cross.attributes.normal.count; i++) cross.attributes.normal.setXYZ(i, 0, 1, 0);
    const desert = !!theme.leaf, blades = theme.frost ? [200, 12, 62] : desert ? [42, 38, 34] : [82, 40, 24];
    const tuftMat = new THREE.MeshStandardMaterial({ alphaTest: .4, side: THREE.DoubleSide, roughness: 1, envMapIntensity: .35, map: tex(128, 128, g => {
      g.lineCap = 'round';
      for (let i = 0; i < 90; i++) {
        const x = rand(14, 114), lean = rand(-24, 24), tall = rand(30, 105);
        g.strokeStyle = `hsl(${blades[0] + rand(-10, 18)},${blades[1]}%,${blades[2] + rand(-12, 14)}%)`; g.lineWidth = rand(1.5, 4);
        g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + lean * .2, 128 - tall * .7, x + lean, 128 - tall); g.stroke();
      }
    }) });
    tuftMat.onBeforeCompile = soft; GFX.wind(tuftMat, .13);
    const stone = paintNoise(256, (u, v) => { const n = fbm(u * 5, v * 9, 5, 9, 4), grit = fbm(u * 60, v * 60, 60, 60, 2); return [118, 112, 104].map(k => k * (.55 + n * .6 + grit * .3)); });
    const rockGeo = boulder(2, .65, .7), rockMat = new THREE.MeshStandardMaterial({ map: stone, color: theme.frost ? 0xdbe4ee : desert ? 0xd8a878 : 0xc4beb6, roughness: .97 });
    const taken = liveliness(roadAt, ground, built);
    const plots = new Map();
    const plot = (count, min, max, gap, fn) => {
      const free = GFX.poisson(gap);
      for (let n = 0, placed = 0; n < count * 5 && placed < count; n++) {
        const p = pts[(Math.random() * (pts.length - 1)) | 0], o = rand(min, max) * pick([-1, 1]), q = side(p, o);
        const key = `${Math.round(q.x / 4)},${Math.round(q.z / 4)}`, y = ground.get(key);
        if (y === undefined || Math.abs(y - p.y) > 14) continue;
        if (built.has(key) && built.get(key) < y + 5) continue;                  // a wall, stand or water is here
        const r = roadAt(q.x, q.z, min);
        if (r || taken.some(t => Math.hypot(t.x - q.x, t.z - q.z) < t.r + 3.5) || !free(q.x, q.z)) continue;
        placed++;
        const cell = `${Math.floor(q.x / 160)},${Math.floor(q.z / 160)}`;
        if (!plots.has(cell)) plots.set(cell, { tufts: [], rocks: [], pines: [], oaks: [], far: [], x: (Math.floor(q.x / 160) + .5) * 160, y, z: (Math.floor(q.z / 160) + .5) * 160 });
        fn(plots.get(cell), q.x, y, q.z);
      }
    };
    const some = coarse ? .5 : 1;
    plot((desert ? 5000 : 11000) * some, HALF + 2.1, HALF + 24, .9, (c, x, y, z) => { const s = rand(.7, 1.7); c.tufts.push({ x, y: y - .08, z, sx: s * 1.4, sy: s, sz: s * 1.4, ry: rand(0, 3) }); });
    plot(300 * some, HALF + 3, HALF + 36, 4, (c, x, y, z) => { const s = rand(.5, 2.4); c.rocks.push({ x, y: y + s * .1, z, sx: s, sy: s * rand(.6, 1.2), sz: s, ry: rand(0, 6), rx: rand(-.3, .3) }); });
    plot((desert ? 220 : 1100) * some, HALF + 5, HALF + 60, 5, (c, x, y, z) => {
      if (!theme.frost && (desert || Math.random() < .45)) c.oaks.push({ v: (Math.random() * 3) | 0, x, y: y - .3, z, h: desert ? rand(2.5, 4.5) : rand(5, 9), turn: rand(0, 6.28) });
      else { const h = rand(6, 12); c.pines.push({ x, y: y - .5, z, sx: h, sy: h, sz: h, ry: rand(0, 6.3) }); }
    });
    plots.forEach(c => {
      const g = new THREE.Group();
      instanced(g, cross, tuftMat, c.tufts);
      instanced(g, rockGeo, rockMat, c.rocks, true);
      instanced(g, pine, pineMat, c.pines, true);
      if (c.oaks.length) plantTrees(g, c.oaks, new THREE.Sphere(new THREE.Vector3(c.x, c.y, c.z), 160), theme.leaf || 0x52653a);
      chunks.push({ g, mid: c }); root.add(g);
    });
    // forest belts further out, so the land does not end at the barrier
    if (!theme.leaf) plot(1100 * some, HALF + 55, HALF + 170, 6, (c, x, y, z) => { const h = rand(8, 15); c.far.push({ x, y: y - .5, z, sx: h, sy: h, sz: h, ry: rand(0, 6.3) }); });
    plots.forEach(c => { if (c.far.length) { const g = new THREE.Group(); instanced(g, pine, pineMat, c.far); chunks.push({ g, mid: c }); root.add(g); } });
    landmarks(plot, roadAt);
  }

  /* each imported track gets scenery of its own */
  /* physically based surfaces painted in code: colour, relief and gloss */
  const surfaces = new Map();
  function surface(kind, rx = 1, ry = 1) {
    const key = `${kind}|${rx}|${ry}`;
    if (surfaces.has(key)) return surfaces.get(key);
    const speck = (g, base, tones, count, size) => { g.fillStyle = base; g.fillRect(0, 0, 256, 256); for (let i = 0; i < count; i++) { g.fillStyle = tones[(Math.random() * tones.length) | 0]; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * size, 1 + Math.random() * size); } };
    const courses = (g, h, w, mortar, shade) => { for (let y = 0, row = 0; y < 256; y += h, row++) for (let x = -(row % 2) * w / 2; x < 256; x += w) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,250,235'},${Math.random() * shade})`; g.fillRect(x, y, w, h); g.fillStyle = mortar; g.fillRect(x, y, w, 3); g.fillRect(x, y, 2, h); } };
    const paint = {
      planks: g => { speck(g, '#5a3d28', ['#4a3120', '#6b4a30', '#3d281a'], 2500, 2); for (let y = 0; y < 256; y += 32) { g.fillStyle = `rgba(0,0,0,${Math.random() * .2})`; g.fillRect(0, y, 256, 32); g.fillStyle = '#1e130b'; g.fillRect(0, y, 256, 3); g.strokeStyle = 'rgba(30,18,8,.45)'; for (let k = 0; k < 5; k++) { const yy = y + 6 + Math.random() * 22; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(80, yy + 4, 170, yy - 4, 256, yy + 2); g.stroke(); } } },
      plaster: g => speck(g, '#b9b2a3', ['#aca596', '#c6bfb0', '#9d9789'], 6000, 3),
      stone: g => { speck(g, '#857f74', ['#6f6a60', '#99938a', '#5e5a52'], 5000, 3); courses(g, 32, 64, 'rgba(40,36,30,.7)', .22); },
      shingle: g => { speck(g, '#4a4d52', ['#3b3e43', '#5a5d63'], 3000, 2); courses(g, 24, 32, 'rgba(10,10,12,.75)', .25); },
      tiles: g => { speck(g, '#6e342a', ['#5a2a22', '#82402f'], 3000, 2); courses(g, 24, 28, 'rgba(25,8,4,.75)', .25); },
      snow: g => speck(g, '#dfe6ee', ['#d2dbe6', '#eef2f7', '#c9d4e2'], 5000, 3),
      rock: g => { speck(g, '#84614a', ['#6e4e3b', '#98745a', '#59402f', '#a3866c'], 7000, 4); for (let y = 0; y < 256; y += 6 + Math.random() * 20) { g.fillStyle = `rgba(${Math.random() < .55 ? '40,22,12' : '205,175,140'},${.1 + Math.random() * .22})`; g.fillRect(0, y, 256, 3 + Math.random() * 11); } },
      soil: g => speck(g, '#6f604a', ['#5b4e3c', '#857459', '#4a4032', '#938268'], 7000, 4),
      rust: g => { speck(g, '#4a443d', ['#3a3530', '#5a524a', '#7a4a2a'], 4000, 3); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(130,70,30,${Math.random() * .3})`; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 16, 0, 7); g.fill(); } },
      bark: g => { speck(g, '#5c4731', ['#43331f', '#725a3e'], 3000, 3); for (let y = 0; y < 256; y += 18) { g.fillStyle = 'rgba(20,12,4,.6)'; g.fillRect(0, y, 256, 4); } for (let x = 0; x < 256; x += 32) { g.fillStyle = 'rgba(20,12,4,.35)'; g.fillRect(x, 0, 3, 256); } },
      cactus: g => { speck(g, '#45592f', ['#394b27', '#536939'], 3000, 2); for (let x = 0; x < 256; x += 32) { g.fillStyle = 'rgba(15,25,5,.5)'; g.fillRect(x, 0, 7, 256); g.fillStyle = 'rgba(220,225,180,.55)'; for (let y = 8; y < 256; y += 16) g.fillRect(x + 18, y, 2, 3); } },
    }[kind];
    const real = { stone: 'stone', rock: 'rock', bark: 'bark', soil: 'soil', snow: 'snow' }[kind];
    const map = real ? photo(real, 256, () => tex(256, 256, paint, true)) : tex(256, 256, paint, true);
    map.repeat.set(rx, ry);
    const extra = GFX.maps(map, 2.4, l => kind === 'snow' ? .55 + l * .2 : .72 + (1 - l) * .25);
    Object.values(extra).forEach(t => t.repeat.set(rx, ry));
    const m = new THREE.MeshStandardMaterial(Object.assign({ map, roughness: 1, metalness: kind === 'rust' ? .55 : 0, envMapIntensity: .55 }, extra));
    surfaces.set(key, m);
    return m;
  }
  /* soft darkening where something meets the ground */
  let contactMat;
  function contacts(list) {
    if (!list.length) return;
    contactMat = contactMat || new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      map: tex(64, 64, g => { const f = g.createRadialGradient(32, 32, 4, 32, 32, 32); f.addColorStop(0, 'rgba(0,0,0,.6)'); f.addColorStop(.6, 'rgba(0,0,0,.3)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); }) });
    root.add(new THREE.Mesh(mergeGeometries(list.map(([x, y, z, r]) => new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2).translate(x, y + .06, z))), contactMat));
  }

  /* things that belong to each place, several of them moving */
  function liveliness(roadAt, ground, built) {
    const std = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: .75, envMapIntensity: .5 }, extra));
    const n = pts.length - 1, part = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; };
    const group = (x, y, z, ry) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; root.add(g); return g; };
    // open, level ground of radius r, clear of the road and of the map's own buildings
    const taken = [];
    const site = (r, near = 8, far = 45) => {
      for (let k = 0; k < 900; k++) {
        const p = pts[(Math.random() * n) | 0], q = side(p, rand(near + r, far + r) * pick([-1, 1]));
        if (roadAt(q.x, q.z, r + (k < 600 ? 8 : 6)) || taken.some(t => Math.hypot(t.x - q.x, t.z - q.z) < t.r + r)) continue;
        let lo = 1e9, hi = -1e9, ok = true;
        for (let dx = -r; dx <= r && ok; dx += 4) for (let dz = -r; dz <= r && ok; dz += 4) {
          const key = `${Math.round((q.x + dx) / 4)},${Math.round((q.z + dz) / 4)}`, y = ground.get(key);
          if (y === undefined || (built.has(key) && built.get(key) < y + 6)) ok = false; else { lo = Math.min(lo, y); hi = Math.max(hi, y); }
        }
        const limit = k < 300 ? 2 : k < 600 ? 3.5 : 7, rise = k < 450 ? 3 : k < 750 ? 6 : 16;
        if (!ok || hi - lo > limit || hi - p.y > rise || p.y - hi > rise + 2) continue;
        const found = { x: q.x, y: hi + .15, z: q.z, r, face: Math.atan2(p.x - q.x, p.z - q.z), drop: hi - lo };
        taken.push(found);
        return found;
      }
      return null;
    };
    const pond = (s, mat, bank) => {
      // a natural, uneven shoreline
      const phase = Math.random() * 6, shore = g => { const v = g.attributes.position; for (let i = 0; i < v.count; i++) { const a = Math.atan2(v.getZ(i), v.getX(i)), k = .9 + .13 * Math.sin(3 * a + phase) + .07 * Math.sin(5 * a - phase); v.setX(i, v.getX(i) * k); v.setZ(i, v.getZ(i) * k); } g.computeVertexNormals(); return g; };
      part(root, shore(new THREE.CylinderGeometry(s.r + 1.3, s.r + 3, s.drop + .5, 48)), surface(bank, 16, 1), s.x, s.y - s.drop / 2 - .3, s.z);
      part(root, shore(new THREE.CircleGeometry(s.r, 48).rotateX(-Math.PI / 2)), mat, s.x, s.y + .02, s.z);
      // stones and reeds break up the water's edge
      const stones = [], reeds = [], edge = a => s.r * (.9 + .13 * Math.sin(3 * a + phase) + .07 * Math.sin(5 * a - phase));
      for (let i = 0, count = Math.round(s.r * 7); i < count; i++) {
        const a = i / count * 6.283 + rand(-.05, .05), d = edge(-a) + rand(-.3, 1.1), size = rand(.25, i % 9 ? .6 : 1.3);
        const q = boulder(1, .7, .6); q.scale(size, size * rand(.45, .75), size); q.rotateY(rand(0, 6.28)); q.translate(s.x + Math.cos(a) * d, s.y + size * .15, s.z - Math.sin(a) * d); stones.push(q);
      }
      root.add(new THREE.Mesh(mergeGeometries(stones), surface('rock', 2, 2)));
      if (bank === 'snow') return;
      for (let i = 0; i < 260; i++) {
        const a = Math.sin(i % 13) * 3 + rand(-.25, .25), d = edge(-a) + rand(-.5, .6), h = rand(.6, 1.7);
        reeds.push(new THREE.ConeGeometry(.035, h, 3).rotateZ(rand(-.2, .2)).translate(s.x + Math.cos(a) * d, s.y + h / 2, s.z - Math.sin(a) * d));
      }
      root.add(new THREE.Mesh(mergeGeometries(reeds), std(0x66683a, { roughness: .9 })));
    };

    // a helicopter filming the race
    const heli = group(0, 0, 0), white = std(0xe9edf2, { metalness: .5, roughness: .35 }), dark = std(0x14181f, { metalness: .85, roughness: .18 }), red = std(0x7c2226, { metalness: .55, roughness: .3 });
    part(heli, new THREE.SphereGeometry(1.7, 16, 12).scale(1, .85, 1.5), red);
    part(heli, new THREE.SphereGeometry(1.25, 14, 10), dark, 0, .15, 1.55);
    part(heli, new THREE.CylinderGeometry(.18, .45, 4.6, 8).rotateX(Math.PI / 2), white, 0, .3, -4.2);
    part(heli, bevel(.12, 1.6, .7), red, 0, .9, -6.3);
    [-1.1, 1.1].forEach(x => part(heli, bevel(.14, .14, 3.6), dark, x, -1.85, .2));
    const rotor = part(heli, bevel(11, .07, .34), dark, 0, 1.75, 0); part(rotor, bevel(.34, .07, 11), dark);
    const tail = part(heli, bevel(.06, 2, .2), dark, .25, .6, -6.4);
    const home = pts[Math.floor(n * .06)];
    anims.push(t => { const a = t * .17; heli.position.set(home.x + Math.cos(a) * 75, home.y + 34 + Math.sin(t * .7) * 2, home.z + Math.sin(a) * 75); heli.rotation.set(.1, -a, 0); rotor.rotation.y = t * 24; tail.rotation.x = t * 30; });

    // flocks of birds
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .25, 1.3, 0, -.15, 0, 0, -.25], 3)); wing.computeVertexNormals();
    const feather = new THREE.MeshBasicMaterial({ color: theme.decor === 'snow' ? 0x2b3444 : 0x23262c, side: THREE.DoubleSide });
    [.18, .52, .83].forEach((f, k) => {
      const c = pts[Math.floor(n * f)], flock = [];
      for (let i = 0; i < 9; i++) {
        const b = group(0, 0, 0);
        flock.push({ b, l: part(b, wing, feather), r: part(b, wing, feather), dx: (i - 4) * 2.4, dz: Math.abs(i - 4) * 2.2 });
        flock[i].l.scale.x = -1;
      }
      anims.push(t => { const a = t * .1 + k * 2, cx = c.x + Math.cos(a) * 90, cz = c.z + Math.sin(a) * 90;
        flock.forEach((v, i) => { v.b.position.set(cx + Math.cos(a) * v.dx + Math.sin(a) * v.dz, c.y + 30 + k * 6 + Math.sin(t * 1.3 + i) * .6, cz + Math.sin(a) * v.dx - Math.cos(a) * v.dz); v.b.rotation.y = -a; const flap = Math.sin(t * 8 + i * .7) * .55; v.l.rotation.z = -flap; v.r.rotation.z = flap; }); });
    });

    if (theme.decor === 'snow') {
      // ski lift: cabins riding a cable across the valley, high above the road
      let at0 = Math.floor(n * .42); while (at0 < n - 1 && Math.abs(pts[at0].k) > 1 / 300) at0++;
      const p = pts[at0 % n], A = side(p, -70), B = side(p, 70), yA = p.y + 17, yB = p.y + 25;
      const steel = std(0x5a6470, { metalness: .8, roughness: .4 });
      [[A, yA], [B, yB]].forEach(([q, top]) => { const h = top - p.y + 14; part(root, new THREE.CylinderGeometry(.35, .6, h, 8), steel, q.x, top - h / 2, q.z); part(root, bevel(4.6, .5, 1), steel, q.x, top, q.z).rotation.y = -p.h + Math.PI / 2; });
      const from = new THREE.Vector3(A.x, yA, A.z), to = new THREE.Vector3(B.x, yB, B.z), len = from.distanceTo(to);
      const cable = part(root, new THREE.CylinderGeometry(.07, .07, len, 5).rotateX(Math.PI / 2), steel); cable.position.lerpVectors(from, to, .5); cable.lookAt(to);
      const cabins = [0xd8232f, 0xffc400, 0x087cff, 0xd8232f, 0xffc400].map(c => { const g = group(0, 0, 0, -p.h);
        part(g, bevel(.14, 2, .14), steel, 0, -1, 0); part(g, bevel(2.2, 1.9, 2.2), std(new THREE.Color(c).multiplyScalar(.55), { metalness: .6, roughness: .3 }), 0, -2.9, 0); part(g, bevel(2.26, .7, 2.26), dark, 0, -2.6, 0); return g; });
      anims.push(t => cabins.forEach((g, i) => { let u = (t * .035 + i / 5) % 1; g.position.lerpVectors(from, to, u); }));
      // village church with a lit window
      const c = site(10, 8, 40);
      if (c) {
        const g = group(c.x, c.y, c.z, c.face), stone = surface('stone', 2, 2), snow = surface('snow', 3, 2), glow = std(0x1b2430, { metalness: .7, roughness: .12, emissive: 0xffb060, emissiveIntensity: .3 });
        contacts([[c.x, c.y, c.z, 12]]);
        part(g, bevel(7, 6, 12), stone, 0, 3, -2);
        part(g, new THREE.CylinderGeometry(0, 5.4, 3.6, 4).rotateY(Math.PI / 4).scale(.95, 1, 1.65), snow, 0, 7.7, -2);
        part(g, bevel(4, 13, 4), stone, 0, 6.5, 5.5);
        part(g, new THREE.ConeGeometry(3.2, 8, 4).rotateY(Math.PI / 4), surface('shingle', 3, 3), 0, 17, 5.5);
        const oak = surface('planks', 1, 1);
        part(g, bevel(1.7, 2.6, .12), oak, 0, 1.3, 7.54);
        part(g, new THREE.CircleGeometry(.85, 20, 0, Math.PI), oak, 0, 2.6, 7.61);
        part(g, new THREE.TorusGeometry(.92, .12, 6, 20, Math.PI), stone, 0, 2.6, 7.6);
        // clock: aged ivory dial, iron rim and two hands
        const iron = std(0x1a1a1c, { metalness: .8, roughness: .4 });
        part(g, new THREE.CircleGeometry(.85, 32), std(0xd9d3c3, { roughness: .6 }), 0, 9, 7.53);
        part(g, new THREE.TorusGeometry(.87, .08, 8, 32), iron, 0, 9, 7.55);
        part(g, bevel(.07, .62, .03), iron, 0, 9.27, 7.57);
        part(g, bevel(.45, .09, .03), iron, .19, 9, 7.57);
        [-4, -1, 2].forEach(z => [-3.53, 3.53].forEach(x => { part(g, new THREE.PlaneGeometry(1, 2.4), glow, x, 3, z - 1.5).rotation.y = Math.sign(x) * Math.PI / 2; }));
      }
      // frozen ponds that mirror the sky
      for (let i = 0; i < 2; i++) { const s = site(i ? 8 : 13, 6, 35); if (s) pond(s, std(0x6f8b99, { metalness: .6, roughness: .1, envMapIntensity: 1.3 }), 'snow'); }
      // northern lights, after dark only
      const veil = tex(512, 128, g => { for (let x = 0; x < 512; x += 2) { const wave = Math.sin(x / 41) * .5 + Math.sin(x / 17) * .3 + Math.random() * .4, top = 20 + wave * 18; const f = g.createLinearGradient(0, top, 0, 124); f.addColorStop(0, 'rgba(160,90,255,0)'); f.addColorStop(.35, `rgba(90,255,190,${.25 + Math.max(0, wave) * .5})`); f.addColorStop(1, 'rgba(40,200,160,0)'); g.fillStyle = f; g.fillRect(x, top, 2, 110); } });
      veil.wrapS = THREE.RepeatWrapping;
      [[520, 150, 0], [540, 210, 2.4]].forEach(([r, y, a]) => { const m = part(sky, new THREE.CylinderGeometry(r, r, 150, 64, 1, true, a, 2.6), new THREE.MeshBasicMaterial({ map: veil, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, blending: THREE.AdditiveBlending }), 0, y, 0); m.visible = false; nightOnly.push(m); });
      anims.push(t => { veil.offset.x = t * .006; });
    }

    if (theme.decor === 'lake') {
      // lakes with sailing boats, a jetty and a lighthouse
      const wet = std(0x163c46, { metalness: .65, roughness: .07, envMapIntensity: 1.5 });
      const ripple = paintNoise(256, (u, v) => { const a = fbm(u * 10, v * 10, 10, 10, 4), b = fbm(u * 10 + 3, v * 10, 10, 10, 4); return [128 + (a - .5) * 150, 128 + (b - .5) * 150, 255]; });
      ripple.encoding = THREE.LinearEncoding; ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping; ripple.repeat.set(3, 3); wet.normalMap = ripple; wet.normalScale.set(.05, .05);
      anims.push(t => ripple.offset.set(t * .015, t * .01));
      let first = true;
      [24, 16, 12].forEach(r => {
        const s = site(r, 6, 40) || site(r * .6, 6, 40) || site(7, 6, 60); if (!s) return;
        pond(s, wet, 'soil');
        for (let i = 0; i < (s.r > 14 ? 3 : 1); i++) {
          const boat = group(s.x, s.y, s.z), hull = std(pick([0x6e2a2c, 0x27456b, 0xbdb9ae]), { roughness: .35, metalness: .2 });
          part(boat, new THREE.CylinderGeometry(.6, .25, 3.2, 8).rotateX(Math.PI / 2).scale(1, .6, 1), hull, 0, .25, 0);
          part(boat, new THREE.CylinderGeometry(.05, .05, 4, 6), white, 0, 2.3, 0);
          const sail = new THREE.BufferGeometry(); sail.setAttribute('position', new THREE.Float32BufferAttribute([0, .8, 0, 0, 4.2, 0, 0, .8, -1.7], 3)); sail.computeVertexNormals();
          part(boat, sail, std(0xf7f5ee, { side: THREE.DoubleSide }));
          anims.push(t => { const a = t * .09 + i * 2.1, rr = s.r * (.25 + i * .18); boat.position.set(s.x + Math.cos(a) * rr, s.y + Math.sin(t * 1.6 + i) * .07, s.z + Math.sin(a) * rr); boat.rotation.y = -a; });
        }
        const deck = group(s.x, s.y, s.z, s.face); part(deck, bevel(2.4, .25, s.r * .6), surface('planks', 1, 3), 0, .25, s.r * .8);
        if (first) { first = false; const lx = s.x - Math.sin(s.face) * (s.r + .5), lz = s.z - Math.cos(s.face) * (s.r + .5), g = group(lx, s.y, lz);
          for (let i = 0; i < 5; i++) part(g, new THREE.CylinderGeometry(2.1 - i * .22 - .22, 2.1 - i * .22, 3, 14), i % 2 ? red : white, 0, 1.5 + i * 3, 0);
          part(g, new THREE.CylinderGeometry(1, 1, 1.4, 12), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }), 0, 15.7, 0); part(g, new THREE.ConeGeometry(1.4, 1.5, 12), red, 0, 17.1, 0); }
      });
    }

    if (theme.decor === 'desert') {
      // an oasis ringed with date palms
      const frond = tex(512, 128, g => {
        g.lineCap = 'round';
        for (let x = 14; x < 500; x += 4) {
          const reach = 62 * Math.sin(Math.PI * (x / 560 + .05));
          for (const side of [-1, 1]) {
            g.strokeStyle = `hsl(${62 + Math.random() * 30},${24 + Math.random() * 16}%,${15 + Math.random() * 20}%)`; g.lineWidth = 1.5 + Math.random() * 2;
            g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 14, 64 + side * reach * .45, x + rand(26, 44), 64 + side * reach * rand(.7, 1)); g.stroke();
          }
        }
        g.strokeStyle = '#6d6238'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 64); g.lineTo(505, 64); g.stroke();
      });
      const leafy = new THREE.MeshStandardMaterial({ map: frond, alphaTest: .3, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .4 }), trunk = surface('bark', 2, 5);
      const dry = leafy.clone(); dry.color.set(0xd09a62);
      const palm = (x, y, z) => { const h = rand(5, 8), g = group(x, y, z, rand(0, 6.28)), bend = rand(.3, 1.1);
        // a leaning trunk with the ragged rings left by old fronds
        const stem = new THREE.CylinderGeometry(.19, .3, h, 10, 28), w = stem.attributes.position;
        for (let j = 0; j < w.count; j++) { const t = w.getY(j) / h + .5, ring = 1 + .2 * ((t * 24) % 1); w.setXYZ(j, w.getX(j) * ring + bend * t * t, w.getY(j), w.getZ(j) * ring); }
        stem.computeVertexNormals(); part(g, stem, trunk, 0, h / 2, 0);
        contacts([[x, y + .1, z, 2.4]]);
        for (let i = 0; i < 22; i++) { const old = i > 16, arm = new THREE.Group(); arm.position.set(bend, h, 0); arm.rotation.y = i * 2.4 + rand(-.2, .2); g.add(arm); const len = rand(3, 4.2), leaf = new THREE.PlaneGeometry(len, 1.25, 10, 2).rotateX(-Math.PI / 2).translate(len / 2, 0, 0), v = leaf.attributes.position, lift = old ? rand(-.9, -.5) : rand(.1, 1.1);
          for (let j = 0; j < v.count; j++) { const x2 = v.getX(j); v.setY(j, x2 * lift - x2 * x2 * (old ? .05 : .2) - Math.abs(v.getZ(j)) * .35); }
          leaf.computeVertexNormals(); part(arm, leaf, old ? dry : leafy).castShadow = true; } };
      [15, 10].forEach(r => { const s = site(r, 6, 40) || site(r * .6, 6, 40) || site(7, 6, 60); if (!s) return;
        pond(s, std(0x24494a, { metalness: .65, roughness: .08, envMapIntensity: 1.4 }), 'soil');
        for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + rand(-.2, .2); palm(s.x + Math.cos(a) * (s.r + 1.4), s.y - .1, s.z + Math.sin(a) * (s.r + 1.4)); } });
      // nodding oil pumps
      const iron = surface('rust', 2, 2), paint = std(0x8f7126, { metalness: .55, roughness: .5 });
      for (let i = 0; i < 6; i++) {
        const s = site(6, 6, 30); if (!s) break;
        const g = group(s.x, s.y, s.z, rand(0, 6.28));
        contacts([[s.x, s.y, s.z, 5]]);
        part(g, bevel(2.6, .5, 8), iron, 0, .25, 0);
        [-.8, .8].forEach(x => part(g, bevel(.3, 5, .3), paint, x, 2.6, 0).rotation.z = x * .14);
        const beam = new THREE.Group(); beam.position.y = 5.1; g.add(beam);
        part(beam, bevel(.55, .6, 7.6), paint);
        part(beam, new THREE.CylinderGeometry(1, 1, .7, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), iron, 0, -.2, 3.9);
        part(g, new THREE.CylinderGeometry(.08, .08, 3.4, 6), iron, 0, 2, 4.6);
        anims.push(t => { beam.rotation.x = Math.sin(t * 1.4 + i) * .24; });
      }
    }
    root.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial && !o.isInstancedMesh && o.geometry.type !== 'CircleGeometry' && o.parent !== root && o.parent !== sky) o.castShadow = o.receiveShadow = true; });
    return taken;
  }

  function landmarks(plot, roadAt) {
    // catch fencing on the straights, as at a real circuit
    const mesh = tex(64, 64, g => { g.strokeStyle = 'rgba(200,206,212,.95)'; g.lineWidth = 2.5; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } }, true);
    mesh.repeat.set(3, 1);
    const wire = new THREE.MeshBasicMaterial({ map: mesh, color: 0x656c75, alphaTest: .25, side: THREE.DoubleSide }), post = new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: .4, metalness: .8 });
    const fencePosts = [];
    let from = -1;
    for (let i = 0; i < pts.length; i++) {
      const straight = i < pts.length - 1 && Math.abs(pts[i].k) < 1 / 220 && (i / 34 | 0) % 2 === 0;
      if (straight && from < 0) from = i;
      if (!straight && from >= 0) {
        if (i - from > 6) [-1, 1].forEach(s => {
          const o = s * (HALF + 1.45);
          root.add(ribbon(from, i, o, o, 1.05, 3.3, wire, 2.2), ribbon(from, i, o, o, 3.28, 3.38, post, 4));
          for (let j = from; j <= i; j++) { const q = side(pts[j], o); fencePosts.push({ x: q.x, y: pts[j].y + 1.7, z: q.z }); }
        });
        from = -1;
      }
    }
    instanced(root, new THREE.CylinderGeometry(.05, .06, 3.4, 5), post, fencePosts);
    const std = (color, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: .85, envMapIntensity: .4 }, extra));
    const n = pts.length - 1, spot = (i, o) => { const p = pts[i % n], q = side(p, o); return { p, x: q.x, z: q.z, y: p.y }; };
    const clearOf = (x, z, r) => !roadAt(x, z, r);
    const bake = (geos, mat, shadow) => { if (!geos.length) return; const mesh = new THREE.Mesh(mergeGeometries(geos), mat); mesh.castShadow = !!shadow; mesh.receiveShadow = true; root.add(mesh); };
    const place = (g, x, y, z, ry) => g.rotateY(ry || 0).translate(x, y, z);

    // flags in team colours along the straights
    const poles = [], cloth = [[], [], []];
    for (let i = 14, k = 0; i < n; i += 9) {
      if (Math.abs(pts[i].k) > 1 / 200) continue;
      const q = spot(i, (k % 2 ? 1 : -1) * (HALF + 3)), f = -q.p.h;
      poles.push(place(new THREE.CylinderGeometry(.07, .09, 6, 6), q.x, q.y + 3, q.z));
      cloth[k++ % 3].push(place(new THREE.PlaneGeometry(.95, 3.4).translate(.55, 0, 0), q.x, q.y + 4.2, q.z, f));
    }
    bake(poles, std(0xc9ced6, { metalness: .8, roughness: .35 }));
    [0x5e2326, 0x1f344f, 0xb9b4a8].forEach((c, i) => bake(cloth[i], std(c, { side: THREE.DoubleSide, roughness: .95 }), true));

    if (theme.decor === 'snow') {
      // ploughed snow banks, then log cabins with lit windows
      const banks = [];
      for (let i = 0; i < n; i += 2) [-1, 1].forEach(s => {
        const q = spot(i, s * (HALF + 2.5 + Math.random() * .8));
        if (clearOf(q.x, q.z, HALF + 1.9)) banks.push(place(new THREE.SphereGeometry(1, 7, 5).scale(rand(.8, 1.3), rand(.35, .75), rand(2.4, 3.6)), q.x, q.y - .05, q.z, -q.p.h));
      });
      bake(banks, surface('snow', 2, 3));
    }
    if (theme.decor === 'snow' || theme.decor === 'lake') {
      const walls = [], roofs = [], glass = [], grounded = [], snowy = theme.decor === 'snow';
      plot(16, HALF + 12, HALF + 40, 30, (c, x, y, z) => {
        const ry = rand(0, 6.28);
        grounded.push([x, y, z, 6.5]);
        walls.push(place(bevel(7, 3.6, 5.4), x, y + 1.5, z, ry));
        roofs.push(place(new THREE.ConeGeometry(5.6, 2.8, 4).rotateY(Math.PI / 4).scale(1, 1, .82), x, y + 4.7, z, ry));
        [-1.9, 1.9].forEach(dx => [-1, 1].forEach(dz => glass.push(place(bevel(1.2, 1.1, .08).translate(dx, 0, dz * 2.73), x, y + 1.8, z, ry))));
      });
      bake(walls, surface(snowy ? 'planks' : 'plaster', 2, 1), true);
      contacts(grounded);
      bake(roofs, surface(snowy ? 'snow' : 'tiles', 4, 2), true);
      bake(glass, std(0x1b2430, { metalness: .7, roughness: .1, emissive: 0xffb060, emissiveIntensity: .25 }));
    }
    if (theme.decor === 'lake') {
      // meadows of flowers
      const heads = [[], [], []];
      for (let k = 0; k < 260; k++) {
        const i = (Math.random() * n) | 0, q = spot(i, pick([-1, 1]) * rand(HALF + 2.2, HALF + 5));
        if (!clearOf(q.x, q.z, HALF + 1.9)) continue;
        const list = heads[k % 3];
        for (let f = 0; f < 6; f++) list.push(place(new THREE.IcosahedronGeometry(.14, 0), q.x + rand(-1.2, 1.2), q.y + rand(.25, .5), q.z + rand(-1.2, 1.2)));
      }
      [0xb89a3a, 0x8e4a5e, 0xc9c6cc].forEach((c, i) => bake(heads[i], std(c, { roughness: .95 })));
    }
    if (theme.decor === 'desert') {
      // red mesas on the horizon
      const mesas = [];
      for (let k = 0; k < 60 && mesas.length < 18; k++) {
        const q = spot((k * 37) % n, (k % 2 ? 1 : -1) * rand(130, 260)), r = rand(16, 34);
        if (!clearOf(q.x, q.z, r + 70)) continue;
        const h = rand(30, 62);
        // eroded: ragged ledges, no two sides alike
        const rock = new THREE.CylinderGeometry(r * .55, r * 1.08, h, 26, 10), v = rock.attributes.position;
        for (let j = 0; j < v.count; j++) { const a2 = Math.atan2(v.getZ(j), v.getX(j)), t = v.getY(j) / h + .5, k2 = 1 + .14 * Math.sin(a2 * 5 + mesas.length) + .09 * Math.sin(a2 * 11 + t * 9) + .07 * Math.sin(t * 23 + mesas.length); v.setX(j, v.getX(j) * k2); v.setZ(j, v.getZ(j) * k2); }
        rock.computeVertexNormals();
        mesas.push(place(rock, q.x, map.floor + h / 2 - 2, q.z, rand(0, 6)));
      }
      bake(mesas, surface('rock', 5, 1));
      // natural rock arches over the road
      const arches = [];
      let last = -999;
      for (let i = 60; i < n && arches.length < 2 * 3; i++) {
        if (i - last < n / 3.4 || Math.abs(pts[i].k) > 1 / 400) continue;
        last = i;
        const q = spot(i, 0);
        arches.push(place(new THREE.TorusGeometry(HALF + 4.6, 2.3, 7, 22, Math.PI), q.x, q.y - .5, q.z, -q.p.h));
        [-1, 1].forEach(s => { const f = spot(i, s * (HALF + 5.4)); arches.push(place(new THREE.DodecahedronGeometry(3.4, 0), f.x, f.y + .8, f.z, rand(0, 6))); });
      }
      bake(arches.map(g => g.index ? g.toNonIndexed() : g), surface('rock', 6, 1), true);
    }
  }

  /* one shared surface treatment: uneven gloss, fine bumps, dirt and rain streaks */
  const weatherMap = { value: null };
  const weather = sh => {
    sh.uniforms.wearMap = weatherMap;
    sh.vertexShader = 'varying vec3 vWear;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wearAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wearAt = instanceMatrix * wearAt;
      #endif
      vWear = (modelMatrix * wearAt).xyz;`);
    sh.fragmentShader = 'uniform sampler2D wearMap; varying vec3 vWear;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 wallAt = vec2(vWear.x + vWear.z, vWear.y);
        float blotch = texture2D(wearMap, wallAt / 7.3).g, fine = texture2D(wearMap, wallAt / 0.9 + vWear.xz / 3.1).g;
        float streak = texture2D(wearMap, vec2((vWear.x + vWear.z) / 2.3, vWear.y / 19.0)).g;
        diffuseColor.rgb *= 0.86 + 0.28 * fine;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.52, 0.44), smoothstep(0.52, 0.74, blotch) * 0.7);
        diffuseColor.rgb *= 1.0 - smoothstep(0.55, 0.8, streak) * 0.22;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (blotch - 0.5) * 0.7 + (fine - 0.5) * 0.3, 0.07, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float relief = (fine * 0.6 + blotch * 0.4) * 0.035;
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1) * faceDirection;
          vec3 slope = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2);
          normal = normalize(abs(det) * normal - slope);
        }`);
  };
  function weatherAll() {
    weatherMap.value = paintNoise(256, (u, v) => { const n = fbm(u * 8, v * 8, 8, 8, 5) * 255; return [n, n, n]; });
    weatherMap.value.encoding = THREE.LinearEncoding;
    const seen = new Set();
    root.traverse(o => {
      for (const m of [].concat(o.material || [])) {
        if (seen.has(m) || !m.isMeshStandardMaterial) continue;
        seen.add(m);
        if (m.transparent || m.alphaTest > 0 || m.hasOwnProperty('onBeforeCompile')) continue;
        m.onBeforeCompile = weather; m.needsUpdate = true;
      }
    });
  }

  /* ---------- decals and modular trackside pieces ---------- */
  function buildDetails() {
    const decalMat = map_ => new THREE.MeshBasicMaterial({ map: map_, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    // rubber left by hard braking and cornering
    const skid = tex(64, 512, g => {
      for (const x of [14, 46]) for (let y = 0; y < 512; y += 2) {
        const a = Math.sin(Math.PI * y / 512) * (.34 + Math.random() * .2);
        g.fillStyle = `rgba(8,8,9,${a})`; g.fillRect(x + Math.sin(y / 90) * 4 - 4, y, 7 + Math.random() * 2, 2);
      }
    });
    const stain = tex(128, 128, g => {
      for (let i = 0; i < 46; i++) {
        const x = 64 + rand(-34, 34) * Math.random(), y = 64 + rand(-40, 40) * Math.random(), r = rand(3, 20), f = g.createRadialGradient(x, y, 0, x, y, r);
        f.addColorStop(0, 'rgba(6,5,4,.3)'); f.addColorStop(1, 'rgba(6,5,4,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    const skids_ = [], stains = [], flat = (p, off, w, l, yaw) => {
      const q = side(p, off), geo = new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2);
      return geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(q.x, p.y + .06, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan(p.g || 0), -p.h + (yaw || 0), 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    };
    for (let i = 12; i < pts.length - 12; i += 5) {
      const p = pts[i];
      if (Math.abs(p.k) > 1 / 120 && Math.random() < .5) skids_.push(flat(p, rand(-HALF + 2.5, HALF - 2.5), 2, rand(9, 17), rand(-.09, .09)));
      else if (Math.random() < .12) stains.push(flat(p, rand(-HALF + 2, HALF - 2), rand(1.4, 3), rand(2, 4.5), rand(0, 6)));
    }
    for (let n = 0; n < skids_.length; n += 24) root.add(new THREE.Mesh(mergeGeometries(skids_.slice(n, n + 24)), decalMat(skid)));
    for (let n = 0; n < stains.length; n += 24) root.add(new THREE.Mesh(mergeGeometries(stains.slice(n, n + 24)), decalMat(stain)));

    // concrete barrier modules with chamfered faces, joints and reflectors behind the rail
    if (theme.rails === false) return;
    const profile = new THREE.Shape();
    [[-.36, 0], [.36, 0], [.36, .16], [.2, .34], [.13, .9], [.08, .96], [-.08, .96], [-.13, .9], [-.2, .34], [-.36, .16]].forEach(([x, y], i) => i ? profile.lineTo(x, y) : profile.moveTo(x, y));
    const block = new THREE.ExtrudeGeometry(profile, { depth: 2.5, bevelEnabled: true, bevelThickness: .045, bevelSize: .04, bevelSegments: 1 }).translate(0, 0, -1.25);
    const concrete = new THREE.MeshStandardMaterial(Object.assign({ color: 0xaaa69d, roughness: .9, envMapIntensity: .4 }));
    const blocks = [], studs = [[], []];
    pts.forEach((p, i) => {
      if (p.tag || i % 2) return;
      [-1, 1].forEach(s => { const q = side(p, s * (HALF + .9)); studs[s > 0 ? 0 : 1].push({ x: q.x - Math.cos(p.h) * s * .06, y: p.y + .82, z: q.z - Math.sin(p.h) * s * .06, ry: -p.h }); });
    });
    for (let s = 20; s < pts.length * STEP - 20; s += 2.8) {
      const p = at(s), i = Math.round(s / STEP) % pts.length;
      if (pts[i].tag || Math.abs(p.k) > 1 / 110 || Math.floor(s / 170) % 3) continue;      // runs of blocks on some straights
      const sd = Math.floor(s / 340) % 2 ? 1 : -1, q = side(p, sd * (HALF + 1.5));
      if (pts.some((o, j) => Math.abs(j - i) > 16 && Math.hypot(o.x - q.x, o.z - q.z) < HALF + 1)) continue;
      blocks.push({ x: q.x, y: p.y - .04, z: q.z, ry: -p.h, rx: Math.atan(p.g || 0), order: 'YXZ' });
    }
    for (let n = 0; n < blocks.length; n += 30) instanced(root, block, concrete, blocks.slice(n, n + 30), true);
    studs.forEach((list, n) => { for (let a = 0; a < list.length; a += 60) instanced(root, new THREE.BoxGeometry(.05, .09, .14), new THREE.MeshBasicMaterial({ color: n ? 0xd8d4c4 : 0xb8301c }), list.slice(a, a + 60)); });
  }

  function build() {
    if (built) return;
    built = true;
    if (!map) { computeHeights(); carveLakes(); }
    root = new THREE.Group(); World.scene.add(root);
    buildSky(); root.add(sky);
    if (map) { buildImported(); buildRoad(); buildRaceDress(); buildExtras(); }
    else { buildTerrain(); buildLakes(); buildRoad(); buildBridgeAndTunnel(); buildWaterfall(); buildNature(); buildRaceDress(); buildExtras(); buildCity(); buildSigns(); }
    buildDetails(); weatherAll();
    smoke = makeParticles(220, 1.5, false); sparks = makeParticles(420, .45, true);
    World.scene.add(smoke.points, sparks.points);
  }

  function light() {
    if (!built) return;              // start() lights the scene once it exists
    const night = k.night();
    World.theme(night ? 0x070a1c : 0x1a1450, night, 'day');
    World.rain.visible = false;
    if (theme.mist) GFX.fogLow[0] = night ? .46 : theme.mist;
    const haze = new THREE.Color(night ? 0x0d1226 : theme.haze || 0xc2d3e3);
    World.scene.fog.color.copy(haze); World.scene.background.copy(haze);
    World.scene.fog.near = night ? 60 : theme.near || 200; World.scene.fog.far = night ? 420 : theme.far || 820;
    World.rimA.intensity = World.rimB.intensity = night ? .6 : .15;
    sky.material.map = textures.sky[night ? 1 : 0];
    cloudAmount.value = night ? 0 : 1;
    ranges.forEach(m => m.material.color.setRGB(night ? .09 : 1, night ? .11 : 1, night ? .22 : 1));
    Object.assign(textures.road, { roughness: night ? .22 : .62, metalness: night ? .55 : .12, envMapIntensity: night ? 1.8 : .4 });
    lightPools.visible = night;
    nightOnly.forEach(m => { m.visible = m.userData.day ? !night : night; });
    arches.forEach(m => { m.visible = night && !map; });
    if (paneMat) { paneMat.color.set(night ? 0xffc879 : 0x243240); paneMat.emissive.set(night ? 0xb8742c : 0x000000); }
    if (O.beam) O.beam.visible = night;
    railNeon.forEach(m => { m.visible = true; });                 // lit edge strips day and night
    if (night) { World.hemi.intensity = .55; World.key.intensity = .75; }        // moonlight, so the slopes can still be read
    Object.assign(lampGlow.material, { size: night ? 7 : 4, opacity: night ? 1 : .85 });
    edgeGlow.forEach(m => Object.assign(m.material, { size: night ? 3.4 : 1.7, opacity: night ? 1 : .8 }));
    [...neonMats, ...railNeon].forEach((m, i) => { const n = i % 2; m.color.set(n ? 0xffb347 : 0x7fdcff).multiplyScalar(night ? 2.4 : 1.5); });
  }

  /* ---------- the race ---------- */
  const O = {
    // what the wet-road mirror needs: the road plane under the car, and what to leave out of it
    mirror() {
      const p = at(this.s);
      // no mirror pass out on the highway, where the road is dry
      const local = this.s % LENGTH;
      return { off: map ? !theme.sheen : local < wetSpan[0] - 220 || local > wetSpan[1] + 50, point: new THREE.Vector3(p.x, p.y + .02, p.z), normal: new THREE.Vector3(-p.g * Math.sin(p.h), 1, p.g * Math.cos(p.h)),
        hidden: [textures.road, ...undergrowth, smoke.points, sparks.points] };
    },
    kind: 'mountain', active: false, car: null, x: 0, z: 0, h: 0, speed: 0, nitro: 1, coins: 0, boost: false, rivals: [], flames: [], light,

    start(carDef, color, perf) {
      build();
      this.stop();
      this.active = true; this.perf = perf; root.visible = smoke.points.visible = sparks.points.visible = true;
      light();
      this.car = buildCar(carDef.shape, color);
      k.neon(this.car, k.carId());
      setBraking(this.car, false);
      this.car.rotation.order = 'YXZ';
      this.beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 22).rotateX(-Math.PI / 2).translate(0, .09, -13),
        new THREE.MeshBasicMaterial({ map: tex(128, 256, g => {
          for (const x of [46, 82]) { g.save(); g.translate(x, 148); g.scale(1, 3); const f = g.createRadialGradient(0, 0, 2, 0, 0, 34); f.addColorStop(0, 'rgba(215,232,255,.55)'); f.addColorStop(1, 'rgba(160,195,255,0)'); g.fillStyle = f; g.fillRect(-40, -40, 80, 80); g.restore(); }
        }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
      this.beam.visible = k.night();
      this.car.add(this.beam);
      this.flames = this.car.userData.exhausts.map(pos => { const f = makeFlame(); f.position.copy(pos); this.car.userData.body.add(f); return f; });
      World.scene.add(this.car);
      Object.assign(this, { s: START - 34, off: -2.6, speed: 0, vx: 0, nitro: 1, coins: 0, camH: null, rel: 0, shake: 0, timer: 3.2, count: 4, state: 'countdown', elapsed: 0, pad: 0, place: 1, lap: 1, driftScore: 0, top: 0, endWait: 0, spin: 0, shove: 0, sus: null });
      this.rivals = k.field().map(({ def, color: paint }, i) => {
        const mesh = buildCar(def.shape, paint); mesh.rotation.order = 'YXZ'; setBraking(mesh, false); World.scene.add(mesh);
        const lane = [2.9, -2.9, 8.4, -8.4][i % 4];
        const flames = mesh.userData.exhausts.map(pos => { const f = makeFlame(); f.position.copy(pos); f.visible = false; mesh.userData.body.add(f); return f; });
        return { mesh, flames, burst: 0, wait: .5 + Math.random() * 2, pad: 0, s: START - 24 + Math.floor((i + 1) / 2) * 7.5 - (i % 2 ? 7.5 : 0), off: lane, lane, speed: 0, pace: .92 + i * .021, time: 0 };
      });
      this.pose();
    },
    stop() {
      if (this.car) { World.scene.remove(this.car); disposeObject(this.car); this.car = null; }
      this.rivals.forEach(r => { World.scene.remove(r.mesh); disposeObject(r.mesh); });
      this.rivals = [];
      if (root) { root.visible = smoke.points.visible = sparks.points.visible = false; smoke.clear(); sparks.clear(); }
      this.active = false;
    },

    bend(d) { return at(this.s + d).k; },
    place3(mesh, s, off, rel) {
      const p = at(s), q = side(p, off);
      mesh.position.set(q.x, p.y + .03, q.z);
      mesh.rotation.set(Math.atan(p.g), -p.h + rel, 0);
      return p;
    },
    pose() {
      const p = this.place3(this.car, this.s, this.off, this.rel);
      this.x = this.car.position.x; this.z = this.car.position.z; this.y = this.car.position.y; this.h = -p.h; this.slope = p.g;
      this.rivals.forEach(r => { this.place3(r.mesh, r.s, r.off, r.yaw || 0); const d = wrap(r.s - this.s); r.mesh.visible = !r.gone && d > -60 && d < 320; });
      chunks.forEach(c => { c.g.visible = Math.hypot(c.mid.x - this.x, c.mid.z - this.z) < (coarse ? 320 : 430); });
      sky.position.set(this.x, this.y - 25, this.z);
      // the sun stays on the same side of the sky; the dome turns so its painted sun matches
      sky.rotation.y = Math.PI * .75;
    },

    update(dt, auto) {
      const p = this.perf, here = at(this.s);
      const racing = this.state === 'racing';
      if (this.state === 'countdown') {
        this.timer -= dt;
        const n = Math.ceil(this.timer);
        if (n !== this.count && n <= 3) { this.count = n; k.countdown(n > 0 ? String(n) : 'GO!'); Sound.beep(n <= 0); }
        if (this.timer <= 0) { this.state = 'racing'; this.speed = 0; this.ang = 0; this.turn = 0; k.message('HOLD GAS · STEER EVERY TURN'); setTimeout(() => k.countdown(''), 600); }
      }
      const steer = racing ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0;
      const sus = this.sus || (this.sus = { heave: [0, 0], pitch: [0, 0], roll: [0, 0], sway: [0, 0] });
      // a knock leaves the car spinning and sliding for a moment
      this.spin = damp(this.spin || 0, 0, 4.5, dt); this.shove = damp(this.shove || 0, 0, 3.5, dt);
      const brake = racing && input.brake;
      if (racing && pads.some(pad => Math.abs(wrap(pad.s - this.s)) < 5 && Math.abs(pad.off - this.off) < 2.4)) {
        if (!(this.pad > 0)) { Sound.nitroStart(); k.message('BOOST!'); }
        this.pad = 1.5; this.nitro = Math.min(1, this.nitro + dt * 2);
      }
      this.pad = (this.pad || 0) - dt;
      const boost = racing && !brake && ((input.nitro && this.nitro > .05) || this.pad > 0);
      this.boost = boost;
      this.nitro = clamp(this.nitro + dt * (input.nitro && boost && this.pad <= 0 ? -.24 : .11), 0, 1);
      // corners push the car to the outside; drifting holds a tighter line
      const drifting = !!(racing && (input.drift || brake) && steer && this.speed > 18);
      // free steering: the road bends away unless you turn with it
      const grip = (drifting ? 66 : 52) / Math.max(this.speed, 1), rate = Math.min(1.2, grip + (steer && steer === Math.sign(here.k) ? Math.abs(here.k) * this.speed * .6 : 0)) * clamp(this.speed / 9, 0, 1);
      this.turn = damp(this.turn || 0, steer * rate, steer ? 5 : 12, dt);
      const push = -this.turn * this.speed * .5;                 // sideways load, for lean and tyre scrub
      const top = p.top * (boost ? p.boost : 1);
      if (racing) {
        if (brake) this.speed -= p.brake * (steer ? .7 : 1) * dt;
        else if ((input.up || auto || boost) && this.speed < top) this.speed += p.accel * (boost ? 2.8 : 1) * (1.15 - .75 * this.speed / top) * dt;
        else this.speed -= (this.speed > top ? 14 : 5) * dt;
        if (Math.abs(this.turn) * this.speed > 66 && Math.abs(here.k) * this.speed * this.speed > 48) this.speed -= (drifting ? 3 : 7) * dt;   // tyres scrub speed in a hard turn
        // too fast for the bend: the tyres wash off speed (less if you are turning into it)
        const bendNow = Math.max(Math.abs(here.k), Math.abs(at(this.s + 14).k)), holds = Math.sqrt((steer && steer === Math.sign(here.k) ? 76 : 52) / Math.max(bendNow, .0005));
        if (this.speed > holds) this.speed = damp(this.speed, holds, 1.6, dt);
        this.speed -= here.g * 14 * dt;                          // hills slow you going up, push you going down
        this.speed = clamp(this.speed, 0, 250 / 3.6);   // nothing goes past 250 km/h
      } else if (this.state !== 'countdown') this.speed = damp(this.speed, this.s > FINISH + 110 ? 0 : 16, 1.6, dt);

      if (racing) {
        // the buttons steer; the only help is at the sides
        let ang = (this.ang || 0) + (this.turn + this.spin - here.k * this.speed) * dt;   // no auto turn: bends are the player's job
        if (!steer && Math.abs(here.k) < .002) ang = damp(ang, 0, 1.6, dt);   // wheel centres on straights only
        // save only at the sides: the speed towards the barrier shrinks to nothing as the gap closes
        const way = Math.sign(this.off), room = LIMIT - .3 - Math.abs(this.off), safe = Math.max(0, room) * 2.2;
        if (room < 2.5 && this.speed * Math.sin(ang) * way > safe) {
          ang = way * Math.asin(clamp(safe / Math.max(this.speed, 1), 0, 1));
          if (this.vx * way > safe + 1.5) this.vx = way * (safe + 1.5);
          this.speed *= 1 - .3 * dt;   // leaning on the edge costs a little speed
        }
        this.ang = clamp(ang, -1.15, 1.15);
      }
      else this.ang = damp(this.ang || 0, 0, 2.5, dt);        // after the flag the car is driven for you
      this.vx = damp(this.vx, this.speed * Math.sin(this.ang), drifting ? 6 : 14, dt);
      this.off += (this.vx + this.shove) * dt;
      if (Math.abs(this.off) > LIMIT) {
        const dir = Math.sign(this.off), hit = (this.vx + this.shove) * dir;
        this.off = dir * LIMIT;
        if (hit > 3) {                                        // a real impact: scrub speed, bounce, shake the car
          const power = clamp(hit / 20, .15, 1);
          Sound.crash(); this.speed *= 1 - clamp(hit / 30, .18, .6);
          this.jolt(power, -dir, .6);
          this.shove = -dir * hit * .35;
        }
        if (this.ang * dir > 0) this.ang *= -.12;             // the barrier turns the nose back along the road
        if (hit > 0) {
          this.vx = -dir * Math.min(5, hit * .35); this.speed *= 1 - 1.1 * dt;
          const q = side(here, dir * (HALF + .7));
          for (let i = 0; i < 4; i++) sparks.emit(q.x, here.y + rand(.3, .9), q.z, rand(-4, 4), rand(0, 4), rand(-4, 4), 0xffb040, .35);
        }
      }
      this.s += this.speed * Math.cos(this.ang) * dt;
      this.rel = damp(this.rel, -this.ang - (drifting ? steer * .3 : 0), 12, dt);
      this.pose();

      const u = this.car.userData, f = { x: -Math.sin(this.car.rotation.y), z: -Math.cos(this.car.rotation.y) };
      if (drifting) {
        for (const o of [-.82, .82]) smoke.emit(this.x - f.x * 1.6 - f.z * o, this.y + .3, this.z - f.z * 1.6 + f.x * o, rand(-1, 1), rand(.5, 1.8), rand(-1, 1), 0xd8d2cc, .9);
        this.driftScore += this.speed * dt * 5;
        this.nitro = clamp(this.nitro + dt * .14, 0, 1);
      } else if (this.driftScore) {
        if (this.driftScore > 60) { const c = Math.floor(this.driftScore / 60) * 5; this.coins += c; k.earn(c); k.message(`DRIFT ${fmt(this.driftScore)} · +${c} COINS`); }
        this.driftScore = 0;
      }
      u.wheels.forEach((w, i) => { w.userData.spin.rotation.x -= this.speed * dt / .38; if (i < 2) w.rotation.y = damp(w.rotation.y, -steer * .35 * (drifting ? -1 : 1), 10, dt); });
      // sprung body: it leans, dives and settles with a little overshoot, like a real suspension
      const spring = (q, target, stiff, drag) => { const h = Math.min(dt, .033); q[1] += ((target - q[0]) * stiff - q[1] * drag) * h; q[0] += q[1] * h; return q[0]; };
      u.body.rotation.z = clamp(spring(sus.roll, clamp(-push * .0016 + steer * .012, -.065, .065), 110, 9), -.14, .14);
      // weight transfer: the nose lifts under power and dives under braking
      const accel = (this.speed - (this.was ?? this.speed)) / Math.max(dt, .001); this.was = this.speed;
      u.body.rotation.x = clamp(spring(sus.pitch, clamp(accel * .0022, -.045, .032), 90, 9), -.1, .1);
      // riding the kerbs rattles the car
      const kerb = Math.abs(this.off) > HALF - 1.6 && Math.abs(here.k) > 1 / 140 && this.speed > 8;
      if (kerb) this.shake = Math.max(this.shake, .12);
      u.body.position.y = spring(sus.heave, 0, 140, 10) * .09 + Math.sin(this.s * 1.9) * .007 * clamp(this.speed / 50, 0, 1) + (kerb ? Math.sin(this.s * 7) * .024 : 0);
      spring(sus.sway, 0, 90, 11);
      setBraking(this.car, brake);
      this.flames.forEach(fl => { fl.visible = boost; fl.scale.set(rand(.85, 1.2), rand(.85, 1.2), rand(.75, 1.35)); });

      this.drive(dt);
      smoke.update(dt); sparks.update(dt);
      padMat.map.offset.y -= dt * 1.4;
      if (wheel) wheel.rotation.z += dt * .12;
      mills.forEach((m, i) => { m.rotation.z += dt * (1 + i % 3 * .25); });
      anims.forEach(f => f(performance.now() / 1000));
      // fireworks over the finish line
      if (this.s > FINISH - 90 && Math.random() < .25) {
        const q = side(at(FINISH), rand(-14, 14)), y = at(FINISH).y + rand(9, 18), colour = pick([0xff3366, 0x33e1ff, 0xffd23f, 0x7dff6b, 0xc77dff]);
        for (let i = 0; i < 26; i++) sparks.emit(q.x, y, q.z, rand(-9, 9), rand(-6, 9), rand(-9, 9), colour, rand(.5, 1.1));
      }
      if (water) water.falls.offset.y += dt * .9;
      cloudDrift.value += dt * .0012;
      Sound.engine(this.state !== 'done', this.speed / p.top, boost, drifting);
      this.shake = Math.max(0, this.shake - dt * 2.2);
      this.rules(dt);
    },

    /* a knock: the suspension, the camera and the phone all feel it (side: -1 left … 1 right; front: nose first) */
    jolt(power, side, front) {
      const q = this.sus; if (!q) return;
      q.roll[1] += side * power * 1.5; q.pitch[1] -= front * power * 1.1; q.heave[1] += power * 7;
      q.sway[1] += side * power * 6 + rand(-1, 1) * power * 2;
      this.spin = (this.spin || 0) + side * power * .12;
      this.shake = Math.max(this.shake, power);
      if (navigator.vibrate) try { navigator.vibrate(Math.round(30 + power * 140)); } catch (err) { /* not allowed */ }
    },

    drive(dt) {
      const moving = this.state !== 'countdown';
      if (moving && this.state !== 'done') this.elapsed += dt;
      for (const r of this.rivals) {
        const now = at(r.s), ahead = at(r.s + 34);
        const bend = Math.max(Math.abs(now.k), Math.abs(ahead.k));
        const corner = Math.sqrt((56 + r.pace * 22) / Math.max(bend, .0005));
        const gap = r.s - this.s, band = clamp(1 - gap / 300, .95, 1.22);      // chase when behind, ease a little in front
        // rivals fire their boosters on straights, and use the pads too
        if (moving && r.burst <= 0 && (r.wait -= dt) <= 0 && bend < 1 / 160) { r.burst = 3.6; r.wait = 1.5 + Math.random() * 3; }
        if (pads.some(pad => Math.abs(wrap(pad.s - r.s)) < 5 && Math.abs(pad.off - r.off) < 2.4)) r.pad = 1.3;
        r.burst -= dt; r.pad -= dt;
        const turbo = moving && (r.burst > 0 || r.pad > 0) && bend < 1 / 90;
        r.flames.forEach(f => { f.visible = turbo; f.scale.set(rand(.85, 1.2), rand(.85, 1.2), rand(.8, 1.4)); });
        const target = moving ? Math.min(this.perf.top * Math.min(.96 * r.pace * band * (turbo ? 1.18 : 1), 1.21), corner * (turbo ? 1.1 : 1)) * (r.s > FINISH + 90 ? 0 : 1) : 0;
        r.speed = damp(r.speed, target, target < r.speed ? 2.2 : turbo ? 2.6 : 1.5, dt);
        r.s += r.speed * dt;
        r.gone = r.s > FINISH + 60;       // finished cars leave the circuit
        let want = clamp(ahead.k * 150, -1.4, 1.4) + r.lane;
        const blocker = [...this.rivals, { s: this.s, off: this.off, speed: this.speed }].find(o => o !== r && !o.gone && wrap(o.s - r.s) > 0 && wrap(o.s - r.s) < 11 && Math.abs(o.off - r.off) < 2.4);
        if (blocker) want = blocker.off + (blocker.off > 0 ? -3.4 : 3.4);
        // a driver leaves room for a car alongside instead of leaning on it
        if (Math.abs(wrap(this.s - r.s)) < 6.5 && Math.abs(want - this.off) < 2.6) { const away = Math.sign(r.off - this.off) || 1; want = this.off + away * 2.7; if (Math.abs(want) > LIMIT) want = this.off - away * 2.7; }
        const before = r.off;
        r.kick = damp(r.kick || 0, 0, 3, dt);
        r.off = clamp(damp(r.off, clamp(want, -LIMIT, LIMIT), 1.8, dt) + r.kick * dt, -LIMIT, LIMIT);
        r.yaw = -Math.atan((r.off - before) / dt / Math.max(r.speed, 12));
        for (const o of this.rivals) { const d = wrap(o.s - r.s); if (o !== r && !o.gone && Math.abs(o.off - r.off) < 1.9 && d >= 0 && d < 4.6) { r.speed = Math.min(r.speed, o.speed); r.s += d - 4.6; } }
        if (!r.time && r.s >= FINISH) r.time = this.elapsed;
        r.mesh.userData.wheels.forEach(w => { w.userData.spin.rotation.x -= r.speed * dt / .38; });
        r.wob = (r.wob || 0) * Math.exp(-4 * dt);
        r.mesh.userData.body.rotation.z = damp(r.mesh.userData.body.rotation.z, clamp(now.k * r.speed * r.speed * .0008, -.06, .06), 6, dt) + r.wob * Math.sin(this.elapsed * 16) * .012;
        // contact between two cars of equal weight: momentum passes from one to the other
        const dx = r.off - this.off, dz = wrap(r.s - this.s);
        if (moving && !r.gone && Math.abs(dz) < 4.4 && Math.abs(dx) < 1.95) {
          const dir = Math.sign(dx) || 1, ahead = dz >= 0 ? 1 : -1, sideOn = 1.95 - Math.abs(dx) < (4.4 - Math.abs(dz)) * .6;
          let impact = 0;
          if (sideOn) {
            const closing = Math.max(0, ((this.vx + this.shove) - (r.kick || 0)) * dir);
            impact = closing + .8;
            r.kick = dir * (closing * .55 + 1.6); this.shove = -dir * (closing * .22 + .4); this.spin += -dir * Math.min(.12, closing * .012);
            const gap = 1.96 - Math.abs(dx); r.off = clamp(r.off + dir * gap * .5, -LIMIT, LIMIT); this.off = clamp(this.off - dir * gap * .5, -LIMIT, LIMIT);
          } else {
            const closing = (this.speed - r.speed) * ahead;
            if (closing > 0) {
              impact = closing;
              this.speed = Math.max(0, this.speed - ahead * closing * .7); r.speed = Math.max(0, r.speed + ahead * closing * .65);
              this.spin += -dir * Math.min(.15, closing * .008);
            }
            r.s += ahead * Math.min(.4, 4.4 - Math.abs(dz));
          }
          if (impact > 2 && !(this.bumped > 0)) {
            const power = clamp(impact / 16, .15, 1);
            this.bumped = .6; r.wob = 1 + power * 3;
            this.jolt(power, sideOn ? -dir : 0, sideOn ? 0 : ahead);
            Sound.burst(.2 + power * .2, 900, .4 + power * .5);
            for (let i = 0; i < 6 + power * 14; i++) sparks.emit((this.x + r.mesh.position.x) / 2, this.y + rand(.3, .9), (this.z + r.mesh.position.z) / 2, rand(-5, 5), rand(0, 5), rand(-5, 5), 0xffc060, .35);
          }
        }
      }
      this.bumped = (this.bumped || 0) - dt;
    },

    rules(dt) {
      if (this.state === 'racing') {
        this.place = 1 + this.rivals.filter(r => r.time || r.s > this.s).length;
        const lap = clamp(Math.floor((this.s - LINE) / LENGTH) + 1, 1, LAPS);
        if (lap > this.lap) { this.lap = lap; k.message(lap === LAPS ? 'FINAL LAP!' : `LAP ${lap} / ${LAPS}`); Sound.beep(true); }
        if (this.s >= FINISH) {
          this.state = 'ending'; this.endWait = 2.2; this.finishTime = this.elapsed;
          this.place = 1 + this.rivals.filter(r => r.time).length;
          k.message('FINISH!');
        }
      } else if (this.state === 'ending' && (this.endWait -= dt) <= 0) {
        this.state = 'done';
        const win = this.place <= 3, bonus = win ? [2500, 1500, 900][this.place - 1] : 200, earned = this.coins + bonus;
        k.earn(bonus);
        Sound.engine(false, 0, false, false);
        k.finish(win, `You finished ${this.place} of ${this.rivals.length + 1}.`, [['Time', `${this.finishTime.toFixed(1)} s`], ['Track', `${LAPS} laps · ${(LAPS * LENGTH / 1000).toFixed(1)} km`], ['Drift coins', fmt(this.coins)], ['Bonus', fmt(bonus)], ['Coins earned', fmt(earned)]]);
      }
      // warn about the next sharp turn
      let warn = '';
      for (let d = 20; d < 150; d += 8) {
        const q = at(this.s + d);
        if (Math.abs(q.k) > 1 / 75) { warn = ` · ${q.k > 0 ? '' : '◀ '}${Math.abs(q.k) > 1 / 45 ? 'HAIRPIN' : 'SHARP TURN'}${q.k > 0 ? ' ▶' : ''}`; break; }
      }
      k.hud(`LAP ${this.lap}/${LAPS} · POS ${this.place}/${this.rivals.length + 1}${warn}`, 100);
    },

    camera(cam, dt, aspect) {
      const portrait = aspect < .9, view = 0, p = at(this.s);
      // the camera swings round a little after the car, which shows off the bend
      this.camH = this.camH === null ? p.h : damp(this.camH, at(this.s + 9).h + (this.ang || 0) * .6, 5, dt);
      const fx = Math.sin(this.camH), fz = -Math.cos(this.camH);
      const s = this.shake * .22, sway = this.sus ? this.sus.sway[0] : 0, lurch = this.sus ? this.sus.heave[0] : 0;
      this.car.visible = view !== 2;
      if (view === 2) {
        const hx = Math.sin(p.h), hz = -Math.cos(p.h);
        cam.position.set(this.x + hx * .4, this.y + 1.3, this.z + hz * .4);
        const q = side(at(this.s + 22), this.off * .7);
        cam.lookAt(q.x, at(this.s + 22).y + 1, q.z);
      } else {
        const [up, back, ahead] = view === 1 ? [5.2, 13, 8] : view === 3 ? [30, 9, 8] : [portrait ? 3.7 : 2.4, portrait ? 8.2 : 6.5, 8];
        const y = Math.max(at(this.s - back).y + up, this.y + up * .7);
        cam.position.set(this.x - fx * back - fz * sway * .35 + rand(-s, s), y + lurch * .12 + rand(-s, s), this.z - fz * back + fx * sway * .35 + rand(-s, s));
        cam.lookAt(this.x + fx * ahead, at(this.s + ahead).y + (view === 3 ? 0 : view === 0 && !portrait ? .25 : 1), this.z + fz * ahead);
        cam.rotateZ(clamp(p.k * this.speed * .035, -.06, .06));
      }
      const fov = (portrait ? 70 : 58) + clamp((this.speed - 30) * .22, 0, 14) + (this.boost ? 6 : 0);
      cam.fov = damp(cam.fov, fov, 4, dt); cam.updateProjectionMatrix();
    },

    map(canvas) {
      const g = canvas.getContext('2d'), w = canvas.width, scale = w / 420;
      g.clearRect(0, 0, w, w);
      g.save(); g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, 7); g.clip();
      g.fillStyle = 'rgba(16,30,22,.9)'; g.fillRect(0, 0, w, w);
      g.translate(w / 2, w / 2); g.scale(scale, scale); g.rotate(this.h); g.translate(-this.x, -this.z);
      g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#e9edf5'; g.lineWidth = 14;
      g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)); g.stroke();
      const f = at(LINE); g.fillStyle = '#ffc400'; g.beginPath(); g.arc(f.x, f.z, 13, 0, 7); g.fill();
      g.fillStyle = '#00e5ff'; this.rivals.forEach(r => { g.beginPath(); g.arc(r.mesh.position.x, r.mesh.position.z, 8, 0, 7); g.fill(); });
      g.restore();
      g.fillStyle = '#ff304f'; g.beginPath(); g.moveTo(w / 2, w / 2 - 9); g.lineTo(w / 2 + 7, w / 2 + 8); g.lineTo(w / 2 - 7, w / 2 + 8); g.fill();
    },

    length: LENGTH,
  };
  return O;
};
