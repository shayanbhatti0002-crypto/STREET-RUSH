/* shared effects: wind, Poisson scatter, water, raymarched clouds */
(function () {
  const G = window.GFX, time = { value: 0 };

  /* sway the top of a plant; `tall` is the model height in its own units */
  function wind(mat, amp, base = 0) {
    if (mat.userData.wind) return mat;
    mat.userData = { ...mat.userData, wind: true };
    const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    const id = `wind|${amp}|${base}|${key.call(mat)}`;
    mat.onBeforeCompile = (s, r) => {
      before.call(mat, s, r);
      s.uniforms.windTime = time;
      s.vertexShader = 'uniform float windTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 root = instanceMatrix[3].xyz;
          #else
            vec3 root = vec3(0.0);
          #endif
          float h = max(position.y - ${base.toFixed(3)}, 0.0);
          float gust = 0.6 + 0.4 * sin(windTime * 0.45 + root.x * 0.02);
          float s1 = sin(windTime * 1.7 + root.x * 0.13 + root.z * 0.11);
          float s2 = sin(windTime * 4.1 + root.x * 0.7 + position.x * 9.0 + position.z * 7.0);
          transformed.x += (s1 + s2 * 0.35) * gust * h * ${amp.toFixed(4)};
          transformed.z += (s1 * 0.6 - s2 * 0.25) * gust * h * ${amp.toFixed(4)};
        }`);
    };
    mat.customProgramCacheKey = () => id;
    mat.needsUpdate = true;
    return mat;
  }

  /* Poisson-disk dart throwing: accept(x, z) is true when nothing already sits within r */
  function poisson(r) {
    const cells = new Map(), r2 = r * r;
    return (x, z) => {
      const i = Math.floor(x / r), j = Math.floor(z / r);
      for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
        const list = cells.get(a + ',' + b);
        if (list && list.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < r2)) return false;
      }
      const k = i + ',' + j;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push([x, z]);
      return true;
    };
  }

  /* tiling value noise in a texture, for water and clouds */
  const noiseTex = (() => {
    const N = 256, data = new Uint8Array(N * N * 4);
    const lattice = (freq, seed) => {
      const v = Float32Array.from({ length: freq * freq }, (_, i) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); });
      return (x, y) => {
        const fx = x * freq / N, fy = y * freq / N, i = fx | 0, j = fy | 0, u = fx - i, w = fy - j, su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w);
        const g = (a, b) => v[((j + b) % freq) * freq + (i + a) % freq];
        return (g(0, 0) * (1 - su) + g(1, 0) * su) * (1 - sw) + (g(0, 1) * (1 - su) + g(1, 1) * su) * sw;
      };
    };
    for (let c = 0; c < 4; c++) {
      const octaves = [8, 16, 32, 64].map((f, o) => lattice(f, c * 7 + o + 1));
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data[(y * N + x) * 4 + c] = 255 * (octaves[0](x, y) * .52 + octaves[1](x, y) * .27 + octaves[2](x, y) * .14 + octaves[3](x, y) * .07);
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  })();

  /* ---------- water: two moving wave layers, sky reflection by Fresnel, sun glitter, shore foam ---------- */
  const night = { value: 0 }, haze = { value: new THREE.Color(0xbdd8f5) };
  const water = new THREE.ShaderMaterial({
    uniforms: { time, night, haze, noise: { value: noiseTex } },
    vertexShader: `varying vec3 vWorld; varying vec2 vUv;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float time, night; uniform vec3 haze; uniform sampler2D noise;
      varying vec3 vWorld; varying vec2 vUv;
      float wave(vec2 p) {
        return texture2D(noise, p * 0.021 + vec2(time * 0.014, time * 0.009)).r
             + texture2D(noise, p * 0.057 - vec2(time * 0.022, -time * 0.017)).g * 0.6;
      }
      void main() {
        vec2 p = vWorld.xz;
        float h = wave(p);
        vec3 n = normalize(vec3((h - wave(p + vec2(0.9, 0.0))) * 1.5, 1.0, (h - wave(p + vec2(0.0, 0.9))) * 1.5));
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 r = reflect(-v, n);
        vec3 zenith = mix(vec3(0.05, 0.22, 0.62), vec3(0.008, 0.012, 0.045), night);
        vec3 horizon = mix(vec3(0.62, 0.8, 1.0), vec3(0.07, 0.07, 0.17), night);
        vec3 skyCol = mix(horizon, zenith, clamp(r.y * 1.6, 0.0, 1.0));
        vec3 deep = mix(vec3(0.004, 0.09, 0.12), vec3(0.002, 0.008, 0.022), night);
        vec3 col = mix(deep, skyCol, fres * 0.95 + 0.05);
        vec3 sun = normalize(vec3(-0.55, 0.45, -0.7));
        col += mix(vec3(3.0, 2.4, 1.6), vec3(0.6, 0.7, 1.2), night) * pow(max(dot(r, sun), 0.0), 180.0);
        float edge = length(vUv - 0.5) * 2.0;                       // circular lakes: foam at the rim
        float foam = smoothstep(0.82, 0.93, edge + (texture2D(noise, p * 0.09 + time * 0.02).b - 0.5) * 0.3) * step(edge, 1.001);
        col = mix(col, mix(vec3(0.85, 0.93, 0.95), vec3(0.16, 0.2, 0.3), night), foam * 0.7);
        float d = length(cameraPosition - vWorld);
        col = mix(col, haze * 0.8, smoothstep(220.0, 800.0, d));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });

  /* ---------- volumetric clouds: a slab of density marched per sky pixel ---------- */
  const STEPS = G.COARSE ? 8 : 16;
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(760, 32, 16, 0, Math.PI * 2, 0, Math.PI * .5), new THREE.ShaderMaterial({
    uniforms: { time, night, noise: { value: noiseTex } },
    side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float time, night; uniform sampler2D noise; varying vec3 vDir;
      float density(vec3 p) {
        float height = p.y - 1.0;                                    // 0 at the flat base, 1 at the tops
        if (height < 0.0 || height > 1.0) return 0.0;
        vec2 q = p.xz * 0.085 + vec2(time * 0.0028, time * 0.0009);
        float base = texture2D(noise, q).r;
        float puff = texture2D(noise, q * 3.1 + height * 0.11).g;
        float shape = base + (puff - 0.5) * 0.55 - height * height * 0.3 - 0.54;
        return clamp(shape * 6.0, 0.0, 1.0) * smoothstep(0.0, 0.18, height);
      }
      void main() {
        vec3 d = normalize(vDir);
        if (d.y < 0.045) discard;
        float t0 = 1.0 / d.y, step = 1.0 / d.y / float(${STEPS});
        step = min(step, 0.55);
        float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5);
        vec3 sun = normalize(vec3(-0.55, 0.45, -0.7));
        vec3 lit = mix(vec3(1.25, 1.18, 1.06), vec3(0.11, 0.13, 0.25), night);
        vec3 shade = mix(vec3(0.42, 0.53, 0.76), vec3(0.018, 0.022, 0.055), night);
        vec3 col = vec3(0.0); float a = 0.0;
        for (int i = 0; i < ${STEPS}; i++) {
          vec3 p = d * (t0 + step * (float(i) + jitter * 0.6));
          float k = density(p);
          if (k > 0.001) {
            float shadow = density(p + sun * 0.3);
            vec3 c = mix(lit, shade, clamp(shadow * 0.85 + (1.6 - p.y) * 0.5, 0.0, 1.0));
            float alpha = k * min(step * 5.0, 0.85);
            col += c * alpha * (1.0 - a); a += alpha * (1.0 - a);
            if (a > 0.97) break;
          }
        }
        float fade = smoothstep(0.045, 0.2, d.y);
        gl_FragColor = vec4(col / max(a, 0.001), a * fade * mix(0.95, 0.8, night));
      }`,
  }));
  clouds.renderOrder = -1; clouds.frustumCulled = false;

  /* called once per frame by the renderer */
  function frame(scene, camera, isNight, visible) {
    time.value = (performance.now() / 1000) % 3600;
    night.value = isNight ? 1 : 0;
    haze.value.setHex(isNight ? 0x0d1226 : 0xbdd8f5);
    if (clouds.parent !== scene) scene.add(clouds);
    clouds.visible = visible;
    clouds.position.copy(camera.position); clouds.position.y -= 20;
  }

  Object.assign(G, { wind, poisson, water, clouds, frame });
})();
