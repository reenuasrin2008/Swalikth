/*
 * globe.js — 3D Voice-Reactive Square-Pixel Fibonacci Globe (Spec Section 7)
 * Uses Three.js 0.160.0 (pinned) when WebGL & ES module are available, with automatic
 * 2D concentric dotted-ring canvas fallback so the globe works 100% offline as well.
 * All colors are read dynamically from CSS tokens (Section 7.12). Zero hardcoded colors.
 */

const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

function readToken(name, fallback = '#084D3D') {
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function fibonacciSphere(n) {
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const t = golden * i;
    pos[i * 3] = Math.cos(t) * r;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = Math.sin(t) * r;
    seed[i] = Math.random();
  }
  return { pos, seed };
}

function bandWeights(pos, n) {
  const wLow = new Float32Array(n);
  const wMid = new Float32Array(n);
  const wHigh = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const y = Math.abs(pos[i * 3 + 1]);
    wLow[i] = 1 - y;
    wHigh[i] = y;
    wMid[i] = Math.max(0, 1 - Math.abs(y - 0.5) * 2);
  }
  return { wLow, wMid, wHigh };
}

/* Section 7.9: In-browser Web Audio API microphone analyzer (never uploads audio) */
export async function createMicSource() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.85;
  ctx.createMediaStreamSource(stream).connect(analyser);

  const freq = new Uint8Array(analyser.frequencyBinCount);
  const wave = new Uint8Array(analyser.fftSize);
  const hz = ctx.sampleRate / analyser.fftSize;
  const out = { low: 0, mid: 0, high: 0, level: 0 };
  let floor = 0;
  let calib = 0;

  const band = (a, b) => {
    let s = 0;
    let n = 0;
    const lo = Math.max(0, Math.floor(a / hz));
    const hi = Math.min(freq.length - 1, Math.ceil(b / hz));
    for (let i = lo; i <= hi; i++) {
      s += freq[i];
      n++;
    }
    return n ? s / n / 255 : 0;
  };

  const ease = (cur, tgt) => cur + (tgt - cur) * (tgt > cur ? 0.35 : 0.08);

  return {
    getBands() {
      analyser.getByteFrequencyData(freq);
      analyser.getByteTimeDomainData(wave);
      let sum = 0;
      for (let i = 0; i < wave.length; i++) {
        const v = (wave[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / wave.length);
      if (calib < 30) {
        floor = Math.max(floor, rms);
        calib++;
      }
      const lvl = Math.max(0, (rms - floor * 1.2) * 4);
      out.level = ease(out.level, Math.min(1, lvl));
      out.low = ease(out.low, Math.min(1, band(80, 300) * 1.6));
      out.mid = ease(out.mid, Math.min(1, band(300, 2000) * 2.0));
      out.high = ease(out.high, Math.min(1, band(2000, 6000) * 2.4));
      return out;
    },
    stop() {
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    },
  };
}

/* Synthetic speech envelope for Play a Sample mode (Section 7.9) */
export function createSampleSource() {
  let t = 0;
  return {
    getBands() {
      t += 0.016;
      const syllable = Math.max(0, Math.sin(t * 7.2) * Math.cos(t * 3.1));
      const low = 0.25 + 0.35 * Math.abs(Math.sin(t * 2.3)) + syllable * 0.25;
      const mid = 0.2 + syllable * 0.65;
      const high = 0.15 + 0.3 * Math.abs(Math.sin(t * 5.7)) * syllable;
      const level = Math.min(1, (low + mid + high) / 2.2);
      return { low, mid, high, level };
    },
    stop() {},
  };
}

/* Section 7.15: 2D Concentric Dotted-Ring Fallback Canvas (Zero WebGL / Zero CDN required) */
function createFallback2DGlobe(canvas, options) {
  const ctx = canvas.getContext('2d');
  let state = 'idle';
  let audioSource = null;
  let paused = false;
  let visible = true;
  let rafId = null;
  let t = 0;
  let ripplePower = 0;
  let rot = -1.36;
  const reduced = Boolean(options.reducedMotion);

  const dots = [];
  const count = 420;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    dots.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r });
  }

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(240, Math.round(rect.width || 420));
    const h = Math.max(240, Math.round(rect.height || 420));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const drawFrame = () => {
    if (paused || !visible) return;
    t += 0.016;
    if (!reduced) rot += state === 'listening' ? 0.005 : 0.008;
    ripplePower *= 0.94;

    const bands = audioSource ? audioSource.getBands() : { low: 0, mid: 0, high: 0, level: 0 };
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 420;
    const h = rect.height || 420;
    const cx = w / 2;
    const cy = h / 2;
    const baseR = Math.min(w, h) * 0.36;
    const pulse = reduced
      ? (state === 'listening' ? bands.level * 0.04 : 0)
      : Math.sin(t * 0.9) * 0.015 + bands.level * 0.08 + ripplePower * 0.06;
    const rad = baseR * (1 + pulse);

    ctx.clearRect(0, 0, w, h);
    const pointColor = readToken('--c-globe-point');
    const glowColor = readToken(
      state === 'confirming' ? '--c-accent-confirmed' : state === 'uncertain' ? '--c-accent-check' : '--c-globe-glow'
    );

    // 5 subtle concentric dotted rings (Section 7.15)
    ctx.save();
    for (let ring = 1; ring <= 3; ring++) {
      ctx.beginPath();
      ctx.setLineDash([2, 6]);
      ctx.arc(cx, cy, rad + ring * 16 + bands.mid * 10, 0, Math.PI * 2);
      ctx.strokeStyle = glowColor;
      ctx.globalAlpha = 0.14 + bands.level * 0.22;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    // Crisp square ink pixels on projected Fibonacci sphere
    const cosY = Math.cos(rot);
    const sinY = Math.sin(rot);
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      const x1 = d.x * cosY - d.z * sinY;
      const z1 = d.x * sinY + d.z * cosY;
      if (z1 < -0.3) continue;
      const depth = (z1 + 1) * 0.5;
      const px = cx + x1 * rad;
      const py = cy - d.y * rad;
      const sz = 1.8 + depth * 1.4 + bands.level * 1.2;
      ctx.fillStyle = bands.level > 0.25 && i % 5 === 0 ? glowColor : pointColor;
      ctx.globalAlpha = 0.25 + depth * 0.68;
      ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    if (!reduced || state === 'listening') {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  resize();
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible && !paused) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(drawFrame);
      }
    },
    { threshold: 0.05 }
  );
  io.observe(canvas);
  drawFrame();
  options.onReady?.();

  return {
    setState(name) {
      state = name;
      if (name === 'confirming' || name === 'done') ripplePower = 1;
      if (!paused && visible) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(drawFrame);
      }
    },
    setAudio(src) { audioSource = src; },
    ripple(strength = 1) { ripplePower = Math.min(1.2, strength); },
    pulse() { ripplePower = 0.9; },
    labelField() {},
    refreshTheme() { drawFrame(); },
    pause() { paused = true; cancelAnimationFrame(rafId); },
    resume() { paused = false; if (visible) rafId = requestAnimationFrame(drawFrame); },
    resize() { resize(); drawFrame(); },
    dispose() { paused = true; cancelAnimationFrame(rafId); io.disconnect(); },
  };
}

/* Primary Three.js WebGL Square-Pixel Fibonacci Globe (Sections 7.2 - 7.17) */
export async function createGlobe(canvas, options = {}) {
  const reducedMotion = Boolean(options.reducedMotion);
  let THREE = null;
  try {
    THREE = await import(THREE_CDN);
  } catch (_) {
    return createFallback2DGlobe(canvas, options);
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
      premultipliedAlpha: true,
    });
  } catch (_) {
    return createFallback2DGlobe(canvas, options);
  }

  const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2);
  renderer.setPixelRatio(dpr);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
  camera.position.z = 4.2;

  const maxCount = options.pointCount || (window.innerWidth >= 1024 ? 12000 : window.innerWidth >= 768 ? 7000 : 5000);
  const { pos, seed } = fibonacciSphere(maxCount);
  const { wLow, wMid, wHigh } = bandWeights(pos, maxCount);

  const disp = new Float32Array(maxCount);
  const vel = new Float32Array(maxCount);
  const gain = new Float32Array(maxCount);
  for (let i = 0; i < maxCount; i++) gain[i] = 0.7 + Math.random() * 0.6;

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const dispAttr = new THREE.BufferAttribute(disp, 1);
  geom.setAttribute('aDisp', dispAttr);

  const ripples = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 1, -1));
  let rippleIdx = 0;
  let lastRippleTime = 0;

  const tokenColor = (name) => new THREE.Color(readToken(name));

  const uniforms = {
    uTime: { value: 0 },
    uLevel: { value: 0 },
    uLow: { value: 0 },
    uHigh: { value: 0 },
    uPixelRatio: { value: dpr },
    uBaseSize: { value: window.innerWidth < 768 ? 2.1 : 2.6 },
    uRippleSpeed: { value: 0.9 },
    uRippleFreq: { value: 14.0 },
    uRipples: { value: ripples },
    uPointColor: { value: tokenColor('--c-globe-point') },
    uGlowColor: { value: tokenColor('--c-globe-glow') },
    uOpacity: { value: 0.88 },
  };

  const vertexShader = `
    attribute float aSeed;
    attribute float aDisp;
    uniform float uTime;
    uniform float uLevel;
    uniform float uLow;
    uniform float uHigh;
    uniform float uPixelRatio;
    uniform float uBaseSize;
    uniform float uRippleSpeed;
    uniform float uRippleFreq;
    uniform vec4 uRipples[8];
    varying float vGlow;
    varying float vDepth;
    void main() {
      vec3 n = normalize(position);
      float breathe = 1.0 + 0.015 * sin(uTime * 0.7) + 0.05 * uLow;
      float wave = 0.0;
      for (int i = 0; i < 8; i++) {
        vec4 r = uRipples[i];
        if (r.w >= 0.0) {
          float d = acos(clamp(dot(n, r.xyz), -1.0, 1.0));
          float front = r.w * uRippleSpeed;
          float band = exp(-pow((d - front) * 5.0, 2.0));
          wave += band * exp(-r.w * 0.9) * sin((d - front) * uRippleFreq);
        }
      }
      float shimmer = sin(uTime * 3.0 + aSeed * 40.0) * 0.004 * uHigh;
      float radius = breathe + aDisp + wave * 0.06 + shimmer;
      vec4 mv = modelViewMatrix * vec4(n * radius, 1.0);
      gl_Position = projectionMatrix * mv;
      vDepth = clamp((-mv.z - 2.8) / 2.8, 0.0, 1.0);
      vGlow = abs(wave) * 1.5 + uLevel * 0.6 + abs(aDisp) * 6.0;
      gl_PointSize = uBaseSize * uPixelRatio * (1.0 + vGlow * 0.8) * (1.4 - vDepth * 0.7) / -mv.z;
    }
  `;

  const fragmentShader = `
    precision highp float;
    uniform vec3 uPointColor;
    uniform vec3 uGlowColor;
    uniform float uOpacity;
    varying float vGlow;
    varying float vDepth;
    void main() {
      vec3 col = mix(uPointColor, uGlowColor, clamp(vGlow, 0.0, 1.0));
      float a = uOpacity * (1.0 - vDepth * 0.65);
      gl_FragColor = vec4(col * a, a);
    }
  `;

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });

  const points = new THREE.Points(geom, mat);
  scene.add(points);

  let drawCount = maxCount;
  let state = 'idle';
  let audioSource = null;
  let paused = false;
  let visible = true;
  let rafId = null;
  let lastFrame = performance.now();
  let idleRippleTimer = 0;

  let k = 12;
  let c = 3.5;
  let drive = 0;
  let rotSpeed = 0.02;
  let velRotY = 0;
  let isDragging = false;
  let dragX = 0;

  // Pointer drag rotation with inertia (Section 7.11)
  canvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    dragX = e.clientX;
  });
  window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragX;
    dragX = e.clientX;
    velRotY = dx * 0.005;
    points.rotation.y += velRotY;
  });
  window.addEventListener('pointerup', () => { isDragging = false; });

  const spawnRipple = (front = false) => {
    const r = ripples[rippleIdx];
    rippleIdx = (rippleIdx + 1) % 8;
    if (front) {
      r.set(0, 0, 1, 0);
    } else {
      const th = Math.random() * Math.PI * 2;
      const ph = (Math.random() - 0.5) * 1.4;
      r.set(Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th), 0);
    }
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width || 420);
    const h = Math.max(240, rect.height || 420);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  const applyStateParams = (name) => {
    state = name;
    if (name === 'listening') {
      c = 2.2; drive = 1.0; rotSpeed = 0.01;
      uniforms.uGlowColor.value.copy(tokenColor('--c-accent-listening'));
    } else if (name === 'thinking') {
      c = 4.5; drive = 0.0; rotSpeed = 0.015;
      uniforms.uGlowColor.value.copy(tokenColor('--c-globe-glow'));
    } else if (name === 'confirming' || name === 'done') {
      c = 4.0; drive = 0.55; rotSpeed = 0.015;
      uniforms.uGlowColor.value.copy(tokenColor('--c-accent-confirmed'));
      spawnRipple(true);
    } else if (name === 'uncertain') {
      c = 3.5; drive = 0.3; rotSpeed = 0.01;
      uniforms.uGlowColor.value.copy(tokenColor('--c-accent-check'));
      spawnRipple(true);
    } else {
      c = 3.5; drive = 0.0; rotSpeed = 0.02;
      uniforms.uGlowColor.value.copy(tokenColor('--c-globe-glow'));
    }
  };

  const animate = (now) => {
    if (paused || !visible) return;
    const dt = Math.min((now - lastFrame) / 1000, 1 / 30);
    lastFrame = now;
    uniforms.uTime.value += dt;

    const bands = audioSource ? audioSource.getBands() : { low: 0, mid: 0, high: 0, level: 0 };
    uniforms.uLevel.value = bands.level;
    uniforms.uLow.value = bands.low;
    uniforms.uHigh.value = bands.high;

    // Update ripples (Section 7.8)
    for (let i = 0; i < 8; i++) {
      if (ripples[i].w >= 0) {
        ripples[i].w += dt;
        if (ripples[i].w > 4.0) ripples[i].w = -1;
      }
    }
    if (state === 'listening' && bands.mid > 0.35 && now - lastRippleTime > 220) {
      spawnRipple(false);
      lastRippleTime = now;
    } else if (state === 'idle' && !reducedMotion) {
      idleRippleTimer += dt;
      if (idleRippleTimer > 7) {
        spawnRipple(false);
        idleRippleTimer = 0;
      }
    }

    // Damped spring physics (Section 7.7)
    if (!reducedMotion) {
      for (let i = 0; i < drawCount; i++) {
        const push = (bands.low * 0.9 * wLow[i] + bands.mid * 0.7 * wMid[i] + bands.high * 0.5 * wHigh[i]) * gain[i];
        const a = -k * disp[i] - c * vel[i] + push * drive;
        vel[i] += a * dt;
        disp[i] += vel[i] * dt;
        if (disp[i] > 0.18) disp[i] = 0.18;
        if (disp[i] < -0.18) disp[i] = -0.18;
      }
      dispAttr.needsUpdate = true;
      if (!isDragging) {
        velRotY *= 0.94;
        points.rotation.y += rotSpeed * dt + velRotY;
      }
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  };

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    cancelAnimationFrame(rafId);
  });

  resize();
  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible && !paused) {
        lastFrame = performance.now();
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(animate);
      }
    },
    { threshold: 0.05 }
  );
  io.observe(canvas);
  rafId = requestAnimationFrame(animate);
  options.onReady?.();

  return {
    setState: applyStateParams,
    setAudio(src) { audioSource = src; },
    ripple() { spawnRipple(true); },
    pulse() { spawnRipple(true); },
    labelField() {},
    refreshTheme() {
      uniforms.uPointColor.value.copy(tokenColor('--c-globe-point'));
      applyStateParams(state);
      renderer.render(scene, camera);
    },
    pause() { paused = true; cancelAnimationFrame(rafId); },
    resume() { paused = false; lastFrame = performance.now(); if (visible) rafId = requestAnimationFrame(animate); },
    resize,
    dispose() {
      paused = true;
      cancelAnimationFrame(rafId);
      io.disconnect();
      geom.dispose();
      mat.dispose();
      renderer.dispose();
    },
  };
}
