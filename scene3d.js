/* 만천초 영상 교육원 — Three.js 3D 가상 교육원 복도 & 아바타
 * three@0.160.0 (importmap) 기반 WebGL 씬.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const angLerp = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function canvasTex(canvas, { repeat = null, srgb = true, aniso = 1 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const JOB_ACCENT = {
  '교원': '#2f7d5b',
  '행정직': '#2f5c9e',
  '교육공무직': '#c07a2a',
  '기타': '#6b7280',
};

const AVATAR_Z = 0.18;
const IDLE_YAW = Math.PI / 2; // 복도 안쪽(+X)을 바라보고 서 있는 뒷모습
const NEAR_DIST = 1.3;
const POSTER_Y = 1.8;
const SPEED = 2.75;

export function createAcademyScene(container, opts = {}) {
  /* ────────────────────────── renderer / scene ────────────────────────── */
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const aniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8efe6');

  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 140);

  /* environment (반사광) */
  let envTex = null;
  function setupEnv() {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new RoomEnvironment();
      if (envTex) { try { envTex.dispose(); } catch (e) { /* ignore */ } }
      envTex = pmrem.fromScene(envScene, 0.035).texture;
      scene.environment = envTex;
      pmrem.dispose();
    } catch (e) { /* env 없이도 동작 */ }
  }
  setupEnv();

  /* WebGL 컨텍스트가 잃어졌다 복구되면 텍스처·환경맵을 다시 올림 */
  let contextLostCount = 0;
  function restoreAfterContextLoss() {
    setupEnv();
    scene.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        for (const key of ['map', 'emissiveMap', 'alphaMap']) {
          const t = m[key];
          if (t && typeof t.needsUpdate !== 'undefined') t.needsUpdate = true;
        }
        m.needsUpdate = true;
      }
    });
  }
  renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLostCount++; }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => { restoreAfterContextLoss(); }, false);

  /* ────────────────────────── 공통 텍스처 ────────────────────────── */
  function floorTexture() {
    const c = makeCanvas(1024, 1024), g = c.getContext('2d');
    const R = rng(20261216);
    g.fillStyle = '#c6996a'; g.fillRect(0, 0, 1024, 1024);
    const rows = 6, rh = 1024 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      // plank segments with staggered joints
      let x = -((r * 197) % 420);
      while (x < 1024) {
        const w = 300 + Math.floor(R() * 360);
        const tone = (R() - 0.5);
        const base = [199 + tone * 26, 152 + tone * 22, 105 + tone * 18];
        const grd = g.createLinearGradient(0, y, 0, y + rh);
        grd.addColorStop(0, `rgb(${base[0] + 12 | 0},${base[1] + 10 | 0},${base[2] + 8 | 0})`);
        grd.addColorStop(.5, `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`);
        grd.addColorStop(1, `rgb(${base[0] - 14 | 0},${base[1] - 12 | 0},${base[2] - 10 | 0})`);
        g.fillStyle = grd;
        g.fillRect(x, y, w, rh);
        // wood grain lines
        g.save();
        g.beginPath(); g.rect(x, y, w, rh); g.clip();
        for (let k = 0; k < 14; k++) {
          const gy = y + R() * rh;
          g.strokeStyle = R() > 0.5 ? 'rgba(120,80,45,.13)' : 'rgba(255,230,190,.10)';
          g.lineWidth = 1 + R() * 2.4;
          g.beginPath();
          g.moveTo(x, gy);
          const amp = (R() - 0.5) * 14;
          g.bezierCurveTo(x + w * .3, gy + amp, x + w * .6, gy - amp, x + w, gy + (R() - .5) * 8);
          g.stroke();
        }
        // knot
        if (R() < .22) {
          const kx = x + w * (.25 + R() * .5), ky = y + rh * (.3 + R() * .4);
          for (let q = 0; q < 3; q++) {
            g.strokeStyle = 'rgba(105,70,40,.22)'; g.lineWidth = 2;
            g.beginPath(); g.ellipse(kx, ky, 9 + q * 7, 4 + q * 3.2, 0, 0, Math.PI * 2); g.stroke();
          }
        }
        g.restore();
        // joint
        g.fillStyle = 'rgba(80,50,28,.45)'; g.fillRect(x + w - 2, y, 3, rh);
        x += w;
      }
      // row seam
      g.fillStyle = 'rgba(86,56,32,.42)'; g.fillRect(0, y, 1024, 3);
      g.fillStyle = 'rgba(255,235,205,.20)'; g.fillRect(0, y + 3, 1024, 2);
    }
    const t = canvasTex(c, { repeat: [4.5, 4.2], aniso });
    return t;
  }

  function wallpaperTexture() {
    const c = makeCanvas(256, 512), g = c.getContext('2d');
    g.fillStyle = '#ece4d1'; g.fillRect(0, 0, 256, 512);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = 'rgba(210,198,172,.36)'; g.fillRect(x, 0, 10, 512);
      g.fillStyle = 'rgba(255,250,238,.32)'; g.fillRect(x + 16, 0, 4, 512);
    }
    for (let y = 28; y < 512; y += 64) {
      for (let x = 44; x < 256; x += 64) {
        g.fillStyle = 'rgba(184,165,128,.24)';
        g.beginPath();
        g.moveTo(x, y - 6); g.quadraticCurveTo(x + 6, y, x, y + 6); g.quadraticCurveTo(x - 6, y, x, y - 6);
        g.fill();
      }
    }
    return canvasTex(c, { repeat: [11, 1], aniso });
  }

  function windowTexture() {
    const c = makeCanvas(512, 384), g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, 384);
    sky.addColorStop(0, '#a9d6ef'); sky.addColorStop(.55, '#d9eef8'); sky.addColorStop(1, '#fbf1d6');
    g.fillStyle = sky; g.fillRect(0, 0, 512, 384);
    // sun glow
    const sun = g.createRadialGradient(380, 78, 4, 380, 78, 190);
    sun.addColorStop(0, 'rgba(255,250,224,.95)'); sun.addColorStop(.4, 'rgba(255,244,200,.45)'); sun.addColorStop(1, 'rgba(255,244,200,0)');
    g.fillStyle = sun; g.fillRect(0, 0, 512, 384);
    // clouds
    const cloud = (x, y, s) => {
      g.fillStyle = 'rgba(255,255,255,.82)';
      for (const [dx, dy, r] of [[0, 0, 34], [34, -12, 30], [66, 2, 26], [-30, 8, 24], [20, 12, 28]]) {
        g.beginPath(); g.ellipse(x + dx * s, y + dy * s, r * s, r * .68 * s, 0, 0, Math.PI * 2); g.fill();
      }
    };
    cloud(120, 96, 1); cloud(300, 150, .7);
    // trees
    const R = rng(77);
    for (let i = 0; i < 26; i++) {
      const x = R() * 512, y = 300 + R() * 50, r = 24 + R() * 34;
      const greens = ['#7fae7d', '#6c9c6f', '#93bd8c', '#5d8c63', '#a5c893'];
      g.fillStyle = greens[Math.floor(R() * greens.length)];
      g.beginPath(); g.ellipse(x, y, r * 1.25, r, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#89b07f'; g.fillRect(0, 356, 512, 28);
    // glass sheen
    g.fillStyle = 'rgba(255,255,255,.16)';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(160, 0); g.lineTo(40, 384); g.lineTo(0, 384); g.fill();
    return canvasTex(c, { aniso });
  }

  function haloTexture() {
    const c = makeCanvas(256, 256), g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 20, 128, 128, 126);
    grd.addColorStop(0, 'rgba(255,236,178,0)');
    grd.addColorStop(.62, 'rgba(255,230,160,0)');
    grd.addColorStop(.8, 'rgba(255,226,150,.85)');
    grd.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    return canvasTex(c, { srgb: true });
  }

  function blobShadowTexture() {
    const c = makeCanvas(128, 128), g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(20,26,22,.55)');
    grd.addColorStop(.6, 'rgba(20,26,22,.30)');
    grd.addColorStop(1, 'rgba(20,26,22,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return canvasTex(c, { srgb: true });
  }

  function woodDarkTexture() {
    const c = makeCanvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#7a5637'; g.fillRect(0, 0, 256, 256);
    const R = rng(9);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = R() > .5 ? 'rgba(60,38,20,.25)' : 'rgba(198,150,100,.14)';
      g.lineWidth = 1 + R() * 2;
      const y = R() * 256;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + R() * 12 - 6, 170, y + R() * 12 - 6, 256, y); g.stroke();
    }
    return canvasTex(c, { aniso });
  }

  /* ────────────────────────── 조명 ────────────────────────── */
  const hemi = new THREE.HemisphereLight(0xfff7e8, 0xb7a18b, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0d2, 2.2);
  sun.position.set(4, 6.5, 9);
  sun.target.position.set(0, 0, -1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -24; sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
  sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 40;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight(0xfff8ee, 0.45);
  fill.position.set(-4, 3.2, 8);
  scene.add(fill);

  const pointLights = [];
  for (const x of [-8, 8]) {
    const pl = new THREE.PointLight(0xffe4b8, 30, 22, 2);
    pl.position.set(x, 3.05, 0.3);
    scene.add(pl);
    pointLights.push(pl);
  }
  const endGlow = new THREE.PointLight(0xfff1d4, 30, 16, 2);
  endGlow.position.set(17.5, 2.2, 0);
  scene.add(endGlow);

  /* ────────────────────────── 복도 구조 ────────────────────────── */
  const LEN = 44, HALF = LEN / 2;
  const WZ = 3.2;          // 벽면 z
  const CZ = 0;            // 복도 중앙 z
  const CH = 3.5;          // 천장 높이
  const WALL_FRONT = -3.14; // 갤러리 벽 앞면 z

  const floorMap = floorTexture();
  const wallMap = wallpaperTexture();
  const winMap = windowTexture();
  const haloMap = haloTexture();
  const blobMap = blobShadowTexture();
  const darkWoodMap = woodDarkTexture();

  const matFloor = new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.34, metalness: 0.06, envMapIntensity: 0.85 });
  const matWallUpper = new THREE.MeshStandardMaterial({ map: wallMap, roughness: 0.94, envMapIntensity: 0.18 });
  const matWainscot = new THREE.MeshStandardMaterial({ color: 0xf4ecd9, roughness: 0.78, envMapIntensity: 0.28 });
  const matWainTrim = new THREE.MeshStandardMaterial({ color: 0xfdf7e9, roughness: 0.62, envMapIntensity: 0.3 });
  const matChairRail = new THREE.MeshStandardMaterial({ color: 0xb28457, roughness: 0.45, metalness: 0.05, envMapIntensity: 0.5 });
  const matBaseboard = new THREE.MeshStandardMaterial({ color: 0x8c6a4a, roughness: 0.55 });
  const matCeiling = new THREE.MeshBasicMaterial({ color: 0xf3eee3, toneMapped: true });
  const matLightPanel = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0cf, emissiveIntensity: 1.5, roughness: 0.5 });
  const matLightFrame = new THREE.MeshStandardMaterial({ color: 0x8e8779, roughness: 0.5, metalness: 0.3 });
  const matWhiteFrame = new THREE.MeshStandardMaterial({ color: 0xfbfaf4, roughness: 0.5 });
  const matGlass = new THREE.MeshBasicMaterial({ map: winMap, toneMapped: true });

  function addBox(w, h, d, x, y, z, mat, opt = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = !!opt.cast; m.receiveShadow = opt.receive !== false;
    scene.add(m);
    return m;
  }

  // 바닥
  {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(LEN, WZ * 2 + 0.4), matFloor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0);
    floor.receiveShadow = true;
    scene.add(floor);
    // 천장
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(LEN, WZ * 2 + 0.4), matCeiling);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, CH, 0);
    scene.add(ceil);
  }

  // 갤러리 벽 (z = -3.2) & 창가 벽 (z = +3.2)
  for (const side of [-1, 1]) {
    const z = side * (WZ + 0.06);
    addBox(LEN, CH - 1.05, 0.12, 0, 1.05 + (CH - 1.05) / 2, z, matWallUpper, { cast: false, receive: true });
    addBox(LEN, 1.05, 0.08, 0, 0.525, side * (WZ + 0.04), matWainscot);
    addBox(LEN, 0.14, 0.06, 0, 0.07, side * (WZ - 0.02), matBaseboard);
    addBox(LEN, 0.09, 0.08, 0, 1.07, side * (WZ - 0.03), matChairRail);
  }

  // 웨인스코팅 패널 몰딩 (InstancedMesh로 드로우콜 절약)
  {
    const xs = [];
    for (let x = -20.25; x <= 20.25; x += 1.5) xs.push(x);
    const dummy = new THREE.Object3D();
    const trimH = new THREE.InstancedMesh(new THREE.BoxGeometry(1.22, 0.04, 0.02), matWainTrim, xs.length * 4);
    const trimV = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 0.70, 0.02), matWainTrim, xs.length * 4);
    let ih = 0, iv = 0;
    for (const side of [-1, 1]) {
      const z = side * (WZ - 0.015);
      for (const x of xs) {
        for (const y of [0.22, 0.92]) { dummy.position.set(x, y, z); dummy.updateMatrix(); trimH.setMatrixAt(ih++, dummy.matrix); }
        for (const dx of [-0.61, 0.61]) { dummy.position.set(x + dx, 0.57, z); dummy.updateMatrix(); trimV.setMatrixAt(iv++, dummy.matrix); }
      }
    }
    scene.add(trimH, trimV);
  }

  // 창문 벽 (z = +3.2) 큰 창문들
  for (const x of [-15, -9, -3, 3, 9, 15]) {
    const g = new THREE.Group();
    g.position.set(x, 2.12, WZ - 0.005);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.68, 0.09), matWhiteFrame);
    frame.castShadow = false; g.add(frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.42), matGlass);
    glass.position.z = -0.05; glass.rotation.y = Math.PI; g.add(glass);
    // 창살
    const barV = new THREE.BoxGeometry(0.055, 1.42, 0.045); barV.translate(0, 0, -0.055);
    const mv = new THREE.Mesh(barV, matWhiteFrame); g.add(mv);
    const barH = new THREE.BoxGeometry(1.86, 0.055, 0.045); barH.translate(0, 0.08, -0.055);
    const mh = new THREE.Mesh(barH, matWhiteFrame); g.add(mh);
    // 창턱
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.2), matWainTrim);
    sill.position.set(0, -0.87, -0.06); sill.castShadow = true; g.add(sill);
    scene.add(g);
  }

  // 창문 햇살 빔 (부드러운 광선)
  {
    const bc = makeCanvas(64, 256), bg = bc.getContext('2d');
    const grd = bg.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, 'rgba(255,236,186,.55)'); grd.addColorStop(.55, 'rgba(255,236,186,.22)'); grd.addColorStop(1, 'rgba(255,236,186,0)');
    bg.fillStyle = grd; bg.fillRect(0, 0, 64, 256);
    const beamMap = canvasTex(bc, { srgb: true });
    const beamMat = new THREE.MeshBasicMaterial({ map: beamMap, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (const x of [-9, -3, 3]) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 4.1), beamMat);
      beam.position.set(x + 0.2, 1.36, 1.45);
      beam.rotation.x = -2.22;
      beam.renderOrder = 2;
      scene.add(beam);
    }
  }

  // 천장 LED 매입등 (InstancedMesh)
  {
    const pos = [];
    for (let x = -18; x <= 18; x += 4) for (const z of [-0.78, 0.78]) pos.push([x, z]);
    const dummy = new THREE.Object3D();
    const frames = new THREE.InstancedMesh(new THREE.BoxGeometry(2.0, 0.025, 0.34), matLightFrame, pos.length);
    const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(1.84, 0.03, 0.24), matLightPanel, pos.length);
    pos.forEach(([x, z], i) => {
      dummy.position.set(x, CH - 0.012, z); dummy.updateMatrix(); frames.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, CH - 0.03, z); dummy.updateMatrix(); panels.setMatrixAt(i, dummy.matrix);
    });
    scene.add(frames, panels);
  }

  // 복도 끝 창 (x = +20) — 빛이 들어오는 포근한 끝 배경
  {
    addBox(0.7, CH, 6.4, -HALF + 0.35, CH / 2, 0, matWainscot);
    addBox(0.7, CH, 6.4, HALF - 0.35, CH / 2, 0, matWallUpper);
    const endG = new THREE.Group();
    endG.position.set(HALF - 0.72, 2.05, 0);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 2.7), matWhiteFrame); endG.add(fr);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.86), matGlass);
    gl.rotation.y = -Math.PI / 2; gl.position.x = -0.07; endG.add(gl);
    const bv = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.86, 0.06), matWhiteFrame); bv.position.x = -0.085; endG.add(bv);
    const bh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.35), matWhiteFrame); bh.position.set(-0.085, 0.1, 0); endG.add(bh);
    scene.add(endG);
    // 낮은 수납장
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 2.6), new THREE.MeshStandardMaterial({ color: 0xe9dfc9, roughness: 0.7 }));
    cab.position.set(HALF - 1.2, 0.36, 0); cab.castShadow = true; cab.receiveShadow = true; scene.add(cab);
  }

  /* ────────────────────────── 소품 ────────────────────────── */
  const matPot = new THREE.MeshStandardMaterial({ color: 0xe7ddcc, roughness: 0.55, envMapIntensity: 0.4 });
  const matPotSoil = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1 });
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x6d4f36, roughness: 0.8 });
  const leafMats = [0x4c7a54, 0x63935f, 0x3d6a4b, 0x76a56b].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, flatShading: true }));
  const matBenchWood = new THREE.MeshStandardMaterial({ map: darkWoodMap, color: 0xd8b58a, roughness: 0.55, envMapIntensity: 0.4 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.4, metalness: 0.65 });

  function makePlant(x, z, scale = 1, tall = false) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.17, 0.38, 24), matPot);
    pot.position.y = 0.19; pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.022, 10, 28), matPot);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.385; g.add(rim);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.02, 24), matPotSoil);
    soil.position.y = 0.395; g.add(soil);
    const R = rng(Math.floor(x * 31 + z * 7 + 50));
    if (tall) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.15, 10), matTrunk);
      trunk.position.y = 0.95; trunk.castShadow = true; g.add(trunk);
      for (let i = 0; i < 11; i++) {
        const a = i * 0.9, h = 1.15 + i * 0.075;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.2 + R() * 0.08, 12, 10), leafMats[i % leafMats.length]);
        leaf.scale.set(1.25, 0.62, 1.0);
        leaf.position.set(Math.cos(a) * (0.2 + R() * 0.12), h, Math.sin(a) * (0.2 + R() * 0.1) + 0.02);
        leaf.rotation.z = (R() - 0.5) * 0.5; leaf.castShadow = true; g.add(leaf);
      }
    } else {
      for (let i = 0; i < 12; i++) {
        const a = i * 1.35, rad = 0.12 + R() * 0.2;
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17 + R() * 0.09, 1), leafMats[i % leafMats.length]);
        leaf.scale.set(1.05, 1.35 + R() * 0.5, 1.05);
        leaf.position.set(Math.cos(a) * rad, 0.55 + R() * 0.34, Math.sin(a) * rad * 0.8);
        leaf.rotation.set(R(), R() * 3, R());
        leaf.castShadow = true; g.add(leaf);
      }
    }
    scene.add(g);
    return g;
  }

  function makeBench(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    for (let i = -1; i <= 1; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.045, 0.125), matBenchWood);
      slat.position.set(0, 0.455, i * 0.145); slat.castShadow = true; slat.receiveShadow = true; g.add(slat);
    }
    for (const dx of [-0.64, 0.64]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.455, 0.42), matMetal);
      leg.position.set(dx, 0.2275, 0); leg.castShadow = true; g.add(leg);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), matMetal);
      post.position.set(dx, 0.70, -0.22); post.rotation.x = -0.1; post.castShadow = true; g.add(post);
    }
    for (const y of [0.74, 0.90]) {
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.11, 0.045), matBenchWood);
      back.position.set(0, y, -0.235 - (y - 0.74) * 0.1); back.rotation.x = -0.1; back.castShadow = true; g.add(back);
    }
    scene.add(g);
    return g;
  }

  // 화분·벤치 배치
  makePlant(-12.8, -2.62, 1.0, true);
  makePlant(-3.9, -2.68, 0.92, false);
  makePlant(3.9, -2.72, 0.8, false);
  makePlant(12.6, -2.62, 1.0, true);
  makeBench(-3.85, -2.45);
  makeBench(3.85, -2.45);

  // 벽면 현판 (로고 + 이름)
  const plaqueCanvas = makeCanvas(1024, 256);
  {
    const g = plaqueCanvas.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#295e50'); grd.addColorStop(1, '#1c4439');
    g.fillStyle = grd; roundRect(g, 0, 0, 1024, 256, 26); g.fill();
    g.strokeStyle = '#d9b56c'; g.lineWidth = 8; roundRect(g, 12, 12, 1000, 232, 20); g.stroke();
    g.fillStyle = '#f6eeda'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 86px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText('만천초 영상 교육원', 512, 106);
    g.font = '700 30px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillStyle = '#d9c79b';
    g.fillText('M A N C H E O N   V I D E O   A C A D E M Y', 512, 186);
  }
  {
    const mat = new THREE.MeshStandardMaterial({ map: canvasTex(plaqueCanvas, { aniso }), roughness: 0.55, metalness: 0.1, envMapIntensity: 0.4 });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.675, 0.06), mat);
    plaque.position.set(-11.9, 2.72, WALL_FRONT - 0.015);
    scene.add(plaque);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.77, 0.035), matChairRail);
    plate.position.set(-11.9, 2.72, WALL_FRONT - 0.03);
    scene.add(plate);
  }

  // 바닥 매트(러너) — 은은한 딥그린 패턴
  {
    const c = makeCanvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#2d5a52'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(233,220,184,.35)'; g.lineWidth = 6; g.strokeRect(12, 12, 232, 232);
    g.strokeStyle = 'rgba(233,220,184,.20)'; g.lineWidth = 3;
    for (let i = -256; i < 256; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke();
      g.beginPath(); g.moveTo(i + 256, 0); g.lineTo(i, 256); g.stroke();
    }
    const map = canvasTex(c, { repeat: [10, 1], aniso });
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.96, envMapIntensity: 0.05 });
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(20.5, 1.25), mat);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(-0.8, 0.006, 0.55);
    runner.receiveShadow = true;
    scene.add(runner);
  }

  /* ────────────────────────── 포스터 시스템 ────────────────────────── */
  const posterRoot = new THREE.Group();
  scene.add(posterRoot);
  const posterById = new Map();
  let posterOrder = [];

  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();
  function loadTexture(url) {
    if (texCache.has(url)) return texCache.get(url);
    const p = new Promise((resolve) => {
      texLoader.load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = aniso;
        resolve(t);
      }, undefined, () => resolve(null));
    });
    texCache.set(url, p);
    return p;
  }

  const watchedRibbonCanvas = makeCanvas(360, 112);
  {
    const g = watchedRibbonCanvas.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 112);
    grd.addColorStop(0, '#2f8a60'); grd.addColorStop(1, '#1f6b49');
    g.fillStyle = grd; roundRect(g, 4, 8, 352, 92, 46); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4; roundRect(g, 12, 16, 336, 76, 38); g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 44px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText('✓ 시청 완료', 180, 58);
  }
  const ribbonTex = canvasTex(watchedRibbonCanvas, { aniso });

  function drawTitlePlate(film) {
    // 1.5배 해상도(1536×276)로 그려 비스듬한 각도에서도 글씨가 또렷하게
    const c = makeCanvas(1536, 276), g = c.getContext('2d');
    g.scale(1.5, 1.5);
    g.fillStyle = '#fbf7ec'; roundRect(g, 0, 0, 1024, 184, 14); g.fill();
    const accent = film.tag === '학교회계' ? '#b5651d' : film.tag === '안전보건' ? '#2f7d5b' : '#4b6a9b';
    g.fillStyle = accent; g.fillRect(0, 0, 14, 184);
    g.fillStyle = accent; g.font = '800 28px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(film.tag || '교육영상', 46, 56);
    let size = 52;
    const title = film.title || '교육영상';
    g.textBaseline = 'alphabetic';
    do { g.font = `800 ${size}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`; size -= 2; } while (g.measureText(title).width > 940 && size > 26);
    g.fillStyle = '#22352f';
    g.fillText(title, 44, 126);
    const t = canvasTex(c, { aniso });
    return t;
  }

  function plaqueAccent(tag) {
    return tag === '학교회계' ? '#c07a2a' : tag === '안전보건' ? '#2f8a60' : '#48689e';
  }

  /* 액자 바로 아래 큰 제목 명판 — 짙은 남색 바탕에 크림색 굵은 글씨(제목 + 시간) */
  function drawPlaque(entry, film) {
    const canvas = entry.plaqueCanvas, g = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1a3054'); bg.addColorStop(0.55, '#122544'); bg.addColorStop(1, '#0c1b33');
    g.fillStyle = bg; roundRect(g, 3, 3, W - 6, H - 6, 24); g.fill();
    g.lineWidth = 6; g.strokeStyle = '#e2bd74'; roundRect(g, 6, 6, W - 12, H - 12, 21); g.stroke();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,240,205,.22)'; roundRect(g, 18, 18, W - 36, H - 36, 14); g.stroke();

    const tag = film.tag || '교육영상';
    const len = film.length || '';

    // 상단 왼쪽: 분류 배지
    g.font = '700 34px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    g.textBaseline = 'middle'; g.textAlign = 'left';
    const tagW = g.measureText(tag).width + 40;
    g.fillStyle = plaqueAccent(tag);
    roundRect(g, 40, 30, tagW, 48, 24); g.fill();
    g.fillStyle = '#fff8e8';
    g.fillText(tag, 60, 55);

    // 상단 오른쪽: 재생 시간
    if (len) {
      g.font = '700 36px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
      g.textAlign = 'right';
      g.fillStyle = '#f5d9a2';
      g.fillText('재생 ' + len, W - 44, 55);
    }

    // 제목: 최대 2줄, 크고 굵게 — 명판 안에 꽉 차도록 자동 크기 조절
    const title = String(film.title || '교육영상').replace(/\s+/g, ' ').trim();
    const words = title.split(' ');
    const maxW = W - 96;
    const top = 94, bottom = H - 16;
    const fontOf = (s) => `800 ${s}px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif`;
    const wrap = (size) => {
      g.font = fontOf(size);
      const lines = []; let cur = '';
      for (const w of words) {
        const cand = cur ? cur + ' ' + w : w;
        if (g.measureText(cand).width > maxW && cur) { lines.push(cur); cur = w; } else cur = cand;
      }
      if (cur) lines.push(cur);
      let widest = 0;
      for (const ln of lines) widest = Math.max(widest, g.measureText(ln).width);
      return { lines, widest };
    };
    let size = 132, L = wrap(size);
    while (size > 40 && (L.lines.length > 2 || L.widest > maxW || L.lines.length * size * 1.12 > bottom - top)) {
      size -= 2; L = wrap(size);
    }
    if (L.lines.length > 2) L = { lines: L.lines.slice(0, 2), widest: maxW };
    const lineH = size * 1.12;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let y = top + (bottom - top - L.lines.length * lineH) / 2 + lineH / 2;
    for (const ln of L.lines) {
      g.fillStyle = 'rgba(4,10,22,.6)';
      g.fillText(ln, W / 2 + 3, y + 4);
      g.fillStyle = '#fff8e8';
      g.fillText(ln, W / 2, y);
      y += lineH;
    }
    if (entry.plaqueTex) entry.plaqueTex.needsUpdate = true;
  }

  function makePosterMesh(film) {
    const grp = new THREE.Group();
    grp.userData.film = film.id;

    const matFrame = new THREE.MeshStandardMaterial({ color: 0x6c4a2e, roughness: 0.42, metalness: 0.12, envMapIntensity: 0.55 });
    const matGold = new THREE.MeshStandardMaterial({ color: 0xd8b46c, roughness: 0.3, metalness: 0.7, envMapIntensity: 0.9 });
    const matMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ea, roughness: 0.92, envMapIntensity: 0.12 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.48, 0.09), matFrame);
    frame.castShadow = true; frame.receiveShadow = true; grp.add(frame);
    const fillet = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.36, 0.094), matGold);
    grp.add(fillet);
    const matBoard = new THREE.Mesh(new THREE.BoxGeometry(1.80, 1.28, 0.02), matMat);
    matBoard.position.z = 0.046; grp.add(matBoard);

    // 포스터 면은 조명 반사·스포트라이트 눈부심에 날아가지 않도록 조명 영향 없는 MeshBasicMaterial로
    const imgMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const img = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.89), imgMat);
    img.position.set(0, 0.145, 0.06);
    grp.add(img);

    const plateMat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.285), plateMat);
    plate.position.set(0, -0.415, 0.06);
    grp.add(plate);

    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.175), new THREE.MeshBasicMaterial({ map: ribbonTex, transparent: true, toneMapped: true }));
    ribbon.position.set(0.61, 0.61, 0.07);
    ribbon.rotation.z = -0.14;
    ribbon.visible = false;
    grp.add(ribbon);

    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.78, 2.18), new THREE.MeshBasicMaterial({
      map: haloMap, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe7a8,
    }));
    halo.position.z = 0.015;
    grp.add(halo);

    const hit = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 1.62), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    hit.position.z = 0.11;
    hit.userData.film = film.id;
    grp.add(hit);

    // 액자 바로 아래 큰 제목 명판 (벽면 부착 · 클릭하면 해당 포스터로 걸어감)
    const plaqueCanvas = makeCanvas(1600, 318);
    const plaqueTex = canvasTex(plaqueCanvas, { aniso });
    const plaqueMat = new THREE.MeshBasicMaterial({ map: plaqueTex, toneMapped: false });
    const plaqueBack = new THREE.Mesh(
      new THREE.BoxGeometry(2.24, 0.48, 0.035),
      new THREE.MeshStandardMaterial({ color: 0x14243f, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.35 }),
    );
    plaqueBack.position.set(0, -0.99, -0.062);
    plaqueBack.castShadow = false; plaqueBack.receiveShadow = false;
    grp.add(plaqueBack);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 0.43), plaqueMat);
    plaque.position.set(0, -0.99, -0.04);
    grp.add(plaque);
    const plaqueHit = new THREE.Mesh(new THREE.PlaneGeometry(2.28, 0.52), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    plaqueHit.position.set(0, -0.99, -0.02);
    plaqueHit.userData.film = film.id;
    grp.add(plaqueHit);

    posterRoot.add(grp);
    const entry = {
      id: film.id, title: film.title, grp, img, imgMat, plate, plateMat, ribbon, halo, hit, frame, fillet,
      plaque, plaqueMat, plaqueCanvas, plaqueTex, plaqueBack, plaqueHit, hits: [hit, plaqueHit], glow: 1,
      x: 0, stationX: 0, texLoaded: false, data: film,
    };
    posterById.set(film.id, entry);

    // 제목 판 + 아래 큰 명판 + 포스터 이미지 텍스처
    entry.plateMat.map = drawTitlePlate(film);
    entry.plateMat.needsUpdate = true;
    drawPlaque(entry, film);
    const posterUrl = film.poster || './logo.png';
    loadTexture(posterUrl).then((t) => {
      if (!t || posterById.get(film.id) !== entry) return;
      entry.imgMat.map = t;
      entry.imgMat.needsUpdate = true;
      entry.texLoaded = true;
    });
    ribbon.visible = !!film.watched;
    return entry;
  }

  // 포스터 스포트라이트 풀 (최대 3개)
  const spotPool = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.SpotLight(0xffedc6, 0, 10, 0.62, 0.9, 1.3);
    sp.position.set(0, 3.3, -1.7);
    sp.target.position.set(0, POSTER_Y, WALL_FRONT);
    scene.add(sp, sp.target);
    const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.2, 14), matMetal);
    fixture.rotation.x = 0.62;
    fixture.position.set(0, 3.4, -1.95);
    fixture.visible = false;
    scene.add(fixture);
    spotPool.push({ sp, fixture });
  }

  function layoutPosters() {
    const n = posterOrder.length;
    if (!n) return;
    let xs;
    if (n === 1) xs = [0];
    else if (n <= 3) {
      const spacing = 7.5, start = -((n - 1) * spacing) / 2;
      xs = posterOrder.map((_, i) => start + i * spacing);
    } else {
      // 4편 이상: 첫 포스터는 제자리(-7.5)에 두고 오른쪽으로 이어 붙임
      const spacing = Math.min(6.2, 20 / (n - 1));
      xs = posterOrder.map((_, i) => -7.5 + i * spacing);
    }
    posterOrder.forEach((id, i) => {
      const p = posterById.get(id);
      if (!p) return;
      const px = xs[i];
      p.x = px;
      p.stationX = clamp(px - 1.25, -13.6, 12.6);
      p.grp.position.set(px, POSTER_Y, WALL_FRONT + 0.06);
    });
    spotPool.forEach((s, i) => {
      const p = posterById.get(posterOrder[i]);
      const on = !!p;
      s.sp.visible = on; s.fixture.visible = on;
      if (on) {
        s.sp.position.set(p.x, 3.32, -1.72);
        s.sp.target.position.set(p.x, POSTER_Y, WALL_FRONT + 0.06);
        s.sp.intensity = 14;
        s.fixture.position.set(p.x, 3.4, -1.95);
      }
    });
    // 전시 구성이 바뀌어 갑자기 가까워진 포스터는 바로 자동으로 열지 않도록 잠시 막아 둠
    for (const id of posterOrder) {
      const p = posterById.get(id);
      if (p && Math.abs(state.x - p.stationX) <= NEAR_DIST) state.suppress.add(id);
    }
  }

  function syncPosters(films) {
    const ids = new Set(films.map(f => f.id));
    for (const id of [...posterById.keys()]) {
      if (!ids.has(id)) {
        const p = posterById.get(id);
        if (p) { posterRoot.remove(p.grp); p.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
        posterById.delete(id);
      }
    }
    for (const f of films) {
      let p = posterById.get(f.id);
      if (!p) p = makePosterMesh(f);
      else {
        const prev = p.data;
        if (!prev || prev.title !== f.title || prev.tag !== f.tag || prev.length !== f.length) {
          p.plateMat.map = drawTitlePlate(f);
          p.plateMat.needsUpdate = true;
          drawPlaque(p, f);
        }
      }
      p.title = f.title;
      p.ribbon.visible = !!f.watched;
      p.data = f;
    }
    posterOrder = films.map(f => f.id);
    layoutPosters();
  }
  function setWatched(id, watched) {
    const p = posterById.get(id);
    if (p) p.ribbon.visible = !!watched;
  }

  /* ────────────────────────── 아바타 ────────────────────────── */
  let avatarRoot = null, avatarParts = null, avatarGender = '';
  let badgeCanvas = null, badgeTex = null;

  function drawBadge(name, job) {
    if (!badgeCanvas) return;
    const g = badgeCanvas.getContext('2d');
    const W = badgeCanvas.width, H = badgeCanvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#ffffff'; roundRect(g, 2, 2, W - 4, H - 4, 16); g.fill();
    g.strokeStyle = '#c9d3dc'; g.lineWidth = 4; roundRect(g, 2, 2, W - 4, H - 4, 16); g.stroke();
    g.fillStyle = JOB_ACCENT[job] || '#2f5c9e'; roundRect(g, 2, 2, W - 4, 26, 12); g.fill();
    g.fillRect(2, 16, W - 4, 12);
    const label = String(name || '교직원').slice(0, 8);
    let size = 52;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    do { g.font = `800 ${size}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`; size -= 3; } while (g.measureText(label).width > W - 28 && size > 22);
    g.fillStyle = '#1f2f3a';
    g.fillText(label, W / 2, 74);
    if (badgeTex) badgeTex.needsUpdate = true;
  }

  function drawFaceTexture() {
    const c = makeCanvas(512, 427), g = c.getContext('2d');
    g.lineCap = 'round'; g.lineJoin = 'round';
    // 볼터치 (은은하고 따뜻한 핑크)
    for (const cx of [104, 408]) {
      const grd = g.createRadialGradient(cx, 306, 4, cx, 306, 70);
      grd.addColorStop(0, 'rgba(255,152,150,.40)');
      grd.addColorStop(.6, 'rgba(255,152,150,.14)');
      grd.addColorStop(1, 'rgba(255,152,150,0)');
      g.fillStyle = grd; g.beginPath(); g.ellipse(cx, 306, 72, 46, 0, 0, Math.PI * 2); g.fill();
    }
    // 눈썹 (부드러운 갈색 · 가늘고 완만한 곡선)
    g.strokeStyle = 'rgba(128,95,80,.78)'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(126, 164); g.quadraticCurveTo(166, 148, 206, 160); g.stroke();
    g.beginPath(); g.moveTo(306, 160); g.quadraticCurveTo(346, 148, 386, 164); g.stroke();
    // 눈 (동그랗고 순한 느낌)
    for (const cx of [166, 346]) {
      // 흰자 (부드러운 타원)
      g.fillStyle = 'rgba(255,252,250,.95)';
      g.beginPath(); g.ellipse(cx, 232, 40, 44, 0, 0, Math.PI * 2); g.fill();
      // 윗눈꺼풀 그늘 (깊지 않은 은은한 음영)
      const lid = g.createLinearGradient(0, 188, 0, 234);
      lid.addColorStop(0, 'rgba(150,120,120,.20)'); lid.addColorStop(1, 'rgba(150,120,120,0)');
      g.fillStyle = lid;
      g.beginPath(); g.ellipse(cx, 232, 39, 43, 0, Math.PI, Math.PI * 2); g.fill();
      // 홍채 (따뜻한 갈색)
      const grd = g.createLinearGradient(0, 200, 0, 272);
      grd.addColorStop(0, '#5c4539'); grd.addColorStop(.55, '#8e674e'); grd.addColorStop(1, '#c9a07c');
      g.fillStyle = grd;
      g.beginPath(); g.ellipse(cx, 234, 29, 34, 0, 0, Math.PI * 2); g.fill();
      // 동공 (작고 둥글게)
      g.fillStyle = '#3b2b26';
      g.beginPath(); g.ellipse(cx, 236, 13, 16, 0, 0, Math.PI * 2); g.fill();
      // 작은 흰 하이라이트
      g.fillStyle = 'rgba(255,255,255,.96)';
      g.beginPath(); g.arc(cx - 10, 220, 8.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.72)';
      g.beginPath(); g.arc(cx + 10, 250, 4.2, 0, Math.PI * 2); g.fill();
      // 윗눈꺼풀 선 (얇고 부드러운 갈색)
      g.strokeStyle = '#5e453b'; g.lineWidth = 6.5;
      g.beginPath(); g.ellipse(cx, 232, 40, 44, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
      // 아랫선 (아주 연하게)
      g.strokeStyle = 'rgba(110,80,70,.25)'; g.lineWidth = 3;
      g.beginPath(); g.ellipse(cx, 234, 31, 36, 0, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    }
    // 속눈썹 끝 (짧고 자연스럽게, 눈 바깥쪽만)
    g.strokeStyle = 'rgba(94,69,59,.75)'; g.lineWidth = 4.5;
    g.beginPath(); g.moveTo(129, 214); g.lineTo(118, 205); g.stroke();
    g.beginPath(); g.moveTo(383, 214); g.lineTo(394, 205); g.stroke();
    // 코 (작은 곡선)
    g.strokeStyle = 'rgba(214,162,138,.9)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(250, 300); g.quadraticCurveTo(256, 306, 262, 300); g.stroke();
    // 입 (부드러운 미소)
    g.strokeStyle = '#c26e74'; g.lineWidth = 7.5;
    g.beginPath(); g.moveTo(222, 340); g.quadraticCurveTo(256, 366, 290, 340); g.stroke();
    g.fillStyle = 'rgba(226,138,140,.28)';
    g.beginPath(); g.moveTo(224, 341); g.quadraticCurveTo(256, 366, 288, 341); g.quadraticCurveTo(256, 352, 224, 341); g.fill();
    const t = canvasTex(c, { srgb: true });
    return t;
  }
  const faceTexture = drawFaceTexture();

  function buildAvatar(gender, job, name) {
    const isF = gender !== '남';
    const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.68, metalness: o.m ?? 0, envMapIntensity: o.e ?? 0.35, flatShading: !!o.flat, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1, map: o.map || null });

    const skinMat = mat(0xf7d2b6, { r: 0.58, e: 0.4 });
    const hairMat = mat(isF ? 0x3d2823 : 0x231b1d, { r: 0.36, e: 0.55 });
    const hairHiMat = mat(isF ? 0x6a473b : 0x43343a, { r: 0.4, e: 0.5 });
    const topMat = isF ? mat(0x93add9, { r: 0.82, e: 0.3 }) : mat(0x273a62, { r: 0.66, e: 0.35 });
    const topDarkMat = isF ? mat(0x7d97c7, { r: 0.82, e: 0.3 }) : mat(0x1f2f50, { r: 0.66, e: 0.35 });
    const shirtMat = mat(0xfbfaf4, { r: 0.7, e: 0.25 });
    const skirtMat = mat(0x2a3f66, { r: 0.72, e: 0.3, flat: true, side: THREE.DoubleSide });
    const trouserMat = mat(0x2e3950, { r: 0.75, e: 0.28 });
    const sockMat = mat(0xf7f5ef, { r: 0.85 });
    const shoeMat = mat(isF ? 0xf7f4ec : 0x3c2c23, { r: 0.5, e: 0.3 });
    const soleMat = mat(isF ? 0xcdd6e2 : 0x211915, { r: 0.7 });
    const clipMat = mat(0xf29bb1, { r: 0.4, e: 0.4 });
    const goldMat = mat(0xe2bd6c, { r: 0.3, m: 0.6, e: 0.7 });

    const root = new THREE.Group();
    const lean = new THREE.Group(); root.add(lean);
    const yaw = new THREE.Group(); lean.add(yaw);
    const body = new THREE.Group(); yaw.add(body);

    function mesh(geo, material, parent, x = 0, y = 0, z = 0, cast = true) {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z); m.castShadow = cast; parent.add(m);
      return m;
    }

    /* 다리 */
    const legGeo = new THREE.CapsuleGeometry(isF ? 0.056 : 0.064, isF ? 0.41 : 0.40, 6, 14);
    const legMat = isF ? skinMat : trouserMat;
    const legL = new THREE.Group(); legL.position.set(-0.082, 0.62, 0); body.add(legL);
    const legR = new THREE.Group(); legR.position.set(0.082, 0.62, 0); body.add(legR);
    for (const [leg, sign] of [[legL, -1], [legR, 1]]) {
      mesh(legGeo, legMat, leg, 0, -0.255, 0);
      if (isF) mesh(new THREE.CylinderGeometry(0.061, 0.06, 0.085, 14), sockMat, leg, 0, -0.418, 0);
      // 신발 (둥근 앞코)
      const shoe = mesh(new THREE.SphereGeometry(0.075, 18, 12), shoeMat, leg, 0, isF ? -0.55 : -0.525, 0.028);
      shoe.scale.set(0.95, 0.62, 1.5);
      const sole = mesh(new THREE.SphereGeometry(0.074, 16, 10), soleMat, leg, 0, (isF ? -0.55 : -0.525) - 0.032, 0.03);
      sole.scale.set(0.96, 0.26, 1.48);
      // 신발 포인트 (female: pastel stripe)
      if (isF) {
        const strap = mesh(new THREE.TorusGeometry(0.058, 0.011, 8, 16, Math.PI), topMat, leg, 0, -0.522, 0.075);
        strap.rotation.x = 0.4; strap.rotation.z = Math.PI;
      }
    }

    /* 치마 / 바지 허리 */
    if (isF) {
      const skirt = mesh(new THREE.CylinderGeometry(0.148, 0.285, 0.35, 20, 1, true), skirtMat, body, 0, 0.70, 0);
      skirt.rotation.y = Math.PI / 20;
      // 허리 밴드
      mesh(new THREE.TorusGeometry(0.148, 0.018, 8, 24), topDarkMat, body, 0, 0.865, 0).rotation.x = Math.PI / 2;
    } else {
      const hips = mesh(new THREE.CylinderGeometry(0.150, 0.135, 0.20, 18), trouserMat, body, 0, 0.80, 0);
      hips.scale.z = 0.78;
      mesh(new THREE.TorusGeometry(0.15, 0.016, 8, 24), mat(0x232c40), body, 0, 0.89, 0).rotation.x = Math.PI / 2;
    }

    /* 몸통 (카디건/자켓) */
    const torso = mesh(new THREE.CapsuleGeometry(0.155, 0.20, 10, 24), topMat, body, 0, 1.0, 0);
    torso.scale.set(1.02, 1, 0.74);

    // 셔츠 V (흰색 카라)
    {
      const shape = new THREE.Shape();
      shape.moveTo(-0.072, 0.105); shape.lineTo(0.072, 0.105); shape.lineTo(0.014, -0.075); shape.quadraticCurveTo(0, -0.088, -0.014, -0.075); shape.closePath();
      const v = new THREE.Mesh(new THREE.ShapeGeometry(shape), shirtMat);
      v.position.set(0, 1.145, 0.118); v.rotation.x = -0.16;
      body.add(v);
      // 카라 날개
      for (const s of [-1, 1]) {
        const wing = mesh(new THREE.BoxGeometry(0.07, 0.028, 0.012), shirtMat, body, s * 0.048, 1.222, 0.098);
        wing.rotation.z = s * -0.55; wing.rotation.x = -0.25;
      }
      // 카디건 버튼
      for (const y of [1.03, 0.96]) mesh(new THREE.SphereGeometry(0.013, 10, 8), shirtMat, body, 0.01, y, 0.121, false);
      // 카디건 앞 여밈선
      const line = mesh(new THREE.BoxGeometry(0.012, 0.30, 0.01), topDarkMat, body, 0.01, 1.0, 0.112, false);
      line.rotation.x = 0.05;
    }

    // 명찰
    badgeCanvas = makeCanvas(256, 120);
    badgeTex = canvasTex(badgeCanvas, { aniso });
    drawBadge(name, job);
    {
      const bm = new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true, toneMapped: true });
      const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.112, 0.053), bm);
      badge.position.set(0.068, 1.075, 0.123);
      badge.rotation.x = -0.1;
      body.add(badge);
    }

    /* 팔 */
    const armGeo = new THREE.CapsuleGeometry(0.05, 0.25, 6, 14);
    const armL = new THREE.Group(); armL.position.set(-0.188, 1.155, 0); body.add(armL);
    const armR = new THREE.Group(); armR.position.set(0.188, 1.155, 0); body.add(armR);
    armL.rotation.z = -0.14; armR.rotation.z = 0.14;
    for (const arm of [armL, armR]) {
      mesh(armGeo, topMat, arm, 0, -0.155, 0);
      const hand = mesh(new THREE.SphereGeometry(0.052, 16, 12), skinMat, arm, 0, -0.33, 0);
      hand.scale.set(0.95, 1.05, 0.9);
      // 소매 커프스
      mesh(new THREE.CylinderGeometry(0.053, 0.053, 0.035, 14), shirtMat, arm, 0, -0.29, 0, false);
    }

    /* 목 & 머리 */
    mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.13, 16), skinMat, body, 0, 1.275, 0);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.30, 0);
    body.add(headGroup);
    const HC = 0.17; // 머리 중심 local y

    const head = mesh(new THREE.SphereGeometry(0.21, 28, 22), skinMat, headGroup, 0, HC, 0);
    head.scale.set(1, 1.02, 0.97);

    // 얼굴 텍스처 (구 표면에 맞춘 곡면 패치)
    {
      const R = 0.2135;
      const geo = new THREE.PlaneGeometry(0.30, 0.25, 14, 12);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        pos.setZ(i, Math.sqrt(Math.max(0.0001, R * R - x * x - y * y)));
      }
      geo.computeVertexNormals();
      const faceMat = new THREE.MeshStandardMaterial({ map: faceTexture, transparent: true, roughness: 0.6, metalness: 0, envMapIntensity: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const face = new THREE.Mesh(geo, faceMat);
      face.position.set(0, HC, 0.004);
      headGroup.add(face);
    }

    /* 헤어 */
    // 뒤 통머리
    const backHair = mesh(new THREE.SphereGeometry(0.238, 26, 20), hairMat, headGroup, 0, HC + 0.012, -0.075);
    backHair.scale.set(1.04, 0.98, 0.86);
    // 정수리 커버
    const crown = mesh(new THREE.SphereGeometry(0.228, 26, 20), hairMat, headGroup, 0, HC + 0.125, -0.018);
    crown.scale.set(1.03, 0.72, 0.99);
    // 앞머리 (둥근 컬)
    const bangPos = isF
      ? [[-0.155, 0.305, 0.135, 0.085], [-0.075, 0.325, 0.172, 0.082], [0.02, 0.332, 0.182, 0.08], [0.11, 0.322, 0.165, 0.082], [0.172, 0.30, 0.132, 0.078]]
      : [[-0.14, 0.318, 0.14, 0.078], [-0.055, 0.338, 0.168, 0.076], [0.045, 0.34, 0.168, 0.074], [0.135, 0.318, 0.14, 0.078]];
    for (const [bx, by, bz, br] of bangPos) {
      const b = mesh(new THREE.SphereGeometry(br, 16, 12), hairMat, headGroup, bx, HC + (by - HC), bz);
      b.scale.set(1.05, 0.78, 0.62);
      b.rotation.z = bx * -1.2;
    }
    // 하이라이트 (윤기)
    const shine = mesh(new THREE.SphereGeometry(0.115, 16, 10), hairHiMat, headGroup, -0.055, HC + 0.205, 0.04, false);
    shine.scale.set(1.35, 0.32, 0.7);
    shine.material = new THREE.MeshStandardMaterial({ color: isF ? 0x7a5546 : 0x54434a, roughness: 0.32, metalness: 0, transparent: true, opacity: 0.55 });

    if (isF) {
      // 옆머리 (단발 느낌)
      for (const s of [-1, 1]) {
        const lock = mesh(new THREE.CapsuleGeometry(0.06, 0.17, 8, 14), hairMat, headGroup, s * 0.195, HC - 0.02, 0.035);
        lock.rotation.z = s * 0.1;
        lock.scale.z = 0.85;
      }
      // 머리핀 (꽃/리본)
      const clip = mesh(new THREE.SphereGeometry(0.042, 14, 12), clipMat, headGroup, 0.175, HC + 0.135, 0.13, false);
      clip.scale.set(1.15, 0.85, 0.6); clip.rotation.z = 0.5;
      const clip2 = mesh(new THREE.SphereGeometry(0.03, 14, 12), clipMat, headGroup, 0.125, HC + 0.165, 0.14, false);
      clip2.scale.set(1.1, 0.8, 0.6); clip2.rotation.z = -0.4;
      mesh(new THREE.SphereGeometry(0.018, 12, 10), goldMat, headGroup, 0.155, HC + 0.152, 0.155, false);
    } else {
      // 남성: 옆머리 짧게
      for (const s of [-1, 1]) {
        const side = mesh(new THREE.SphereGeometry(0.09, 16, 12), hairMat, headGroup, s * 0.178, HC + 0.14, 0.01);
        side.scale.set(0.6, 0.9, 0.95);
      }
    }

    // 캐스팅 그림자 (블롭)
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.62), new THREE.MeshBasicMaterial({ map: blobMap, transparent: true, depthWrite: false, toneMapped: false }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.012;
    blob.renderOrder = 1;
    root.add(blob);

    return { root, lean, yaw, body, headGroup, legL, legR, armL, armR };
  }

  function disposeAvatar(root) {
    root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.map !== badgeTex && o.material.map !== faceTexture) {
        // 공유 재질(모든 material이 개별 생성이므로) 정리
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material.dispose();
      }
    });
  }

  function setProfile(profile) {
    const gender = profile.gender || '여';
    if (!avatarRoot || gender !== avatarGender) {
      if (avatarRoot) { scene.remove(avatarRoot); disposeAvatar(avatarRoot); }
      avatarGender = gender;
      avatarParts = buildAvatar(gender, profile.job || '행정직', profile.name || '');
      avatarRoot = avatarParts.root;
      scene.add(avatarRoot);
    } else {
      drawBadge(profile.name, profile.job || '행정직');
    }
    if (avatarRoot) avatarRoot.position.set(state.x, 0, AVATAR_Z);
  }

  /* ────────────────────────── 상태 & 입력 ────────────────────────── */
  const START_X = -11.8;
  const X_MIN = -13.4, X_MAX = 13.4;
  const state = {
    x: START_X, targetX: null, pendingFilm: null, vx: 0, hold: 0,
    phase: 0, walkAmt: 0, camX: START_X, nearFilm: null, hoverFilm: null,
    suppress: new Set(), dwell: 0, dwellFilm: null, yaw: IDLE_YAW, posterLook: 0,
  };

  function openFilm(id) {
    if (!id) return;
    state.dwell = 0; state.dwellFilm = null;
    opts.onOpenFilm?.(id);
  }
  function setHold(dir) {
    dir = Math.sign(dir || 0);
    if (dir !== 0) { state.targetX = null; state.pendingFilm = null; }
    state.hold = dir;
  }
  function suppressNear(id) {
    if (id) state.suppress.add(id);
    state.dwell = 0; state.dwellFilm = null;
  }
  function walkToX(x) {
    state.targetX = clamp(x, X_MIN, X_MAX);
    state.pendingFilm = null;
    state.hold = 0;
  }

  /* 포인터 레이캐스트 */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const pointer = { down: false, sx: 0, sy: 0, moved: false, x: 0, y: 0, inside: false };

  function setNdc(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
  }
  function pickPoster() {
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([...posterById.values()].flatMap(p => p.hits || [p.hit]), false);
    if (hits.length) return hits[0].object.userData.film;
    return null;
  }

  const dom = renderer.domElement;
  dom.style.touchAction = 'manipulation';
  dom.addEventListener('pointerdown', (ev) => {
    pointer.down = true; pointer.moved = false;
    pointer.sx = ev.clientX; pointer.sy = ev.clientY;
    pointer.x = ev.clientX; pointer.y = ev.clientY; pointer.inside = true;
  });
  dom.addEventListener('pointermove', (ev) => {
    pointer.x = ev.clientX; pointer.y = ev.clientY; pointer.inside = true;
    if (pointer.down && Math.hypot(ev.clientX - pointer.sx, ev.clientY - pointer.sy) > 8) pointer.moved = true;
  });
  dom.addEventListener('pointerleave', () => { pointer.inside = false; pointer.down = false; });
  dom.addEventListener('pointerup', (ev) => {
    if (!pointer.down) return;
    pointer.down = false;
    if (pointer.moved) return;
    setNdc(ev);
    const filmId = pickPoster();
    if (filmId) {
      const p = posterById.get(filmId);
      if (!p) return;
      if (Math.abs(state.x - p.stationX) <= NEAR_DIST + 0.25) {
        openFilm(filmId);
      } else {
        state.targetX = p.stationX;
        state.pendingFilm = filmId;
        state.hold = 0;
        opts.onWalkToFilm?.(filmId);
      }
      return;
    }
    // 바닥 클릭 → 그 위치로 걷기
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
      if (Math.abs(hitPoint.z) <= WZ && hitPoint.x >= -HALF && hitPoint.x <= HALF) {
        walkToX(hitPoint.x);
      }
    }
  });
  dom.addEventListener('pointercancel', () => { pointer.down = false; });

  /* ────────────────────────── 렌더 루프 ────────────────────────── */
  const clock = new THREE.Clock();
  let raf = 0;
  const tmpColor = new THREE.Color();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let elapsed = 0;

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    dom.style.width = '100%'; dom.style.height = '100%'; dom.style.display = 'block';
    camera.aspect = w / h;
    // 세로가 긴 모바일에서는 살짝 더 넓게
    camera.fov = w / h < 0.85 ? 58 : 52;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.12, clock.getDelta());
    elapsed += dt;

    /* 이동 */
    let dir = 0;
    if (state.hold) dir = state.hold;
    else if (state.targetX !== null) {
      const d = state.targetX - state.x;
      dir = Math.sign(d) * Math.min(1, 0.3 + Math.abs(d) * 0.9);
    }
    const wantVx = dir * SPEED;
    state.vx = damp(state.vx, wantVx, dir ? 9 : 11, dt);
    if (Math.abs(state.vx) < 0.01) state.vx = 0;
    const nx = clamp(state.x + state.vx * dt, X_MIN, X_MAX);
    if (state.targetX !== null && !state.hold) {
      const d = state.targetX - state.x;
      const remaining = state.targetX - nx;
      if (d * remaining <= 0) {
        // 목표 지점 도착
        state.x = state.targetX; state.vx = 0; state.targetX = null;
        const f = state.pendingFilm; state.pendingFilm = null;
        if (f) openFilm(f);
      } else {
        state.x = nx;
      }
    } else {
      state.x = nx;
    }

    const speedNorm = Math.abs(state.vx) / SPEED;
    state.walkAmt = damp(state.walkAmt, speedNorm > 0.06 ? 1 : 0, 10, dt);
    if (speedNorm > 0.03) state.phase += dt * 9.4 * (0.55 + speedNorm * 0.55);
    else state.phase += dt * 0.0;

    /* 가까운 포스터 감지 + 자동 열림 */
    let near = null, nearDist = 1e9;
    for (const id of posterOrder) {
      const p = posterById.get(id);
      if (!p) continue;
      const d = Math.abs(state.x - p.stationX);
      if (d <= NEAR_DIST && d < nearDist) { near = id; nearDist = d; }
    }
    if (near !== state.nearFilm) {
      state.nearFilm = near;
      state.dwell = 0; state.dwellFilm = null;
      opts.onNearPoster?.(near);
    }
    for (const id of [...state.suppress]) {
      const p = posterById.get(id);
      if (!p || Math.abs(state.x - p.stationX) > 2.5) state.suppress.delete(id);
    }
    if (state.nearFilm && !opts.isBlocked?.() && !state.suppress.has(state.nearFilm) && Math.abs(state.vx) < 0.45) {
      if (state.dwellFilm === state.nearFilm) state.dwell += dt;
      else { state.dwellFilm = state.nearFilm; state.dwell = 0; }
      if (state.dwell > 0.55) { const id = state.nearFilm; state.dwell = 0; state.dwellFilm = null; openFilm(id); }
    } else if (Math.abs(state.vx) >= 0.45) {
      state.dwell = 0; state.dwellFilm = null;
    }

    /* 카메라 */
    state.camX = damp(state.camX, state.x, 3.2, dt);
    camPos.set(state.camX - 3.05, 1.7 + Math.sin(state.phase) * 0.012 * state.walkAmt, 2.68);
    camLook.set(state.camX + 1.5, 1.22, -1.05);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    /* 아바타 */
    if (avatarParts) {
      avatarRoot.position.set(state.x, 0, AVATAR_Z);
      const p = avatarParts;
      const moving = Math.abs(state.vx) > 0.35;
      const nearPoster = state.nearFilm ? posterById.get(state.nearFilm) : null;
      let yawTarget;
      if (moving) {
        // 실제 이동 방향(atan2(dx, dz), 복도 ±X)으로 부드럽게 회전:
        // +X로 걸으면 뒷모습, -X로 걸어오면 앞모습이 보임
        yawTarget = Math.atan2(state.vx, 0);
      } else if (nearPoster) {
        // 액자 앞(관람 위치)에서는 미술관 벽(-Z)의 액자 쪽으로 몸을 틀어 감상하되,
        // 살짝 카메라 쪽으로 열어 옆모습이 자연스럽게 보이도록
        const toPoster = Math.atan2(nearPoster.x - state.x, (WALL_FRONT + 0.06) - AVATAR_Z);
        const toCam = Math.atan2(camPos.x - state.x, camPos.z - AVATAR_Z);
        yawTarget = angLerp(toPoster, toCam, 0.50);
      } else {
        // 서 있을 때는 복도 안쪽(+X)을 바라보는 자연스러운 뒷모습
        yawTarget = IDLE_YAW;
      }
      state.yaw = angLerp(state.yaw, yawTarget, 1 - Math.exp(-dt * 4.6));
      p.yaw.rotation.y = state.yaw;
      state.posterLook = damp(state.posterLook, (!moving && nearPoster) ? 1 : 0, 5, dt);
      p.lean.rotation.z = -state.vx / SPEED * 0.055;
      p.lean.rotation.x = 0; // (forward lean via body not needed)
      const sinp = Math.sin(state.phase);
      const w = state.walkAmt;
      p.legL.rotation.x = sinp * 0.62 * w;
      p.legR.rotation.x = -sinp * 0.62 * w;
      p.armL.rotation.x = -sinp * 0.52 * w;
      p.armR.rotation.x = sinp * 0.52 * w;
      p.armL.rotation.z = -0.14 - 0.03 * w;
      p.armR.rotation.z = 0.14 + 0.03 * w;
      p.body.position.y = Math.abs(Math.sin(state.phase)) * 0.026 * w + Math.sin(elapsed * 1.7) * 0.004;
      p.headGroup.rotation.z = Math.sin(elapsed * 0.9) * 0.022 + sinp * 0.028 * w;
      p.headGroup.rotation.x = Math.sin(elapsed * 1.25) * 0.014 - 0.10 * state.posterLook;
      p.headGroup.position.y = 1.30 + Math.abs(Math.sin(state.phase)) * 0.012 * w;
    }

    /* 포스터 하이라이트 + 호버 */
    if (pointer.inside && !pointer.down) {
      setNdc({ clientX: pointer.x, clientY: pointer.y });
      const h = pickPoster();
      state.hoverFilm = opts.isBlocked?.() ? null : h;
      dom.style.cursor = state.hoverFilm ? 'pointer' : 'default';
    } else if (!pointer.inside) {
      state.hoverFilm = null;
    }
    for (const id of posterOrder) {
      const p = posterById.get(id);
      if (!p) continue;
      const active = id === state.nearFilm || id === state.hoverFilm;
      const target = active ? (id === state.hoverFilm ? 0.6 : 0.4) : 0;
      const cur = p.halo.material.opacity;
      p.halo.material.opacity = damp(cur, target, 9, dt);
      const sc = damp(p.grp.scale.x, active ? 1.035 : 1, 9, dt);
      p.grp.scale.setScalar(sc);
      p.grp.position.y = POSTER_Y + Math.sin(elapsed * 1.4 + p.x) * (active ? 0.012 : 0.003);
      p.glow = damp(p.glow ?? 1, active ? 1.08 : 1, 8, dt);
      if (p.imgMat.color) p.imgMat.color.setScalar(p.glow);
    }

    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  /* ────────────────────────── 공개 API ────────────────────────── */
  const api = {
    isReady: true,
    setProfile,
    syncPosters,
    setWatched,
    setHold,
    suppressNear,
    walkToX,
    openNear() { if (state.nearFilm) openFilm(state.nearFilm); },
    resize,
    getStations() { const o = {}; for (const id of posterOrder) o[id] = posterById.get(id)?.stationX ?? 0; return o; },
    getPosterScreen(id) {
      const p = posterById.get(id);
      if (!p) return null;
      const v = new THREE.Vector3(p.grp.position.x, POSTER_Y, p.grp.position.z + 0.06).project(camera);
      const r = dom.getBoundingClientRect();
      return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    },
    getPlaqueScreen(id) {
      const p = posterById.get(id);
      if (!p) return null;
      const v = new THREE.Vector3();
      p.plaque.getWorldPosition(v);
      v.project(camera);
      const r = dom.getBoundingClientRect();
      return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    },
    getDebug() {
      return {
        x: state.x, vx: state.vx, camX: state.camX, nearFilm: state.nearFilm,
        posters: posterOrder.map(id => ({ id, x: posterById.get(id)?.x, stationX: posterById.get(id)?.stationX, texLoaded: posterById.get(id)?.texLoaded })),
        drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        webgl: !!renderer.getContext(), gender: avatarGender, contextLostCount,
        yaw: state.yaw, posterLook: state.posterLook, walkAmt: state.walkAmt,
      };
    },
    teleport(x) { state.x = clamp(x, X_MIN, X_MAX); state.targetX = null; state.camX = state.x; state.vx = 0; state.suppress.clear(); },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    },
  };
  return api;
}
