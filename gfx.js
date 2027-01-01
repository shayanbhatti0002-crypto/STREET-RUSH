/* =========================================================
   STREET RUSH - graphics add-ons (loaded before script.js)
   Soft shadows, height fog, HDR sky lighting, PBR maps,
   planar road reflection, light shafts, dust motes, grading.
   ========================================================= */
window.GFX = (() => {
  'use strict';
  const COARSE = window.matchMedia('(pointer: coarse)').matches;

  /* ---------- soft shadows: rotated Poisson-disc PCF ---------- */
  const pars = THREE.ShaderChunk.shadowmap_pars_fragment;
  const from = pars.indexOf('#if defined( SHADOWMAP_TYPE_PCF )');
  const to = pars.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
  if (from >= 0 && to > from) {
    THREE.ShaderChunk.shadowmap_pars_fragment = pars.slice(0, from) + `#if defined( SHADOWMAP_TYPE_PCF )
      vec2 texel = vec2( shadowRadius ) / shadowMapSize;
      float a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
      mat2 rot = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) );
      shadow = 0.0;
      for ( int i = 0; i < ${COARSE ? 8 : 16}; i ++ ) {
        float fi = float( i );
        float r = sqrt( ( fi + 0.5 ) / ${COARSE ? '8.0' : '16.0'} );
        float t = fi * 2.3999632;
        shadow += texture2DCompare( shadowMap, shadowCoord.xy + rot * vec2( cos( t ), sin( t ) ) * r * texel, shadowCoord.z );
      }
      shadow /= ${COARSE ? '8.0' : '16.0'};
    ` + pars.slice(to);
  }

  /* ---------- volumetric-style fog: ground haze + sun scattering ---------- */
  // typed arrays are shared by reference between all materials, so one write updates everything
  const fogSunDir = new Float32Array([0, 1, 0]), fogSunCol = new Float32Array(3), fogLow = new Float32Array([0, .01, .1]);
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = `#ifdef USE_FOG
    varying float vFogDepth; varying vec3 vFogWorld;
  #endif`;
  C.fog_vertex = `#ifdef USE_FOG
    vFogDepth = - mvPosition.z;
    vFogWorld = ( vec4( mvPosition.xyz - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz;
  #endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor, fogSunDir, fogSunCol, fogLow;
    varying float vFogDepth; varying vec3 vFogWorld;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear; uniform float fogFar;
    #endif
  #endif`;
  C.fog_fragment = `#ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    vec3 fogRay = vFogWorld - cameraPosition;
    float fogDist = length( fogRay );
    float ground = fogLow.x * ( 1.0 - exp( - max( fogDist - 12.0, 0.0 ) * fogLow.y ) ) * exp( - max( vFogWorld.y, 0.0 ) * fogLow.z );
    fogFactor = 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - ground );
    float sunAmt = pow( max( dot( fogRay / max( fogDist, 0.001 ), fogSunDir ), 0.0 ), 6.0 );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + fogSunCol * sunAmt, fogFactor );
  #endif`;
  Object.values(THREE.ShaderLib).forEach(s => {
    if (s.uniforms.fogColor) Object.assign(s.uniforms, { fogSunDir: { value: fogSunDir }, fogSunCol: { value: fogSunCol }, fogLow: { value: fogLow } });
  });

  /* ---------- HDR environments (float panoramas generated in code) ---------- */
  const LOOKS = {
    day:      { top: [.1, .29, .82], hor: [1.3, .94, .66], gnd: [.15, .13, .11], sun: [1, .82, .56], sunK: 75, az: -.9, el: .42, cloud: .85 },
    morning:  { top: [.2, .45, .95], hor: [.95, 1.0, 1.15], gnd: [.17, .16, .14], sun: [1, .95, .82], sunK: 50, az: -1.2, el: .45, cloud: .55 },
    sunset:   { top: [.14, .13, .45], hor: [1.6, .62, .28], gnd: [.12, .08, .09], sun: [1, .45, .16], sunK: 55, az: -1.0, el: .16, cloud: .8 },
    overcast: { top: [.55, .62, .74], hor: [.8, .84, .9], gnd: [.17, .18, .19], sun: [.9, .93, 1], sunK: 3, az: -.6, el: .9, cloud: 1.1 },
    dusk:     { top: [.04, .03, .14], hor: [.75, .2, .28], gnd: [.05, .035, .06], sun: [1, .25, .2], sunK: 30, az: -1.0, el: .1, cloud: .5 },
    night:    { top: [.006, .01, .035], hor: [.11, .075, .13], gnd: [.012, .013, .017], sun: [.6, .7, 1], sunK: 6, az: -.7, el: .8, cloud: .12 },
    studio:   { top: [.09, .1, .13], hor: [.2, .21, .24], gnd: [.05, .05, .055], sun: [1, .96, .9], sunK: 0, az: 0, el: 1, cloud: 0 },
  };
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const cache = {};
  function environment(renderer, name) {
    if (cache[name]) return cache[name];
    const L = LOOKS[name] || LOOKS.day, W = 512, H = 256, data = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat;
    const sd = [Math.cos(L.el) * Math.sin(L.az), Math.sin(L.el), Math.cos(L.el) * Math.cos(L.az)];
    // [azimuth, elevation, half width, half height, colour, strength]
    const lights = name === 'studio' ? [[0, 1.35, 1.4, .12, [1, .98, .95], 2.6], [1.4, .35, .12, .45, [.75, .85, 1], 2], [-1.4, .35, .12, .45, [1, .85, .7], 2], [3.14, .5, .7, .07, [1, 1, 1], 1.3]]
      : name === 'night' || name === 'dusk' ? Array.from({ length: 14 }, (_, i) => [i * .449 - 3.14, .08 + hash(i, 3) * .2, .025, .025, [[1, .6, .25], [.2, .9, 1], [1, .2, .6]][i % 3], name === 'night' ? 14 : 7])
      : [[1.9, .55, .09, .3, [1, 1, 1], 3.2], [-2.2, .5, .09, .3, [1, 1, 1], 2.4], [0, 1.15, 1.1, .05, [1, 1, 1], 2.6], [3.14, .3, .8, .04, [1, .95, .85], 2]];
    for (let j = 0; j < H; j++) {
      // row 0 is the bottom of the sphere (v = 0)
      const el = ((j + .5) / H - .5) * Math.PI;
      for (let i = 0; i < W; i++) {
        const az = ((i + .5) / W - .5) * Math.PI * 2;
        const d = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
        const y = d[1], c = [0, 0, 0];
        for (let k = 0; k < 3; k++) c[k] = y > 0 ? L.hor[k] + (L.top[k] - L.hor[k]) * Math.pow(y, .5) : L.hor[k] * .35 + (L.gnd[k] - L.hor[k] * .35) * Math.min(1, -y * 4);
        if (y > .02 && L.cloud) {
          const px = d[0] / (y + .18), pz = d[2] / (y + .18);
          const n = noise(px * 1.6, pz * 1.6) * .6 + noise(px * 4.1, pz * 4.1) * .28 + noise(px * 9, pz * 9) * .12;
          const m = Math.max(0, Math.min(1, (n - .48) * 4)) * L.cloud * .6;
          for (let k = 0; k < 3; k++) c[k] += (L.hor[k] * 1.25 + .05 - c[k]) * Math.min(1, m);
        }
        const sx = d[0] * sd[0] + d[1] * sd[1] + d[2] * sd[2];
        if (L.sunK && sx > 0) {
          const s = (sx > .9985 ? L.sunK : 0) + Math.pow(sx, 180) * L.sunK * .08 + Math.pow(sx, 8) * .35;
          for (let k = 0; k < 3; k++) c[k] += L.sun[k] * s;
        }
        // city silhouettes on the horizon
        if (name !== 'studio' && y > -.02 && y < .07 + .11 * hash(Math.floor(az * 14), 7)) for (let k = 0; k < 3; k++) c[k] *= .38;
        lights.forEach(([la, le, w, h, col, str]) => {
          let da = Math.abs(az - la); if (da > Math.PI) da = Math.PI * 2 - da;
          if (da < w && Math.abs(el - le) < h) for (let k = 0; k < 3; k++) c[k] += col[k] * str;
        });
        const o = (j * W + i) * 4;
        data[o] = half(c[0]); data[o + 1] = half(c[1]); data[o + 2] = half(c[2]); data[o + 3] = half(1);
      }
    }
    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const pmrem = new THREE.PMREMGenerator(renderer);
    cache[name] = pmrem.fromEquirectangular(tex).texture;
    pmrem.dispose(); tex.dispose();
    return cache[name];
  }

  /* ---------- PBR maps derived from the colour textures ---------- */
  function maps(tex, strength, rough) {
    const img = tex.image, w = Math.min(512, img.width), h = Math.min(512, img.height);
    const canvas = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const src = canvas().getContext('2d'); src.drawImage(img, 0, 0, w, h);
    const px = src.getImageData(0, 0, w, h).data, lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) lum[i] = (px[i * 4] * .2126 + px[i * 4 + 1] * .7152 + px[i * 4 + 2] * .0722) / 255;
    const nc = canvas(), rc = canvas(), ng = nc.getContext('2d'), rg = rc.getContext('2d');
    const n = ng.createImageData(w, h), r = rg.createImageData(w, h);
    const at = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      n.data.set([(-dx / len * .5 + .5) * 255, (dy / len * .5 + .5) * 255, (1 / len * .5 + .5) * 255, 255], o);
      const v = Math.max(0, Math.min(1, rough(at(x, y), px[o], px[o + 1], px[o + 2], x / w, y / h))) * 255;
      r.data.set([v, v, v, 255], o);
    }
    ng.putImageData(n, 0, 0); rg.putImageData(r, 0, 0);
    const make = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    return { normalMap: make(nc), roughnessMap: make(rc) };
  }

  /* ---------- planar reflection for the road ---------- */
  const uni = { reflTex: { value: null }, reflMatrix: { value: new THREE.Matrix4() }, reflStrength: { value: 0 }, reflPoint: { value: new THREE.Vector3() }, reflNormal: { value: new THREE.Vector3(0, 1, 0) } };
  let target = null, mirror = null;
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const pos = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3(), size = new THREE.Vector2();
  function patchRoad(mat) {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = 'uniform mat4 reflMatrix; varying vec4 vRefl; varying vec3 vReflAt;\n' + s.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n vRefl = reflMatrix * modelMatrix * vec4( transformed, 1.0 ); vReflAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      s.fragmentShader = 'uniform sampler2D reflTex; uniform float reflStrength; uniform vec3 reflPoint, reflNormal; varying vec4 vRefl; varying vec3 vReflAt;\n' + s.fragmentShader.replace('#include <output_fragment>', `
        if ( reflStrength > 0.001 ) {
          vec2 ruv = vRefl.xy / vRefl.w;
          vec3 wob = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0;
          ruv += wob.xy * vec2( 0.008, 0.022 );
          float gloss = 1.0 - clamp( roughnessFactor, 0.0, 1.0 );
          float blur = clamp( roughnessFactor * 5.0, 0.6, 4.0 );
          vec3 refl = texture2D( reflTex, ruv, blur ).rgb * 0.5
            + texture2D( reflTex, ruv + vec2( 0.0, 0.012 ), blur ).rgb * 0.25
            + texture2D( reflTex, ruv - vec2( 0.0, 0.012 ), blur ).rgb * 0.25;
          float fres = 0.08 + 0.92 * pow( 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 4.0 );
          outgoingLight += min( refl, vec3( 4.0 ) ) * fres * reflStrength * ( 0.25 + gloss )
            * ( 1.0 - smoothstep( 0.5, 3.0, abs( dot( vReflAt - reflPoint, reflNormal ) ) ) );   // fade where the road leaves the mirror plane
        }
        #include <output_fragment>`);
    };
  }
  /** render the scene from a camera mirrored in the road plane (y = 0) */
  function reflect(renderer, scene, camera, hidden, strength, surface) {
    uni.reflStrength.value = 0;
    if (strength <= 0) return;
    if (!target) {
      target = new THREE.WebGLRenderTarget(4, 4, { type: renderer.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
        generateMipmaps: renderer.capabilities.isWebGL2, minFilter: renderer.capabilities.isWebGL2 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
      mirror = new THREE.PerspectiveCamera();
    }
    renderer.getDrawingBufferSize(size);
    const k = COARSE ? .35 : .5, w = Math.max(4, Math.round(size.x * k)), h = Math.max(4, Math.round(size.y * k));
    if (target.width !== w || target.height !== h) target.setSize(w, h);

    camera.updateMatrixWorld();
    const P = uni.reflPoint.value, N = uni.reflNormal.value;
    if (surface) { P.copy(surface.point); N.copy(surface.normal).normalize(); } else { P.set(0, 0, 0); N.set(0, 1, 0); }
    pos.setFromMatrixPosition(camera.matrixWorld); pos.addScaledVector(N, -2 * (pos.dot(N) - P.dot(N)));
    camera.getWorldDirection(dir).reflect(N);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(N);
    mirror.position.copy(pos); mirror.up.copy(up); mirror.lookAt(dir.add(pos));
    mirror.far = camera.far; mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    uni.reflMatrix.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)
      .multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

    // oblique near plane, so nothing below the road leaks into the reflection
    plane.setFromNormalAndCoplanarPoint(N, P).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = mirror.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;

    const was = hidden.map(o => o.visible);
    hidden.forEach(o => { o.visible = false; });
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, mirror);
    renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto;
    hidden.forEach((o, i) => { o.visible = was[i]; });
    uni.reflTex.value = target.texture; uni.reflStrength.value = strength;
  }

  /* ---------- soft light shafts under street lamps ---------- */
  const shaftMaterial = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { k: { value: .2 } },
    vertexShader: `varying vec3 n, v; varying float h, d;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = -mv.xyz; h = uv.y; d = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float k; varying vec3 n, v; varying float h, d;
      void main(){ float edge = pow(clamp(abs(dot(normalize(n), normalize(v))), 0.001, 1.0), 2.5);
        float a = k * edge * pow(clamp(h, 0.001, 1.0), 1.6) * smoothstep(4.0, 16.0, d) * (1.0 - smoothstep(60.0, 190.0, d));
        gl_FragColor = vec4(vec3(1.0, 0.72, 0.38) * a, 1.0); }`,
  });

  /* ---------- a few dust motes drifting past the camera ---------- */
  function motes() {
    const n = COARSE ? 45 : 90, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([(Math.random() - .5) * 22, .3 + Math.random() * 5, -Math.random() * 45 + 4], i * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: .07, map: new THREE.CanvasTexture(c), color: 0xffe2b0, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
    points.frustumCulled = false;
    let t = 0;
    return {
      points,
      update(dt, speed) {
        t += dt;
        for (let i = 0; i < n; i++) {
          let z = p[i * 3 + 2] + speed * dt * .6;
          if (z > 6) z -= 50;
          p[i * 3] += Math.sin(t * .7 + i) * dt * .12; p[i * 3 + 1] += Math.cos(t * .9 + i * 1.7) * dt * .1; p[i * 3 + 2] = z;
        }
        geo.attributes.position.needsUpdate = true;
      },
    };
  }

  /* ---------- colour grade per time of day ---------- */
  // [saturation, contrast, lift (shadows), gain (highlights)]
  const GRADES = {
    day:      [1.03, .46, [0, .004, .012], [1.03, 1.00, .965]],
    morning:  [1.10, .24, [0, .006, .016], [1.00, 1.01, 1.02]],
    sunset:   [1.18, .32, [.008, 0, .022], [1.10, .98, .88]],
    overcast: [.86, .24, [0, .007, .012], [.95, 1.00, 1.05]],
    dusk:     [1.14, .34, [.012, 0, .024], [1.08, .95, .98]],
    night:    [1.16, .36, [0, .008, .022], [.96, 1.01, 1.10]],
    pass:     [1.14, .34, [0, .004, .016], [1.03, 1.00, .96]],
    garage:   [1.05, .28, [0, .002, .008], [1.02, 1.00, .98]],
  };

  return { COARSE, fogSunDir, fogSunCol, fogLow, environment, maps, patchRoad, reflect, shaftMaterial, motes, GRADES };
})();
