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

/* 복도 끝 LED 전광판에 흐를 요즘 신조어 — 기본값.
   실제 목록은 같은 사이트의 slang.json 에서 읽어 오며(매일 바뀔 수 있음),
   slang.json 을 불러오지 못했을 때만 이 내장 목록을 씁니다. */
const SLANG_FALLBACK = {
  updatedAt: '2026-12-16',
  items: [
    { word: '럭키비키', meaning: '무슨 일이든 좋게 생각하는 초긍정 마인드' },
    { word: '느좋', meaning: '‘느낌 좋다’의 줄임말, 분위기가 좋을 때' },
    { word: '추구미', meaning: '내가 추구하고 닮고 싶은 이미지·스타일' },
    { word: '캘박', meaning: '잊지 않게 캘린더에 일정을 바로 저장' },
    { word: '분좋카', meaning: '분위기 좋은 카페' },
    { word: '점메추', meaning: '점심 메뉴 추천' },
    { word: '도파밍', meaning: '재미와 자극을 찾아 콘텐츠를 계속 소비' },
    { word: '갓생', meaning: '부지런하고 계획적으로 사는 모범적인 삶' },
    { word: '월루', meaning: '월급 루팡, 일 없이 월급 받는 상태' },
    { word: '넵무새', meaning: '무슨 말이든 ‘넵’으로만 답하는 직장인' },
    { word: '오운완', meaning: '오늘 운동 완료!' },
    { word: '꾸안꾸', meaning: '꾸민 듯 안 꾸민 듯한 자연스러운 스타일' },
    { word: '영크크', meaning: '젊고 트렌디한 느낌 (반대말은 늙크크)' },
    { word: '짬바', meaning: '연차에서 나오는 여유와 노련미' },
    { word: '중꺾마', meaning: '중요한 건 꺾이지 않는 마음' },
  ],
};

const AVATAR_Z = 0;           // 복도 정중앙(카펫 한가운데) — 캐릭터는 state.z 로 좌우로도 걷는다
const IDLE_YAW = Math.PI / 2; // 복도 안쪽(+X)을 바라보고 서 있는 뒷모습
const START_ORBIT = Math.PI / 2; // 첫 화면 시점 — 복도 정면(+X, 복도 끝 신조어 LED 방향)을 바라보는 각도
const NEAR_DIST = 1.3;
const NEAR_Z = -0.8;          // 영상 벽(z=-3.2) 쪽으로 이만큼 다가가야 포스터 근접으로 본다
const POSTER_STAND_Z = -1.55; // 포스터를 누르고 걸어갈 때 서는 자리
const POSTER_Y = 1.8;
/* ── 영상 액자 다단 배치 ──
   3편까지는 지금처럼 큰 액자를 넓게 1줄로, 편수가 늘면 액자·명판을 줄이며
   위아래 2단·3단·4단으로 늘어놓는다(사진 갤러리 다단 배치와 같은 방식).
   액자 한 세트(회람 배지 위 ~ 명판 아래)의 높이는 2.28 이고, 1줄일 때 중심은 POSTER_Y. */
const POSTER_UNIT_TOP = 1.05;     // 액자 중심 → 회람 배지 위
const POSTER_UNIT_BOTTOM = -1.23; // 액자 중심 → 명판 아래
const POSTER_UNIT_H = POSTER_UNIT_TOP - POSTER_UNIT_BOTTOM;
const POSTER_ROW_TOP = 3.40;      // 천장(3.5) 아래 여유
const POSTER_ROW_BOTTOM = 0.55;   // 바닥 위 여유
const POSTER_SPAN_MULTI = 18;     // 다단일 때 가로로 펼치는 전체 폭 (입구 현판과 겹치지 않게)
const POSTER_SINGLE_MAX = 8;      // 1줄에 이만큼까지는 큰 액자 그대로
const SPEED = 2.45;

/* ── 360° 시점 궤도 ──
   시점 각도 θ 는 0 ~ 2π 를 한 바퀴 도는 값이며, 카메라는 캐릭터 둘레를 따라
   네 방향 구도를 지나며 돌아옵니다.
     θ = 0     : 창가 쪽에서 영상 포스터 벽(-Z)을 비스듬히 보는 구도
     θ = π/2   : 복도 정면(+X, 신조어 LED)을 바라보고 걷는 구도
     θ = π     : 반대편(+Z) 벽에 걸린 사진 액자를 정면으로 보는 구도
     θ = 3π/2  : 뒤돌아 입구(-X) 쪽을 바라보는 구도 — 온 길을 되돌아 걸어옵니다
   dx·dz·lx·lz 는 아바타(z=AVATAR_Z) 기준 상대값이고, 카메라 각도는 atan2(dx, dz) 입니다.
   네 구도 사이는 둥근 곡선(주기 Catmull-Rom)으로 이어 붙여 360° 내내 부드럽게 돕니다. */
const TAU = Math.PI * 2;
const VIEW_RIGS = [
  { dx: -1.60, dz: 2.55, y: 1.66, lx: 0, lz: 0, ly: 1.38 },      // 0     영상 벽 (캐릭터 정중앙)
  { dx: -3.48, dz: 0.0,  y: 1.65, lx: 0, lz: 0, ly: 1.42,        // π/2   복도 정면(LED, 캐릭터 정중앙)
    portrait: { dx: -2.62, dz: 0.0, y: 1.66, lx: 0, lz: 0, ly: 1.42 } },
  { dx: 0.0,   dz: -2.55, y: 1.60, lx: 0, lz: 0, ly: 1.50,       // π     사진 벽 (캐릭터 정중앙)
    portrait: { dx: 0.0, dz: -2.48, y: 1.60, lx: 0, lz: 0, ly: 1.52 } },
  { dx: 3.48,  dz: 0.0,  y: 1.65, lx: 0, lz: 0, ly: 1.42,        // 3π/2  뒤돌아 입구 (캐릭터 정중앙)
    portrait: { dx: 2.62, dz: 0.0, y: 1.66, lx: 0, lz: 0, ly: 1.42 } },
];
const CAM_Z_LIMIT = [-2.55, 2.55];   // 카메라가 벽(±3.2)을 뚫지 않도록
const LOOK_Z_LIMIT = [-2.5, 2.72];   // 시선 목표점이 벽 밖으로 나가지 않도록
/* 궤도가 벽에 닿지 않게 잡아 주는 둥근 사각 울타리 반지름
   (A: 복도 방향, B: 벽 쪽, N: 모서리 둥글기) */
const ORBIT_A = 3.9, ORBIT_B = 2.55, ORBIT_N = 8;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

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

  const camera = new THREE.PerspectiveCamera(52, 1, 0.25, 80);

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
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.02;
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

  /* 복도 끝 신조어 LED 전광판의 은은한 빛 번짐 — 천장 불을 끄면 이 빛만 도드라진다 */
  const ledNightGlow = new THREE.PointLight(0xffc27a, 0, 18, 1.8);
  ledNightGlow.position.set(19.4, 2.25, 0);
  scene.add(ledNightGlow);

  /* 복도 입구(-X) 문가의 따뜻한 불빛 — 야간 모드에서만 켜진다 */
  let entranceGlow = null;

  /* 천장 조명 온/오프(야간 스포트라이트 모드) 상태 */
  let lightsOn = false;     // 천장 불 꺼짐(기본) — 처음부터 야간 스포트라이트 모드
  let nightK = 1;           // 0 = 낮(천장 불 켜짐) → 1 = 야간(천장 불 꺼짐 · 스포트라이트)
  let nightDirty = true;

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

  // 창문 벽 (z = +3.2) — 반대편 벽 가운데는 사진 액자를 걸 수 있도록 비우고,
  // 양 끝에 큰 창문 두 개만 둔다(복도 끝 창과 함께 햇살이 들어오는 느낌 유지).
  const SIDE_WINDOWS = [-17.9, 17.9];
  for (const x of SIDE_WINDOWS) {
    const W0 = 3.05, H0 = 1.66;
    const g = new THREE.Group();
    g.position.set(x, 2.14, WZ - 0.005);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(W0 + 0.3, H0 + 0.28, 0.09), matWhiteFrame);
    frame.castShadow = false; g.add(frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W0 - 0.28, H0 - 0.24), matGlass);
    glass.position.z = -0.05; glass.rotation.y = Math.PI; g.add(glass);
    // 창살 — 세로 2개 · 가로 1개
    for (const bx of [-W0 / 6, W0 / 6]) {
      const barV = new THREE.BoxGeometry(0.06, H0 - 0.24, 0.045); barV.translate(bx, 0, -0.055);
      g.add(new THREE.Mesh(barV, matWhiteFrame));
    }
    const barH = new THREE.BoxGeometry(W0 - 0.28, 0.06, 0.045); barH.translate(0, 0.08, -0.055);
    g.add(new THREE.Mesh(barH, matWhiteFrame));
    // 창턱
    const sill = new THREE.Mesh(new THREE.BoxGeometry(W0 + 0.4, 0.06, 0.2), matWainTrim);
    sill.position.set(0, -0.9, -0.06); sill.castShadow = true; g.add(sill);
    scene.add(g);
  }

  // 창문 햇살 빔 (부드러운 광선)
  let beamMat = null;
  {
    const bc = makeCanvas(64, 256), bg = bc.getContext('2d');
    const grd = bg.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, 'rgba(255,236,186,.55)'); grd.addColorStop(.55, 'rgba(255,236,186,.22)'); grd.addColorStop(1, 'rgba(255,236,186,0)');
    bg.fillStyle = grd; bg.fillRect(0, 0, 64, 256);
    const beamMap = canvasTex(bc, { srgb: true });
    beamMat = new THREE.MeshBasicMaterial({ map: beamMap, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (const x of [-17.7, 17.7]) {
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

  // 복도 끝 벽 (x = ±HALF) — +X 끝은 창문을 없애 깔끔한 벽면으로 두고 대형 LED 전광판 자리로 쓴다
  {
    addBox(0.7, CH, 6.4, -HALF + 0.35, CH / 2, 0, matWainscot);
    addBox(0.7, CH, 6.4, HALF - 0.35, CH / 2, 0, matWallUpper);
  }

  /* ────────────────────────── 복도 끝 대형 LED 전광판 (요즘 신조어 보드) ──────────────────────────
     복도 끝(+X) 벽면 가운데 눈높이에 큰 검은 알루미늄 베젤의 LED 전광판을 달고,
     베젤 위에는 '신조어 LED' 간판을 붙였습니다.
     요즘 신조어를 큰 글씨로, 그 뜻을 아래 줄에 두고 오른쪽 → 왼쪽으로 흘려보냅니다.
     목록은 slang.json 에서 읽어 오며(매일 갱신 가능), 실패 시에만 SLANG_FALLBACK 사용. */
  /* ── 만천초 교표 (assets/mancheon-logo.png) ──
     웹 화면의 교표와 같은 그림을 3D 복도의 LED 간판과 입구 현판 위에 엠블럼으로 그려 넣는다. */
  const SCHOOL_LOGO_SRC = './assets/mancheon-logo.png';
  const schoolLogo = new Image();
  let schoolLogoReady = false;
  const logoRedraw = [];
  schoolLogo.onload = () => {
    schoolLogoReady = true;
    for (const fn of logoRedraw) { try { fn(); } catch (e) { /* 무시 */ } }
  };
  schoolLogo.onerror = () => { /* 교표를 못 읽으면 기존 간판 모습 그대로 */ };
  schoolLogo.src = SCHOOL_LOGO_SRC;

  const LED_W = 4.8, LED_H = 1.35;                 // 화면 크기(m) — 캔버스 1536×432와 같은 3.556:1 비율
  const LED_CW = 1536, LED_CH = 432;               // 해상도(px) — 복도 반대편 끝에서도 또렷하게 읽히도록 고밀도
  const LED_CELL = 4;                              // LED 도트 하나 = 4×4 px (= 384×108 도트 매트릭스)
  const LED_COLS = LED_CW / LED_CELL, LED_ROWS = LED_CH / LED_CELL;
  const LED_SPEED = 88;                            // 논리 도트 픽셀/초 (≈ 초당 1.1m 흐름)
  const LED_GAP = 64;                              // 항목 사이 간격(구분 막대 포함)
  const LED_WORD_Y = 27, LED_MEAN_Y1 = 60, LED_MEAN_Y2 = 88;   // 단어 줄·뜻 두 줄의 세로 중심(도트)
  const LED_MEAN_MAX = 350;                        // 뜻 한 줄의 최대 폭(도트) — 두 줄로 접어 화면 안에 담는다
  const LED_THEMES = [
    { word: '#ff9a3c', meaning: '#ffd18a' },       // 주황
    { word: '#b6ff4d', meaning: '#dcffa8' },       // 연두
    { word: '#ffe14d', meaning: '#fff1a6' },       // 노랑
  ];
  const LED_FONT_WORD = '800 46px "Pretendard","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  const LED_FONT_MEAN = '700 24px "Pretendard","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif';

  const ledCanvas = makeCanvas(LED_CW, LED_CH);
  const ledCtx = ledCanvas.getContext('2d');
  const ledSmall = makeCanvas(LED_COLS, LED_ROWS);   // 글자 폭 재는 용도(도트 해상도)
  const ledSmallCtx = ledSmall.getContext('2d');

  const ledTex = new THREE.CanvasTexture(ledCanvas);
  ledTex.colorSpace = THREE.SRGBColorSpace;
  ledTex.anisotropy = aniso;
  ledTex.generateMipmaps = false;
  ledTex.minFilter = THREE.LinearFilter;
  ledTex.magFilter = THREE.LinearFilter;

  const matLedBezel = new THREE.MeshStandardMaterial({ color: 0x0f1216, roughness: 0.34, metalness: 0.72, envMapIntensity: 0.6 });
  const matLedScreen = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
  const matLedRim = new THREE.MeshStandardMaterial({ color: 0x3d434c, roughness: 0.3, metalness: 0.85 });
  const ledGroup = new THREE.Group();
  ledGroup.position.set(HALF - 0.72, 2.18, 0);       // 복도 끝 벽면 앞, 눈높이 가운데
  const ledBezel = new THREE.Mesh(new THREE.BoxGeometry(0.16, LED_H + 0.2, LED_W + 0.2), matLedBezel);
  ledBezel.castShadow = false;
  ledGroup.add(ledBezel);
  // 화면 둘레의 얇은 메탈 리프레임
  for (const sy of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, LED_W + 0.06), matLedRim);
    bar.position.set(-0.086, sy * (LED_H / 2 + 0.015), 0);
    ledGroup.add(bar);
  }
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.012, LED_H + 0.06, 0.03), matLedRim);
    bar.position.set(-0.086, 0, sz * (LED_W / 2 + 0.015));
    ledGroup.add(bar);
  }
  const ledScreen = new THREE.Mesh(new THREE.PlaneGeometry(LED_W, LED_H), matLedScreen);
  ledScreen.rotation.y = -Math.PI / 2;               // 복도(-X) 쪽을 바라보게
  ledScreen.position.x = -0.081;
  ledGroup.add(ledScreen);

  /* 베젤 위 '신조어 LED' 간판 — 멀리서도 읽히도록 크고 선명하게 (왼쪽에 학교 교표) */
  const ledSignCanvas = makeCanvas(1024, 150);
  let ledSignTex = null;
  function drawLedSign() {
    const g = ledSignCanvas.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 150);
    grd.addColorStop(0, '#1b222b'); grd.addColorStop(0.55, '#11161d'); grd.addColorStop(1, '#080b0f');
    g.fillStyle = grd; g.fillRect(0, 0, 1024, 150);
    g.strokeStyle = 'rgba(217,181,108,.6)'; g.lineWidth = 4; g.strokeRect(7, 7, 1010, 136);
    if (schoolLogoReady) g.drawImage(schoolLogo, 24, 16, 118, 118);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#d9b56c';
    g.font = '700 28px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText('◆', 196, 80); g.fillText('◆', 934, 80);
    g.font = '800 84px "Pretendard","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.shadowColor = 'rgba(255,198,96,.9)'; g.shadowBlur = 24;
    g.fillStyle = '#fff7e6';
    g.fillText('신조어 LED', 564, 80);
    g.shadowBlur = 0;
    if (ledSignTex) ledSignTex.needsUpdate = true;
  }
  drawLedSign();
  logoRedraw.push(drawLedSign);
  ledSignTex = canvasTex(ledSignCanvas, { aniso });
  const matLedSign = new THREE.MeshStandardMaterial({
    map: ledSignTex, emissive: 0xffffff, emissiveMap: ledSignTex, emissiveIntensity: 0.55,
    roughness: 0.42, metalness: 0.28,
  });
  const ledSign = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.40, 3.0), matLedBezel);
  ledSign.position.set(-0.075, LED_H / 2 + 0.10 + 0.20, 0);
  ledGroup.add(ledSign);
  const ledSignFace = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.425), matLedSign);
  ledSignFace.rotation.y = -Math.PI / 2;
  ledSignFace.position.set(-0.1165, LED_H / 2 + 0.10 + 0.20, 0);
  ledGroup.add(ledSignFace);

  /* 베젤 아래 '신조어는 업데이트됩니다~' 안내 명판 */
  const ledSubCanvas = makeCanvas(1024, 96);
  {
    const g = ledSubCanvas.getContext('2d');
    g.fillStyle = '#fbf7ec';
    g.fillRect(0, 0, 1024, 96);
    g.strokeStyle = '#d9b56c'; g.lineWidth = 5; g.strokeRect(5, 5, 1014, 86);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#1f2937';
    g.font = '700 46px "Pretendard","Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText('신조어는 업데이트됩니다~', 512, 50);
  }
  const ledSubTex = canvasTex(ledSubCanvas, { aniso });
  const ledSubBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 3.3), matLedBezel);
  ledSubBack.position.set(-0.07, -(LED_H / 2 + 0.10 + 0.16), 0);
  ledGroup.add(ledSubBack);
  const matLedSub = new THREE.MeshBasicMaterial({ map: ledSubTex, toneMapped: false });
  const ledSubFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.26),
    matLedSub,
  );
  ledSubFace.rotation.y = -Math.PI / 2;
  ledSubFace.position.set(-0.102, -(LED_H / 2 + 0.10 + 0.16), 0);
  ledGroup.add(ledSubFace);
  scene.add(ledGroup);

  const ledState = {
    updatedAt: SLANG_FALLBACK.updatedAt,
    items: SLANG_FALLBACK.items.slice(),
    source: 'fallback',
    layout: [], totalW: 1, offset: 0, acc: 0, dirty: true,
    hover: false,
  };

  function buildLedLayout() {
    const g = ledSmallCtx;
    const items = [];
    let x = 0;
    // 뜻을 최대 두 줄로 접어 단어와 함께 한 화면에 들어오게 한다
    function wrapMeaning(text) {
      if (!text) return [];
      g.font = LED_FONT_MEAN;
      const words = String(text).split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      for (const w of words) {
        const cand = cur ? cur + ' ' + w : w;
        if (!cur || g.measureText(cand).width <= LED_MEAN_MAX) cur = cand;
        else { lines.push(cur); cur = w; }
      }
      if (cur) lines.push(cur);
      if (lines.length > 2) {                       // 두 줄을 넘으면 뒷부분을 말줄임
        let rest = lines.slice(1).join(' ');
        while (rest.length > 1 && g.measureText(rest + '…').width > LED_MEAN_MAX) rest = rest.slice(0, -1);
        return [lines[0], rest + '…'];
      }
      return lines;
    }
    ledState.items.forEach((it, i) => {
      const word = String(it.word || '').trim();
      const meaning = String(it.meaning || '').trim();
      if (!word) return;
      const theme = LED_THEMES[i % LED_THEMES.length];
      g.font = LED_FONT_WORD;
      const wWord = Math.ceil(g.measureText(word).width);
      const mLines = wrapMeaning(meaning);
      g.font = LED_FONT_MEAN;
      const wMean = mLines.reduce((m, ln) => Math.max(m, Math.ceil(g.measureText(ln).width)), 0);
      const wTotal = Math.max(wWord, wMean);         // 단어·뜻을 한 덩어리로 흘려보낸다
      items.push({ word, meaning, mLines, theme, x, wWord, wMean, wTotal });
      x += wTotal + LED_GAP;
    });
    ledState.layout = items;
    ledState.totalW = Math.max(1, x);
    if (ledState.offset >= ledState.totalW) ledState.offset = 0;
  }

  function drawLedFrame() {
    const W = LED_COLS, H = LED_ROWS;
    /* 도트 격자·스캔라인 마스크 없이, 4배 해상도에 글씨만 부드럽게 그린다 */
    const g = ledCtx;
    g.setTransform(LED_CELL, 0, 0, LED_CELL, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#04070b';
    g.fillRect(0, 0, W, H);
    g.textBaseline = 'middle';
    const items = ledState.layout;
    const L = ledState.totalW;
    const off = ((ledState.offset % L) + L) % L;
    for (const it of items) {
      let sx = ((it.x - off) % L + L) % L;
      for (const xx of [sx, sx - L]) {
        if (xx > W + 8 || xx + it.wTotal + LED_GAP < -8) continue;
        // 단어 — 큰 글씨 + 은은한 발광
        g.textAlign = 'left';
        g.font = LED_FONT_WORD;
        g.fillStyle = it.theme.word;
        g.shadowColor = it.theme.word;
        g.shadowBlur = 3;
        g.fillText(it.word, xx, LED_WORD_Y);
        // 뜻 — 단어 아래 두 줄까지
        if (it.mLines && it.mLines.length) {
          g.font = LED_FONT_MEAN;
          g.fillStyle = it.theme.meaning;
          g.shadowBlur = 2;
          g.fillText(it.mLines[0], xx, LED_MEAN_Y1);
          if (it.mLines[1]) g.fillText(it.mLines[1], xx, LED_MEAN_Y2);
        }
        g.shadowBlur = 0;
        // 항목 구분 — 세로 막대와 작은 점
        const bx = Math.round(xx + it.wTotal + LED_GAP / 2) - 1;
        g.fillStyle = 'rgba(255,179,71,.8)';
        g.fillRect(bx, 22, 3, 70);
        g.fillStyle = 'rgba(255,179,71,.45)';
        g.fillRect(bx, 14, 3, 4);
        g.fillRect(bx, 96, 3, 4);
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    ledTex.needsUpdate = true;
  }

  function normalizeSlang(data) {
    const raw = data && Array.isArray(data.items) ? data.items : null;
    if (!raw) return null;
    const items = raw
      .map((it) => ({ word: String((it && it.word) || '').trim(), meaning: String((it && it.meaning) || '').trim() }))
      .filter((it) => it.word && it.meaning)
      .slice(0, 60);
    if (!items.length) return null;
    return { updatedAt: String(data.updatedAt || '').trim() || SLANG_FALLBACK.updatedAt, items };
  }

  function applySlang(data, source) {
    const next = normalizeSlang(data);
    if (!next) return false;
    ledState.items = next.items;
    ledState.updatedAt = next.updatedAt;
    ledState.source = source;
    ledState.offset = 0;
    ledState.dirty = true;
    buildLedLayout();
    drawLedFrame();
    return true;
  }

  async function fetchSlang() {
    try {
      const res = await fetch('./slang.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!applySlang(data, 'slang.json')) throw new Error('empty slang.json');
    } catch (e) {
      // slang.json 을 못 불러왔을 때만 내장 기본 목록으로 동작(이미 받아 둔 목록이 있으면 유지)
      if (ledState.source !== 'slang.json') applySlang(SLANG_FALLBACK, 'fallback');
    }
  }

  function updateLed(dt) {
    if (!ledState.layout.length) buildLedLayout();
    ledState.offset += LED_SPEED * dt;
    if (ledState.offset >= ledState.totalW) ledState.offset %= ledState.totalW;
    ledState.acc += dt;
    if (ledState.acc >= 1 / 30 || ledState.dirty) {   // 캔버스는 초당 30장 정도로만 다시 그림
      ledState.acc = 0; ledState.dirty = false;
      drawLedFrame();
    }
  }

  buildLedLayout();
  drawLedFrame();
  fetchSlang();
  // 앱을 오래 켜 둔 경우에도 날이 바뀌면 새 slang.json 목록을 받아옵니다.
  const slangTimer = setInterval(fetchSlang, 30 * 60 * 1000);
  try { document.fonts?.ready?.then(() => { buildLedLayout(); ledState.dirty = true; }); } catch (e) { /* ignore */ }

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

  // 벽면 현판 (교표 + 이름)
  const plaqueCanvas = makeCanvas(1024, 256);
  let plaqueTex = null;
  function drawWallPlaque() {
    const g = plaqueCanvas.getContext('2d');
    g.clearRect(0, 0, 1024, 256);
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#295e50'); grd.addColorStop(1, '#1c4439');
    g.fillStyle = grd; roundRect(g, 0, 0, 1024, 256, 26); g.fill();
    g.strokeStyle = '#d9b56c'; g.lineWidth = 8; roundRect(g, 12, 12, 1000, 232, 20); g.stroke();
    if (schoolLogoReady) g.drawImage(schoolLogo, 40, 48, 160, 160);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f6eeda';
    g.font = '800 80px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText('만천초등학교', 606, 106);
    g.font = '700 27px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillStyle = '#d9c79b';
    g.fillText('M A N C H E O N   V I D E O   A C A D E M Y', 606, 186);
    if (plaqueTex) plaqueTex.needsUpdate = true;
  }
  drawWallPlaque();
  logoRedraw.push(drawWallPlaque);
  {
    plaqueTex = canvasTex(plaqueCanvas, { aniso });
    const mat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.4 });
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
    runner.position.set(-0.8, 0.006, 0);
    runner.receiveShadow = true;
    scene.add(runner);
  }

  /* ────────────────────────── 복도 입구(-X 끝) 풍경 ──────────────────────────
     360° 시점으로 뒤돌아 입구 쪽을 바라보며 걸어 돌아올 때 보이는 끝 벽입니다.
     유리 이중문 · 상단 환기창 · 입구 명판 · 발 매트 · 화분 두 그루로
     복도가 '어디론가 이어지는 입구'로 읽히게 마무리합니다. */
  {
    const EX = -HALF + 0.7;          // 복도 끝(-X) 벽 앞면
    const FX = EX + 0.004;           // 벽면에 붙이는 면
    const matDoorWood = new THREE.MeshStandardMaterial({ color: 0x6a4f34, roughness: 0.42, metalness: 0.06, envMapIntensity: 0.45 });
    const matDoorAlu = new THREE.MeshStandardMaterial({ color: 0xc6cad1, roughness: 0.28, metalness: 0.82, envMapIntensity: 0.9 });
    const matDoorDark = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.78 });

    // 끝 벽 위쪽을 옆 벽과 같은 벽지로 마감하고, 걸레받이·의자레일도 이어 준다
    {
      const wm = wallMap.clone();
      wm.needsUpdate = true;
      wm.wrapS = wm.wrapT = THREE.RepeatWrapping;
      wm.repeat.set(1.6, 1);
      const upper = new THREE.Mesh(
        new THREE.PlaneGeometry(6.4, CH - 1.05),
        new THREE.MeshStandardMaterial({ map: wm, roughness: 0.94, envMapIntensity: 0.18 }),
      );
      upper.rotation.y = Math.PI / 2;   // 복도 안쪽(+X)을 향하게
      upper.position.set(FX, 1.05 + (CH - 1.05) / 2, 0);
      scene.add(upper);
      addBox(0.05, 0.14, 6.4, FX + 0.03, 0.07, 0, matBaseboard);
      addBox(0.06, 0.09, 6.4, FX + 0.03, 1.07, 0, matChairRail);
    }

    // 문틀(짙은 나무색) — 벽에서 살짝 앞으로 나오게
    addBox(0.16, 2.62, 0.18, FX + 0.08, 1.31, -1.58, matDoorWood);
    addBox(0.16, 2.62, 0.18, FX + 0.08, 1.31, 1.58, matDoorWood);
    addBox(0.16, 0.18, 3.34, FX + 0.08, 2.53, 0, matDoorWood);
    // 문 안쪽 어두운 홈 — 유리 너머 깊이감
    addBox(0.012, 2.44, 3.02, FX + 0.006, 1.22, 0, matDoorDark);

    for (const zc of [-0.78, 0.78]) {
      const tw = 0.06, gap = 0.70;      // 문짝 반폭 0.70(m)·테 두께
      // 유리
      addBox(0.02, 2.16, 1.32, FX + 0.035, 1.30, zc, matGlass, { cast: false });
      // 문짝 테(알루미늄) — 세로 2 · 가로 3 · 가운데 창대
      addBox(tw, 2.34, 0.08, FX + 0.055, 1.21, zc - gap, matDoorAlu);
      addBox(tw, 2.34, 0.08, FX + 0.055, 1.21, zc + gap, matDoorAlu);
      addBox(tw, 0.08, 1.48, FX + 0.055, 2.34, zc, matDoorAlu);
      addBox(tw, 0.08, 1.48, FX + 0.055, 0.10, zc, matDoorAlu);
      addBox(tw, 0.08, 1.48, FX + 0.055, 0.98, zc, matDoorAlu);
      // 밀치개 손잡이(스테인리스) — 복도 안쪽으로 돌출
      addBox(0.05, 0.055, 1.10, FX + 0.135, 1.06, zc + (zc < 0 ? 0.10 : -0.10), matDoorAlu);
      for (const dz of [-0.42, 0.42]) {
        addBox(0.07, 0.035, 0.035, FX + 0.10, 1.06, zc + (zc < 0 ? 0.10 : -0.10) + dz, matDoorAlu);
      }
    }
    // 문짝 가운데 기둥
    addBox(0.10, 2.42, 0.10, FX + 0.06, 1.21, 0, matDoorAlu);

    // 상단 환기창(트랜섬)
    addBox(0.10, 0.07, 3.2, FX + 0.06, 2.66, 0, matWhiteFrame);
    addBox(0.10, 0.07, 3.2, FX + 0.06, 3.02, 0, matWhiteFrame);
    addBox(0.02, 0.32, 3.06, FX + 0.035, 2.84, 0, matGlass, { cast: false });
    for (const z of [-1.02, 0, 1.02]) addBox(0.08, 0.32, 0.05, FX + 0.05, 2.84, z, matWhiteFrame);

    // 입구 명판
    const signC = makeCanvas(1400, 200);
    {
      const g = signC.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, 200);
      grd.addColorStop(0, '#295e50'); grd.addColorStop(1, '#1c4439');
      g.fillStyle = grd; g.fillRect(0, 0, 1400, 200);
      g.strokeStyle = '#d9b56c'; g.lineWidth = 8; g.strokeRect(9, 9, 1382, 182);
      g.fillStyle = '#f6eeda'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 74px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
      g.fillText('만천초등학교', 700, 80);
      g.fillStyle = '#d9c79b';
      g.font = '700 34px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
      g.fillText('E N T R A N C E  ·  입 구', 700, 146);
    }
    addBox(0.05, 0.44, 3.06, FX + 0.02, 3.24, 0, matDoorWood);
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.96, 0.36),
      new THREE.MeshBasicMaterial({ map: canvasTex(signC, { aniso }), toneMapped: false }),
    );
    signFace.rotation.y = Math.PI / 2;
    signFace.position.set(FX + 0.048, 3.24, 0);
    scene.add(signFace);

    // 발 매트 — 문 앞에 깔아 입구 느낌을 준다
    {
      const mc = makeCanvas(256, 384), g = mc.getContext('2d');
      g.fillStyle = '#31564d'; g.fillRect(0, 0, 256, 384);
      g.strokeStyle = 'rgba(233,220,184,.42)'; g.lineWidth = 10;
      g.strokeRect(14, 14, 228, 356);
      g.strokeStyle = 'rgba(233,220,184,.22)'; g.lineWidth = 4;
      g.strokeRect(30, 30, 196, 324);
      const mat = new THREE.MeshStandardMaterial({ map: canvasTex(mc, { aniso }), roughness: 0.97, envMapIntensity: 0.05 });
      const doorMat = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.7), mat);
      doorMat.rotation.x = -Math.PI / 2;
      doorMat.position.set(EX + 1.05, 0.007, 0);
      doorMat.receiveShadow = true;
      scene.add(doorMat);
    }

    // 문 옆 화분 두 그루
    makePlant(-20.4, -2.45, 1.05, false);
    makePlant(-20.4, 2.45, 1.05, false);

    // 문가의 따뜻한 불빛 — 천장 불을 끄면(야간) 입구만 은은하게 밝게
    entranceGlow = new THREE.PointLight(0xffd9a8, 0, 11, 2);
    entranceGlow.position.set(EX + 1.5, 2.3, 0);
    scene.add(entranceGlow);
  }

  /* ────────────────────────── 🎵 복도 주크박스 (hongpage_music) ──────────────────────────
     입구 쪽 갤러리 벽(-Z) 빈 자리에 세우는 클래식 아치형 주크박스.
     우드 바디 · 네온 아치 테두리 · 스피커 그릴 · 유리창 안 레코드판/음표 · 하단 명판 🎵 JUKEBOX.
     클릭하면 앱(app.js)이 주크박스 모달을 연다. 음악이 재생 중이면 네온이 반짝이고 레코드가 돈다. */
  const jukebox3d = (() => {
    const JB_X = -14.55, JB_Z = -2.74;
    const W = 1.86, D = 0.62, R = W / 2;
    const BODY_BOT = 0.10, BODY_H = 1.22, BODY_TOP = BODY_BOT + BODY_H;   // 1.32
    const ARCH_TOP = 2.42, ARCH_CY = ARCH_TOP - R;                       // 아치 반원 중심(1.49)
    const FRONT_Z = D / 2;
    const g = new THREE.Group();
    g.position.set(JB_X, 0, JB_Z);
    scene.add(g);

    const matWood = new THREE.MeshStandardMaterial({ map: darkWoodMap, color: 0xc08a58, roughness: 0.46, metalness: 0.06, envMapIntensity: 0.5 });
    const matWoodDark = new THREE.MeshStandardMaterial({ map: darkWoodMap, color: 0x7c5434, roughness: 0.55, envMapIntensity: 0.35 });
    const matBrass = new THREE.MeshStandardMaterial({ color: 0xdcb772, roughness: 0.28, metalness: 0.85, envMapIntensity: 1.0 });
    const matChrome = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.22, metalness: 0.9, envMapIntensity: 1.05 });

    // 1) 받침대 · 아래 몸통
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, BODY_BOT, D + 0.10), matWoodDark);
    plinth.position.set(0, BODY_BOT / 2, 0); plinth.castShadow = true; plinth.receiveShadow = true; g.add(plinth);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W, BODY_H, D), matWood);
    lower.position.set(0, BODY_BOT + BODY_H / 2, 0); lower.castShadow = true; lower.receiveShadow = true; g.add(lower);

    // 2) 아치형 윗몸통 — 반원 아치를 밀어낸 ExtrudeGeometry
    {
      const shape = new THREE.Shape();
      shape.moveTo(-R, BODY_TOP);
      shape.lineTo(R, BODY_TOP);
      shape.lineTo(R, ARCH_CY);
      shape.absarc(0, ARCH_CY, R, 0, Math.PI, false);
      shape.lineTo(-R, BODY_TOP);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 36 });
      geo.translate(0, 0, -D / 2);
      const arch = new THREE.Mesh(geo, matWood);
      arch.castShadow = true; arch.receiveShadow = true; g.add(arch);
    }

    // 3) 금장 트림 · 모서리 기둥
    for (const [bw, bh, bd, by, bz] of [
      [W + 0.05, 0.055, D + 0.03, BODY_TOP + 0.01, 0],
      [W + 0.10, 0.035, D + 0.07, BODY_BOT + 0.055, 0],
    ]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), matBrass);
      band.position.set(0, by, bz); band.castShadow = true; g.add(band);
    }
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.055, BODY_H - 0.06, 0.035), matBrass);
      pillar.position.set(sx * (R - 0.02), BODY_BOT + BODY_H / 2, FRONT_Z + 0.008);
      pillar.castShadow = true; g.add(pillar);
    }

    // 4) 유리창(아치 모양 어두운 배경) + 네온 아치 테두리
    const archShape2D = (rad, yBase, yTop) => {
      const s = new THREE.Shape();
      const cy = yTop - rad;
      s.moveTo(-rad, yBase); s.lineTo(rad, yBase); s.lineTo(rad, cy);
      s.absarc(0, cy, rad, 0, Math.PI, false); s.lineTo(-rad, yBase);
      return s;
    };
    const IN_RAD = 0.62, IN_BASE = 1.40, IN_TOP = 2.14, IN_CY = IN_TOP - IN_RAD;
    {
      const bgGeo = new THREE.ShapeGeometry(archShape2D(IN_RAD, IN_BASE, IN_TOP), 36);
      const winBg = new THREE.Mesh(bgGeo, new THREE.MeshBasicMaterial({ color: 0x0a1326, toneMapped: false }));
      winBg.position.set(0, 0, FRONT_Z + 0.004);
      g.add(winBg);
      // 창 안 은은한 별빛 그라데이션
      const wc = makeCanvas(256, 256), wg = wc.getContext('2d');
      const wgr = wg.createLinearGradient(0, 0, 0, 256);
      wgr.addColorStop(0, 'rgba(76,66,150,.55)'); wgr.addColorStop(0.55, 'rgba(28,30,84,.35)'); wgr.addColorStop(1, 'rgba(8,12,28,0)');
      wg.fillStyle = wgr; wg.fillRect(0, 0, 256, 256);
      const wGlow = new THREE.Mesh(new THREE.PlaneGeometry(IN_RAD * 2, IN_TOP - IN_BASE), new THREE.MeshBasicMaterial({ map: canvasTex(wc, { aniso }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      wGlow.position.set(0, (IN_BASE + IN_TOP) / 2, FRONT_Z + 0.005);
      g.add(wGlow);
      // 창 테두리 금장 아치
      const frameShape = archShape2D(IN_RAD + 0.035, IN_BASE - 0.02, IN_TOP + 0.03);
      const hole = archShape2D(IN_RAD, IN_BASE, IN_TOP);
      frameShape.holes.push(new THREE.Path(hole.getPoints(48)));
      const frameMesh = new THREE.Mesh(new THREE.ShapeGeometry(frameShape, 48), matBrass);
      frameMesh.position.set(0, 0, FRONT_Z + 0.02);
      g.add(frameMesh);
    }

    const NEON_PINK = new THREE.Color(0xff5fa2), NEON_GOLD = new THREE.Color(0xffd27a);
    const neonOuterMat = new THREE.MeshBasicMaterial({ color: NEON_PINK.clone(), toneMapped: false });
    const neonInnerMat = new THREE.MeshBasicMaterial({ color: NEON_GOLD.clone(), toneMapped: false });
    const archTube = (rad, yBase, cy, mat, z) => {
      const pts = [new THREE.Vector3(-rad, yBase, 0)];
      const segs = 30;
      for (let i = 0; i <= segs; i++) {
        const a = Math.PI - (i * Math.PI) / segs;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, cy + Math.sin(a) * rad, 0));
      }
      pts.push(new THREE.Vector3(rad, yBase, 0));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.0);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 140, 0.03, 8, false), mat);
      tube.position.z = z;
      g.add(tube);
      return tube;
    };
    archTube(0.83, BODY_TOP + 0.06, ARCH_CY, neonOuterMat, FRONT_Z + 0.045);
    archTube(0.66, IN_BASE - 0.04, IN_CY, neonInnerMat, FRONT_Z + 0.045);
    // 아치 위쪽 별 장식
    for (const [sx, sy, sr] of [[0, ARCH_TOP + 0.07, 0.07], [-0.72, 2.27, 0.035], [0.72, 2.27, 0.035]]) {
      const star = new THREE.Mesh(new THREE.CircleGeometry(sr, 20), neonInnerMat);
      star.position.set(sx, sy, FRONT_Z + 0.05);
      g.add(star);
    }

    // 5) 유리창 안 레코드판 (재생 중에 회전) + 톤암
    const recordCanvas = makeCanvas(512, 512);
    {
      const rc = recordCanvas.getContext('2d');
      rc.fillStyle = '#12141c'; rc.beginPath(); rc.arc(256, 256, 250, 0, TAU); rc.fill();
      for (let r = 244; r > 100; r -= 7) {
        rc.strokeStyle = r % 2 ? 'rgba(255,255,255,.055)' : 'rgba(150,190,255,.11)';
        rc.lineWidth = 1.7; rc.beginPath(); rc.arc(256, 256, r, 0, TAU); rc.stroke();
      }
      // 빛이 스치는 반사 띠
      rc.save(); rc.beginPath(); rc.arc(256, 256, 246, 0, TAU); rc.clip();
      rc.fillStyle = 'rgba(255,255,255,.08)';
      rc.beginPath(); rc.moveTo(256, 256); rc.arc(256, 256, 250, -2.25, -1.72); rc.closePath(); rc.fill();
      rc.beginPath(); rc.moveTo(256, 256); rc.arc(256, 256, 250, 0.89, 1.42); rc.closePath(); rc.fill();
      rc.restore();
      const lg = rc.createRadialGradient(220, 220, 8, 256, 256, 88);
      lg.addColorStop(0, '#ffd98a'); lg.addColorStop(0.55, '#ff7597'); lg.addColorStop(1, '#b3175a');
      rc.fillStyle = lg; rc.beginPath(); rc.arc(256, 256, 86, 0, TAU); rc.fill();
      rc.strokeStyle = 'rgba(255,255,255,.7)'; rc.lineWidth = 4; rc.beginPath(); rc.arc(256, 256, 86, 0, TAU); rc.stroke();
      rc.fillStyle = '#fff7e6'; rc.textAlign = 'center'; rc.textBaseline = 'middle';
      rc.font = '800 76px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
      rc.fillText('♪', 256, 262);
      rc.fillStyle = '#18131d'; rc.beginPath(); rc.arc(256, 256, 10, 0, TAU); rc.fill();
    }
    const record = new THREE.Mesh(
      new THREE.CircleGeometry(0.375, 48),
      new THREE.MeshBasicMaterial({ map: canvasTex(recordCanvas, { aniso }), transparent: true, toneMapped: false }),
    );
    record.position.set(-0.02, 1.74, FRONT_Z + 0.03);
    g.add(record);
    // 톤암 (오른쪽 위에서 레코드 위로)
    {
      const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 20), matChrome);
      pivot.rotation.x = Math.PI / 2; pivot.position.set(0.51, 1.92, FRONT_Z + 0.045); g.add(pivot);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 0.02), matChrome);
      arm.position.set(0.40, 1.77, FRONT_Z + 0.048); arm.rotation.z = -0.5; g.add(arm);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 0.03), matBrass);
      head.position.set(0.31, 1.61, FRONT_Z + 0.052); head.rotation.z = -0.5; g.add(head);
    }
    // 유리 반사 (살짝 비스듬한 흰 띠)
    {
      const gl = makeCanvas(256, 256), gg = gl.getContext('2d');
      const gr = gg.createLinearGradient(0, 0, 256, 256);
      gr.addColorStop(0, 'rgba(255,255,255,.20)'); gr.addColorStop(0.35, 'rgba(255,255,255,.05)'); gr.addColorStop(0.6, 'rgba(255,255,255,0)');
      gg.fillStyle = gr; gg.fillRect(0, 0, 256, 256);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(IN_RAD * 2, IN_TOP - IN_BASE), new THREE.MeshBasicMaterial({ map: canvasTex(gl), transparent: true, depthWrite: false, toneMapped: false }));
      glass.position.set(0, (IN_BASE + IN_TOP) / 2, FRONT_Z + 0.06);
      g.add(glass);
    }

    // 6) 떠다니는 음표 스프라이트 (재생 중에 살아난다)
    const noteTextures = [
      { ch: '♪', color: '#ff7ab8' }, { ch: '♫', color: '#ffd27a' }, { ch: '♬', color: '#7ce7ff' },
    ].map(({ ch, color }) => {
      const c = makeCanvas(128, 128), x = c.getContext('2d');
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = color; x.shadowBlur = 16;
      x.fillStyle = color; x.font = '800 88px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
      x.fillText(ch, 64, 68);
      return canvasTex(c, { aniso });
    });
    const notes = [];
    {
      const defs = [
        [-0.44, 1.84, 0.0, 0], [0.46, 1.56, 1.3, 1], [-0.36, 1.55, 2.2, 2],
        [0.38, 1.96, 3.1, 0], [0.0, 2.05, 4.0, 2], [-0.02, 1.45, 5.0, 1],
      ];
      for (const [nx, ny, ph, ti] of defs) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTextures[ti], transparent: true, depthWrite: false, opacity: 0.2, toneMapped: false }));
        sp.position.set(nx, ny, FRONT_Z + 0.09);
        sp.scale.set(0.2, 0.2, 1);
        sp.userData = { bx: nx, by: ny, ph, speed: 1.4 + (ph % 1.1) };
        g.add(sp); notes.push(sp);
      }
    }

    // 7) 스피커 그릴 (캔버스 텍스처) — 재생 중에 은은하게 밝아진다
    const grilleCanvas = makeCanvas(1024, 420);
    {
      const x = grilleCanvas.getContext('2d');
      const bg = x.createLinearGradient(0, 0, 0, 420);
      bg.addColorStop(0, '#221812'); bg.addColorStop(0.5, '#2f2117'); bg.addColorStop(1, '#140e0a');
      x.fillStyle = bg; roundRect(x, 4, 4, 1016, 412, 28); x.fill();
      x.strokeStyle = '#dcb772'; x.lineWidth = 8; roundRect(x, 10, 10, 1004, 400, 24); x.stroke();
      x.strokeStyle = 'rgba(220,183,114,.45)'; x.lineWidth = 3; roundRect(x, 26, 26, 972, 368, 18); x.stroke();
      for (const cx of [252, 772]) {
        x.fillStyle = '#0e0b09'; x.beginPath(); x.arc(cx, 210, 128, 0, TAU); x.fill();
        x.strokeStyle = '#e7c57a'; x.lineWidth = 10; x.beginPath(); x.arc(cx, 210, 128, 0, TAU); x.stroke();
        x.strokeStyle = '#8b6935'; x.lineWidth = 4; x.beginPath(); x.arc(cx, 210, 110, 0, TAU); x.stroke();
        // 메시 — 동심원 + 방사선
        x.strokeStyle = 'rgba(220,195,150,.28)'; x.lineWidth = 2;
        for (let r = 18; r < 104; r += 14) { x.beginPath(); x.arc(cx, 210, r, 0, TAU); x.stroke(); }
        for (let k = 0; k < 16; k++) {
          const a = (k * Math.PI) / 8;
          x.beginPath(); x.moveTo(cx + Math.cos(a) * 16, 210 + Math.sin(a) * 16); x.lineTo(cx + Math.cos(a) * 104, 210 + Math.sin(a) * 104); x.stroke();
        }
        x.fillStyle = '#dcb772'; x.beginPath(); x.arc(cx, 210, 22, 0, TAU); x.fill();
        x.fillStyle = '#1b130d'; x.beginPath(); x.arc(cx, 210, 9, 0, TAU); x.fill();
      }
      // 가운데 세로 크롬 슬랫 + 양끝 음표
      for (let i = -2; i <= 2; i++) {
        const bar = x.createLinearGradient(512 + i * 32 - 6, 0, 512 + i * 32 + 6, 0);
        bar.addColorStop(0, '#6d747e'); bar.addColorStop(0.5, '#eef2f7'); bar.addColorStop(1, '#5c636d');
        x.fillStyle = bar; roundRect(x, 512 + i * 32 - 6, 58, 12, 304, 6); x.fill();
      }
      x.fillStyle = '#dcb772'; x.font = '800 64px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♪', 62, 210); x.fillText('♫', 962, 210);
    }
    const grilleMat = new THREE.MeshBasicMaterial({ map: canvasTex(grilleCanvas, { aniso }), toneMapped: false });
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.64), grilleMat);
    grille.position.set(0, 0.78, FRONT_Z + 0.012);
    g.add(grille);

    // 8) 하단 명판 🎵 JUKEBOX
    const plateCanvas = makeCanvas(1024, 160);
    {
      const x = plateCanvas.getContext('2d');
      const bg = x.createLinearGradient(0, 0, 0, 160);
      bg.addColorStop(0, '#182746'); bg.addColorStop(1, '#0a1223');
      x.fillStyle = bg; roundRect(x, 4, 4, 1016, 152, 22); x.fill();
      x.strokeStyle = '#e2bd74'; x.lineWidth = 7; roundRect(x, 10, 10, 1004, 140, 16); x.stroke();
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = 'rgba(255,150,210,.95)'; x.shadowBlur = 18;
      x.fillStyle = '#ffe3a1';
      x.font = '800 86px "Malgun Gothic","Noto Color Emoji","Apple SD Gothic Neo",sans-serif';
      x.fillText('🎵 JUKEBOX', 512, 84);
      x.shadowBlur = 0;
    }
    const plateMat = new THREE.MeshBasicMaterial({ map: canvasTex(plateCanvas, { aniso }), toneMapped: false });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.235), plateMat);
    plate.position.set(0, 0.245, FRONT_Z + 0.014);
    g.add(plate);

    // 9) 네온 번짐(할로) + 주크박스 전용 불빛
    const haloMat = new THREE.MeshBasicMaterial({ map: haloMap, transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xff86c8, toneMapped: false });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), haloMat);
    halo.position.set(0, 1.82, FRONT_Z + 0.02);
    g.add(halo);
    const light = new THREE.PointLight(0xff8ad0, 0, 7.5, 2);
    light.position.set(JB_X, 1.9, JB_Z + 1.15);
    scene.add(light);

    // 10) 클릭 영역 (보이지 않는 박스)
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.28, ARCH_TOP + 0.24, D + 0.36),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    hit.position.set(0, (ARCH_TOP + 0.24) / 2, 0.05);
    g.add(hit);

    return { group: g, hit, record, notes, neonOuterMat, neonInnerMat, neonPink: NEON_PINK, neonGold: NEON_GOLD, haloMat, grilleMat, plateMat, light, x: JB_X, y: ARCH_TOP, z: JB_Z, frontZ: JB_Z + FRONT_Z };
  })();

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

  /* 액자에 걸 첫 화면 사진 — 한 번 받은 사진은 다시 받지 않고, 같은 사진은 모든 액자가 함께 쓴다 */
  const imageCache = new Map();
  function loadImage(url) {
    if (!url) return Promise.resolve(null);
    if (imageCache.has(url)) return imageCache.get(url);
    const p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';      // WebGL 텍스처로 올리려면 CORS 이미지여야 한다
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    imageCache.set(url, p);
    return p;
  }

  /* 영상의 첫 화면 사진을 액자에 걸어 둔다(영상 재생 아님 · 정지 사진 한 장).
     대표 주소가 막히면 예비 주소로, 그마저 안 되면 캔버스 기본 인화지로 남긴다. */
  function applyPosterPhoto(entry, film) {
    const urls = [];
    if (film.poster) urls.push(film.poster);
    if (film.posterFallback && film.posterFallback !== film.poster) urls.push(film.posterFallback);
    entry.posterSrc = film.poster || film.posterFallback || '';
    entry.photoLoading = true;
    entry.photoFailed = false;
    /* 사진을 12초 동안 받지 못하면 '불러오는 중' 대신 제목·▶ 인화지로 바꿔 둔다
       (영원히 로딩 중인 것처럼 보이지 않게). 사진이 늦게라도 오면 그때 사진으로 바뀐다. */
    clearTimeout(entry.photoTimer);
    entry.photoTimer = setTimeout(() => {
      if (entry.texLoaded || posterById.get(film.id) !== entry) return;
      entry.photoFailed = true;
      drawPosterPrint(entry, film);
      if (entry.printTex) entry.printTex.needsUpdate = true;
    }, 12000);
    const tryAt = (i) => {
      if (i >= urls.length) return;
      loadImage(urls[i]).then((img) => {
        if (posterById.get(film.id) !== entry) return;          // 그 사이 액자가 바뀌었으면 무시
        if (!img) { tryAt(i + 1); return; }
        entry.photoImg = img;
        entry.texLoaded = true;
        entry.photoFailed = false;
        clearTimeout(entry.photoTimer);
        drawPosterPrint(entry, film);
        if (entry.printTex) entry.printTex.needsUpdate = true;   // 사진은 이때 딱 한 번만 GPU로 올린다
      });
    };
    tryAt(0);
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

  const circularTex = (() => {
    const c = makeCanvas(384, 96);
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(255, 250, 250, 0.96)';
    roundRect(g, 6, 6, 372, 84, 22); g.fill();
    g.strokeStyle = '#dc2626'; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#dc2626'; g.font = '800 44px "Noto Sans KR", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('회람영상', 192, 50);
    return canvasTex(c, { aniso });
  })();

  /* ────────────────────── 액자 속 '첫 화면 사진' 인화지 ──────────────────────
     영상의 첫 화면을 **사진 한 장으로 인화해** 액자에 걸어 둔다(움직이는 영상 아님).
     사진 + 흰 여백 + 아래 캡션(분류·제목·재생시간)을 캔버스 한 장에 모두 담아
     평면 하나로만 그리므로, 액자 안에서 앞뒤로 겹치는 면 자체가 없어
     z-fighting(겹친 면이 번갈아 그려지며 깜빡이는 현상)이 생기지 않는다. */
  const PRINT_CW = 1180, PRINT_CH = 860;      // 인화지 캔버스(가로:세로 ≈ 1.372)
  const PRINT_PAD = 14;                        // 사진 둘레의 흰 여백(px)
  const PRINT_PHOTO_H = 690;                   // 사진이 차지하는 높이(px)
  const PRINT_FONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';

  function tagAccentColor(tag) {
    return tag === '학교회계' ? '#b5651d' : tag === '안전보건' ? '#2f7d5b'
      : tag === '유튜브' ? '#b23b3b' : tag === 'Google Drive' ? '#48689e' : '#4b6a9b';
  }

  function drawPosterPrint(entry, film) {
    const c = entry.printCanvas;
    if (!c) return;
    const g = c.getContext('2d');
    const W = c.width, H = c.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);

    const px = PRINT_PAD, py = PRINT_PAD;
    const pw = W - PRINT_PAD * 2, ph = PRINT_PHOTO_H - PRINT_PAD;
    const photo = entry.photoImg;
    if (photo && (photo.naturalWidth || photo.width)) {
      const iw = photo.naturalWidth || photo.width;
      const ih = photo.naturalHeight || photo.height;
      const ar = iw / ih, target = pw / ph;
      let dw, dh;
      if (ar > target) { dh = ph; dw = ph * ar; } else { dw = pw; dh = pw / ar; }
      g.save();
      g.beginPath(); g.rect(px, py, pw, ph); g.clip();
      g.fillStyle = '#eef1ee'; g.fillRect(px, py, pw, ph);
      g.drawImage(photo, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
      g.restore();
    } else {
      /* 첫 화면 사진을 아직 받지 못했거나 못 받았을 때 — 흰 종이로 두지 않고
         분류 색 바탕 + ▶ + 제목으로 채워 둔다(액자가 하얗게 깜빡이는 일이 없다). */
      const grd = g.createLinearGradient(0, py, W, py + ph);
      grd.addColorStop(0, '#1f4d40'); grd.addColorStop(1, '#3b7c65');
      g.fillStyle = grd; g.fillRect(px, py, pw, ph);
      const cx = W / 2, cy = py + ph / 2;
      g.fillStyle = 'rgba(255,255,255,.94)';
      g.beginPath(); g.arc(cx, cy - 34, 66, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1f5b48';
      g.beginPath(); g.moveTo(cx - 21, cy - 71); g.lineTo(cx + 38, cy - 34); g.lineTo(cx - 21, cy + 3); g.closePath(); g.fill();
      if (!entry.photoFailed) {
        g.fillStyle = 'rgba(255,250,240,.9)';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `800 44px ${PRINT_FONT}`;
        g.fillText('첫 화면 사진을 불러오는 중', cx, cy + 92);
      }
    }

    /* 캡션 — 분류 배지(색 띠) + 제목 + 재생 시간 */
    const capTop = PRINT_PHOTO_H;
    const capH = H - capTop;
    const accent = tagAccentColor(film.tag);
    g.fillStyle = accent;
    g.fillRect(PRINT_PAD, capTop + 10, 13, capH - 34);

    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = accent;
    g.font = `800 30px ${PRINT_FONT}`;
    const tag = String(film.tag || '교육영상');
    g.fillText(tag, PRINT_PAD + 36, capTop + capH * 0.3);

    let len = film.length ? '재생 ' + film.length : '';
    if (len) {
      g.fillStyle = '#7a6a52';
      g.font = `700 28px ${PRINT_FONT}`;
      g.textAlign = 'right';
      g.fillText(len, W - PRINT_PAD - 16, capTop + capH * 0.3);
      g.textAlign = 'left';
    }

    const full = String(film.title || '교육영상').replace(/\s+/g, ' ').trim();
    let title = full;
    const maxW = W - PRINT_PAD * 2 - 36 - (len ? 150 : 0);
    let size = 46;
    const fitFont = () => { g.font = `800 ${size}px ${PRINT_FONT}`; };
    fitFont();
    while (size > 30 && g.measureText(title).width > maxW) { size -= 2; fitFont(); }
    if (g.measureText(title).width > maxW) {
      while (title.length > 2 && g.measureText(title + '…').width > maxW) title = title.slice(0, -1);
      title += '…';
    }
    g.fillStyle = '#22352f';
    g.fillText(title, PRINT_PAD + 36, capTop + capH * 0.68);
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
    frame.castShadow = true; frame.receiveShadow = false; grp.add(frame);
    const fillet = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.36, 0.094), matGold);
    grp.add(fillet);
    const matBoard = new THREE.Mesh(new THREE.BoxGeometry(1.80, 1.28, 0.02), matMat);
    matBoard.position.z = 0.046; grp.add(matBoard);

    /* 액자 속 '첫 화면 사진' — 인화지 한 장(평면 1개)뿐이다.
       사진 면과 제목 판을 따로 두면 그 두 면 사이에서 깜빡임이 생기므로 한 장으로 합쳤다.
       조명 반사·스포트라이트 눈부심에 사진이 날아가지 않도록 조명 영향 없는 MeshBasicMaterial. */
    const printCanvas = makeCanvas(PRINT_CW, PRINT_CH);
    const printTex = new THREE.CanvasTexture(printCanvas);
    printTex.colorSpace = THREE.SRGBColorSpace;
    printTex.anisotropy = Math.min(8, aniso);   // 비스듬히 봐도 사진이 뭉개지지 않게(모바일 부하는 8까지)
    printTex.generateMipmaps = true;
    printTex.minFilter = THREE.LinearMipmapLinearFilter;
    printTex.magFilter = THREE.LinearFilter;
    const imgMat = new THREE.MeshBasicMaterial({ map: printTex, color: 0xffffff, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const img = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 1.151), imgMat);
    img.position.set(0, 0.015, 0.068);
    grp.add(img);
    const plate = img;          // (옛 제목 판 자리 — 이제 인화지 한 장에 함께 그린다)
    const plateMat = imgMat;

    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.175), new THREE.MeshBasicMaterial({ map: ribbonTex, transparent: true, toneMapped: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    ribbon.position.set(0.61, 0.61, 0.082);
    ribbon.rotation.z = -0.14;
    ribbon.visible = false;
    grp.add(ribbon);

    // 회람이 연결된 영상이면 액자 위쪽에 빨간 글씨로 '회람영상' 표시
    const circBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.24),
      new THREE.MeshBasicMaterial({ map: circularTex, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    circBadge.position.set(0, 0.93, 0.04);
    circBadge.visible = !!film.hasCircular;
    grp.add(circBadge);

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
    const plaqueMat = new THREE.MeshBasicMaterial({ map: plaqueTex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const plaqueBack = new THREE.Mesh(
      new THREE.BoxGeometry(2.24, 0.48, 0.035),
      new THREE.MeshStandardMaterial({ color: 0x14243f, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.35 }),
    );
    plaqueBack.position.set(0, -0.99, 0.0);
    plaqueBack.castShadow = false; plaqueBack.receiveShadow = false;
    grp.add(plaqueBack);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 0.43), plaqueMat);
    plaque.position.set(0, -0.99, 0.025);
    grp.add(plaque);
    const plaqueHit = new THREE.Mesh(new THREE.PlaneGeometry(2.28, 0.52), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    plaqueHit.position.set(0, -0.99, 0.04);
    plaqueHit.userData.film = film.id;
    grp.add(plaqueHit);

    posterRoot.add(grp);
    const entry = {
      id: film.id, title: film.title, grp, img, imgMat, plate, plateMat, ribbon, circBadge, halo, hit, frame, fillet,
      plaque, plaqueMat, plaqueCanvas, plaqueTex, plaqueBack, plaqueHit, hits: [hit, plaqueHit], glow: 1,
      ribbonMat: ribbon.material, circMat: circBadge.material, dim: 1, nightBase: 0,
      printCanvas, printTex, photoImg: null, posterSrc: '',
      x: 0, y: POSTER_Y, row: 0, baseScale: 1, stationX: 0, texLoaded: false, data: film,
    };
    posterById.set(film.id, entry);

    // 인화지(처음엔 '첫 화면 사진을 불러오는 중' 상태) + 아래 큰 명판 + 첫 화면 사진
    drawPosterPrint(entry, film);
    printTex.needsUpdate = true;
    drawPlaque(entry, film);
    applyPosterPhoto(entry, film);
    ribbon.visible = !!film.watched;
    return entry;
  }

  // 포스터 스포트라이트 풀 (최대 3개)
  const spotPool = [];
  let lastSpotX = 1e9;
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

    /* 1) 8편까지는 기존처럼 1줄 · 액자 크기 그대로 (적을 때는 크고 선명하게) */
    if (n <= POSTER_SINGLE_MAX) {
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
        p.y = POSTER_Y;
        p.row = 0;
        p.baseScale = 1;
        p.stationX = clamp(px - 1.25, -13.6, 12.6);
        p.grp.scale.setScalar(1);
        p.grp.position.set(px, POSTER_Y, WALL_FRONT + 0.075);
      });
      syncSpotlights(true);
      markNearSuppressed();
      return;
    }

    /* 2) 9편 이상: 액자를 줄여 2·3·4단으로 — 한 줄에 다 안 들어가면 단을 더 늘린다 */
    let rows = 2;
    let m = posterRowMetrics(rows);
    /* 한 줄에 펼칠 수 있는 최대 열(개수) — 12열까지만 넓히고 그 이상은 단을 늘린다 */
    const maxColsFor = (met) => Math.min(12, Math.max(1, Math.floor(POSTER_SPAN_MULTI / (2.0 * met.scale + 0.3)) + 1));
    while (rows < POSTER_MAX_ROWS && n > rows * maxColsFor(m)) { rows++; m = posterRowMetrics(rows); }

    const cols = Math.ceil(n / rows);
    const fit = cols > 1 ? POSTER_SPAN_MULTI / (cols - 1) : 0;
    const byWidth = cols > 1 ? Math.max(0.2, (fit - 0.3) / 2.0) : 1;
    const scale = Math.min(m.scale, byWidth);
    const step = POSTER_UNIT_H * scale + m.gap;
    const spacing = cols > 1 ? clamp(POSTER_SPAN_MULTI / (cols - 1), 2.0 * scale + 0.3, 7.2) : 0;
    const base = Math.floor(n / rows), extra = n % rows;
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const count = base + (r < extra ? 1 : 0);
      const y = POSTER_ROW_TOP - POSTER_UNIT_TOP * scale - r * step;
      for (let j = 0; j < count; j++) {
        const id = posterOrder[idx++];
        const p = posterById.get(id);
        if (!p) continue;
        const x = count === 1 ? 0 : (j - (count - 1) / 2) * spacing;
        p.x = x;
        p.y = y;
        p.row = r;
        p.baseScale = scale;
        p.stationX = clamp(x - 1.25, -13.6, 12.6);
        p.grp.scale.setScalar(scale);
        p.grp.position.set(x, y, WALL_FRONT + 0.075);
      }
    }
    syncSpotlights(true);
    markNearSuppressed();
  }

  /* 다단 배치에서 한 세트가 들어가는 크기·간격 */
  const POSTER_MAX_ROWS = 4;
  function posterRowMetrics(rows) {
    const gap = 0.12;
    const avail = POSTER_ROW_TOP - POSTER_ROW_BOTTOM;
    const fitScale = (avail - gap * (rows - 1)) / (rows * POSTER_UNIT_H);
    const scale = Math.max(0.26, Math.min(1, fitScale));
    return { rows, scale, step: POSTER_UNIT_H * scale + gap, gap };
  }

  /* 전시 구성이 바뀌어 갑자기 가까워진 포스터는 바로 자동으로 열지 않도록 잠시 막아 둠 */
  function markNearSuppressed() {
    for (const id of posterOrder) {
      const p = posterById.get(id);
      if (p && Math.abs(state.x - p.stationX) <= NEAR_DIST) state.suppress.add(id);
    }
  }

  /* 스포트라이트 — 액자를 지금 보고 있는 곳의 3편에 비춘대(행·크기가 바뀌어도 그 액자에 맞춰 조준) */
  function syncSpotlights(force) {
    const nearest = posterOrder
      .map((id) => ({ p: posterById.get(id), d: Math.abs((posterById.get(id) || { x: 0 }).x - state.x) }))
      .filter((o) => o.p)
      .sort((a, b) => a.d - b.d)
      .slice(0, spotPool.length);
    spotPool.forEach((s, i) => {
      const p = nearest[i] ? nearest[i].p : null;
      const on = !!p;
      s.sp.visible = on; s.fixture.visible = on;
      if (on) {
        s.sp.position.set(p.x, 3.32, -1.72);
        s.sp.target.position.set(p.x, p.grp.position.y, WALL_FRONT + 0.06);
        s.sp.intensity = 14;
        s.fixture.position.set(p.x, 3.4, -1.95);
      }
    });
  }

  function syncPosters(films) {
    const ids = new Set(films.map(f => f.id));
    for (const id of [...posterById.keys()]) {
      if (!ids.has(id)) {
        const p = posterById.get(id);
        if (p) {
          clearTimeout(p.photoTimer);
          posterRoot.remove(p.grp);
          p.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); });
          try { p.printTex?.dispose(); p.plaqueTex?.dispose(); } catch (e) { /* 무시 */ }
        }
        posterById.delete(id);
      }
    }
    for (const f of films) {
      let p = posterById.get(f.id);
      if (!p) p = makePosterMesh(f);
      else {
        const prev = p.data;
        if (!prev || prev.title !== f.title || prev.tag !== f.tag || prev.length !== f.length) {
          drawPosterPrint(p, f);          // 인화지의 캡션(분류·제목·시간) 다시 그리기
          p.printTex.needsUpdate = true;
          p.plaqueTex.needsUpdate = true;
          drawPlaque(p, f);
        }
        /* 첫 화면 사진 주소가 바뀌었으면(유튜브 → 드라이브 썸네일 등) 새 사진으로 갈아 건다 */
        if ((f.poster || '') !== (p.posterSrc || '')) applyPosterPhoto(p, f);
      }
      p.title = f.title;
      p.ribbon.visible = !!f.watched;
      p.circBadge.visible = !!f.hasCircular;
      p.data = f;
    }
    posterOrder = films.map(f => f.id);
    layoutPosters();
    nightDirty = true;
  }
  function setWatched(id, watched) {
    const p = posterById.get(id);
    if (p) p.ribbon.visible = !!watched;
  }

  /* ────────────────────── 반대편 벽 사진 갤러리 (액자) ──────────────────────
     교육영상 벽(-Z)과 마주 보는 +Z 벽에 사진 액자를 나란히 건다.
     액자 앞면은 복도 안쪽(-Z)을 향하므로, 시점이 반대편으로 돌아가면 사진이 정면으로 보인다. */
  const ART_WALL_Z = WZ + 0.02;      // 액자를 붙이는 벽 안쪽 면(z ≈ 3.22)
  const ART_Y = 2.08;                // 1줄일 때 액자 중심 높이
  /* 다단 배치 — 12점까지는 기존 1줄, 13점부터는 2단, 25점부터는 3단으로 위·아래로 이어 걸고
     한 줄에 들어가지 않으면 가로 열을 늘린 뒤 필요하면 단을 더 늘린다. */
  const ART_SINGLE_MAX = 12;
  const ART_ROW_TOP = 3.44;          // 천장(3.5) 아래 여유
  const ART_ROW_BOTTOM = 1.20;       // 의자레일(1.115) 위 여유
  const ART_FRAME_TOP = 0.76;        // 액자 중심에서 화상 조명 꼭대기까지
  const ART_FRAME_BOTTOM = -0.90;    // 액자 중심에서 제목 명판 아래까지
  const ART_UNIT_H = ART_FRAME_TOP - ART_FRAME_BOTTOM;
  const ART_SPAN_MULTI = 27;         // 다단일 때 가로로 펼치는 전체 폭
  const artBandRoot = new THREE.Group();   // 액자 뒤 갤러리 밴드
  scene.add(artBandRoot);
  const ART_DEFAULT = [
    { id: 'art-spring', title: '봄 · 벚꽃 교정', season: 'spring', note: '만천초 사계절 갤러리' },
    { id: 'art-summer', title: '여름 · 푸른 운동장', season: 'summer', note: '만천초 사계절 갤러리' },
    { id: 'art-autumn', title: '가을 · 단풍 숲길', season: 'autumn', note: '만천초 사계절 갤러리' },
    { id: 'art-winter', title: '겨울 · 눈 내린 교정', season: 'winter', note: '만천초 사계절 갤러리' },
  ];
  const artById = new Map();
  const artDataUrls = new Map();
  let artOrder = [];
  const artRoot = new THREE.Group();
  scene.add(artRoot);

  /* 계절 그림 — Canvas 2D로 그리는 따뜻한 수채화 풍경 */
  function paintSeason(c, season) {
    const W = c.width, H = c.height;
    const g = c.getContext('2d');
    const R = rng(season.length * 977 + 31);
    const sky = {
      spring: ['#cfe6f7', '#eaf3ea'], summer: ['#bfe2f2', '#e8f3d9'],
      autumn: ['#f7dfc0', '#fbeccd'], winter: ['#dfe9f4', '#f4f7fb'],
    }[season];
    const grass = { spring: '#9ccf8a', summer: '#7fbe6d', autumn: '#d8a862', winter: '#e6edf3' }[season];
    const leaf = {
      spring: ['#f6c6d8', '#f9dbe6', '#efb3c8'], summer: ['#5f9e55', '#79b96b', '#4c8a49'],
      autumn: ['#e08a3c', '#c85c34', '#eab551'], winter: ['#b9c6d2', '#cfdae3', '#a8b8c6'],
    }[season];

    const skyG = g.createLinearGradient(0, 0, 0, H * 0.75);
    skyG.addColorStop(0, sky[0]); skyG.addColorStop(1, sky[1]);
    g.fillStyle = skyG; g.fillRect(0, 0, W, H);

    // 해 · 빛무리
    const sunX = W * 0.74, sunY = H * 0.24;
    const sunG = g.createRadialGradient(sunX, sunY, 0, sunX, sunY, W * 0.42);
    sunG.addColorStop(0, season === 'winter' ? 'rgba(255,252,240,.92)' : 'rgba(255,245,205,.9)');
    sunG.addColorStop(0.35, 'rgba(255,240,200,.32)');
    sunG.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = sunG; g.fillRect(0, 0, W, H);

    // 먼 산
    for (const [yy, alpha, col] of [[0.60, 0.35, '#9fb9c8'], [0.66, 0.5, '#8fae9c']]) {
      g.fillStyle = col; g.globalAlpha = alpha;
      g.beginPath(); g.moveTo(0, H * yy);
      for (let x = 0; x <= W; x += W / 40) {
        g.lineTo(x, H * yy - Math.sin(x / W * Math.PI * (1.6 + R())) * H * 0.06 - H * 0.02 * R());
      }
      g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fill();
    }
    g.globalAlpha = 1;

    // 잔디 · 운동장
    const groundY = H * 0.70;
    const grd = g.createLinearGradient(0, groundY, 0, H);
    grd.addColorStop(0, grass); grd.addColorStop(1, season === 'winter' ? '#dbe4ec' : '#7f9a5f');
    g.fillStyle = grd; g.fillRect(0, groundY, W, H - groundY);
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.beginPath(); g.ellipse(W * 0.5, H * 0.86, W * 0.45, H * 0.10, 0, 0, Math.PI * 2); g.fill();

    // 학교 건물
    const bx = W * 0.18, bw = W * 0.46, by = H * 0.44, bh = H * 0.27;
    g.fillStyle = '#efe3cf'; g.fillRect(bx, by, bw, bh);
    g.fillStyle = 'rgba(140,110,80,.28)'; g.fillRect(bx, by, bw, bh * 0.06);
    g.fillStyle = '#b4603f';
    g.beginPath(); g.moveTo(bx - W * 0.015, by); g.lineTo(bx + bw * 0.5, by - bh * 0.28); g.lineTo(bx + bw + W * 0.015, by); g.closePath(); g.fill();
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = season === 'winter' ? 'rgba(150,175,200,.85)' : 'rgba(120,150,170,.75)';
      g.fillRect(bx + bw * (0.07 + i * 0.185), by + bh * (0.22 + j * 0.36), bw * 0.11, bh * 0.24);
    }
    g.fillStyle = 'rgba(90,70,55,.5)';
    g.fillRect(bx + bw * 0.45, by + bh * 0.62, bw * 0.10, bh * 0.38);

    // 나무 (뭉게뭉게한 잎)
    function tree(cx, cy, scale) {
      g.fillStyle = '#6b533b';
      g.beginPath(); g.moveTo(cx - 3 * scale, cy); g.lineTo(cx + 3 * scale, cy);
      g.lineTo(cx + 2 * scale, cy + 34 * scale); g.lineTo(cx - 2 * scale, cy + 34 * scale); g.closePath();
      g.fill();
      for (let k = 0; k < 16; k++) {
        const a = R() * Math.PI * 2, rr = R() * 26 * scale;
        const px = cx + Math.cos(a) * rr * 1.25, py = cy - 10 * scale + Math.sin(a) * rr * 0.85;
        const rad = (10 + R() * 12) * scale;
        const gr = g.createRadialGradient(px, py, 0, px, py, rad);
        const col = leaf[Math.floor(R() * leaf.length)];
        gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(px, py, rad, 0, Math.PI * 2); g.fill();
      }
      if (season === 'spring' || season === 'winter') {
        g.fillStyle = 'rgba(255,255,255,.55)';
        for (let k = 0; k < 12; k++) {
          g.beginPath(); g.arc(cx + (R() - .5) * 70 * scale, cy - 12 * scale + (R() - .5) * 44 * scale, 1 + R() * 2.4, 0, Math.PI * 2); g.fill();
        }
      }
    }
    tree(W * 0.10, H * 0.70, 1.35);
    tree(W * 0.86, H * 0.72, 1.6);
    tree(W * 0.68, H * 0.735, 0.9);

    // 날리는 꽃푹 · 낙엽 · 눈송이
    for (let k = 0; k < 70; k++) {
      const x = R() * W, y = R() * H * 0.9;
      g.fillStyle = season === 'autumn' ? leaf[Math.floor(R() * 3)] : 'rgba(255,255,255,.7)';
      g.globalAlpha = 0.35 + R() * 0.5;
      g.beginPath(); g.arc(x, y, 1 + R() * 2.6, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;

    // 비녜트
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,45,30,.22)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  function artNamePlate(c, title) {
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(251,247,238,.96)'; roundRect(g, 0, 0, c.width, c.height, 10); g.fill();
    g.strokeStyle = 'rgba(180,150,110,.55)'; g.lineWidth = 2; roundRect(g, 2, 2, c.width - 4, c.height - 4, 8); g.stroke();
    g.fillStyle = '#5b4227'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 40;
    g.font = `800 ${size}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`;
    while (g.measureText(title).width > c.width - 26 && size > 18) { size -= 2; g.font = `800 ${size}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`; }
    g.fillText(title, c.width / 2, c.height / 2);
  }

  function makeArtFrame(def) {
    const grp = new THREE.Group();
    grp.userData.artId = def.id;
    grp.rotation.y = Math.PI;          // 액자 앞면이 복도 안쪽(-Z)을 향하도록 벽에 붙인다

    const matWood = new THREE.MeshStandardMaterial({ color: 0x6c4a2e, roughness: 0.44, metalness: 0.1, envMapIntensity: 0.5 });
    const matGold = new THREE.MeshStandardMaterial({ color: 0xd8b46c, roughness: 0.3, metalness: 0.7, envMapIntensity: 0.9 });
    const matMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ea, roughness: 0.92, envMapIntensity: 0.12 });

    // 나무 액자 + 금색 안쪽 테 + 마트지
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.26, 0.075), matWood);
    frame.position.z = 0.038;
    frame.castShadow = true; frame.receiveShadow = true;
    grp.add(frame);
    const fillet = new THREE.Mesh(new THREE.BoxGeometry(1.50, 1.14, 0.079), matGold);
    fillet.position.z = 0.04; grp.add(fillet);
    const matBoard = new THREE.Mesh(new THREE.BoxGeometry(1.40, 1.04, 0.02), matMat);
    matBoard.position.z = 0.082; grp.add(matBoard);

    const imgMat = new THREE.MeshBasicMaterial({ toneMapped: false, color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const img = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.945), imgMat);
    img.position.z = 0.104;
    img.scale.set(1, 1, 1);
    img.userData.fit = true;
    grp.add(img);

    // 액자 아래 작은 제목 명판
    const plateCanvas = makeCanvas(960, 156);
    const plateTex = canvasTex(plateCanvas, { srgb: true, aniso });
    artNamePlate(plateCanvas, def.title || '사진');
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, toneMapped: false });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.20, 0.195), plateMat);
    plate.position.set(0, -0.80, 0.05);
    grp.add(plate);

    // 마우스를 올리면 은은하게 밝아지는 빛무리
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.0), new THREE.MeshBasicMaterial({
      map: haloMap, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe7a8,
    }));
    halo.position.z = 0.02;
    grp.add(halo);

    // 클릭·호버 판 — 액자와 명판만 덮게 해 이웃한 단의 액자와 겹치지 않게 한다
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.60), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    hit.position.set(0, -0.13, 0.16);
    hit.userData.artId = def.id;
    grp.add(hit);

    // 액자 위 작은 황동 화상 조명(장식)
    const matBrass = new THREE.MeshStandardMaterial({ color: 0xc9a55f, roughness: 0.34, metalness: 0.65, envMapIntensity: 0.7 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.026, 0.026), matBrass);
    arm.position.set(0, 0.72, 0.11);
    grp.add(arm);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.12, 12, 1, true), matBrass);
    hood.position.set(0, 0.69, 0.16);
    hood.rotation.x = 1.15;
    grp.add(hood);

    // 화상 조명 전구 — 천장 불을 끄면 켜져 액자를 따뜻하게 비춘다
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x6a5a40, emissive: 0xffcf8a, emissiveIntensity: 0, roughness: 0.4 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), bulbMat);
    bulb.position.set(0, 0.655, 0.178);
    grp.add(bulb);
    const pinSpot = new THREE.SpotLight(0xffd6a0, 0, 4.5, 0.72, 0.9, 1.3);
    pinSpot.position.set(0, 0.70, 0.34);
    pinSpot.target.position.set(0, -0.02, 0.095);
    grp.add(pinSpot, pinSpot.target);

    return { grp, img, imgMat, hit, halo, plate, plateMat, plateTex, plateCanvas, bulbMat, pinSpot, title: def.title, nightBase: 0 };
  }

  function artTextureFor(def) {
    // 내장 사계절 작품 — 켄버스 그림
    const c = makeCanvas(720, 540);
    paintSeason(c, def.season || 'spring');
    artDataUrls.set(def.id, c.toDataURL('image/jpeg', 0.9));
    return canvasTex(c, { srgb: true, aniso });
  }

  function placeholderImage(title) {
    const c = makeCanvas(720, 540), g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 540);
    grd.addColorStop(0, '#eef3ec'); grd.addColorStop(1, '#cfdcd4');
    g.fillStyle = grd; g.fillRect(0, 0, 720, 540);
    g.strokeStyle = 'rgba(47,90,80,.30)'; g.lineWidth = 8; roundRect(g, 190, 130, 340, 210, 18); g.stroke();
    g.beginPath(); g.arc(270, 200, 24, 0, Math.PI * 2); g.fillStyle = 'rgba(47,90,80,.30)'; g.fill();
    g.beginPath(); g.moveTo(210, 330); g.lineTo(320, 230); g.lineTo(400, 310); g.lineTo(450, 268); g.lineTo(510, 330);
    g.closePath(); g.fillStyle = 'rgba(47,90,80,.22)'; g.fill();
    g.fillStyle = '#2f5a50'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 32px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    g.fillText(String(title || '사진'), 360, 410);
    return c;
  }

  function loadArtImage(def) {
    // 사용자 추가 사진 — dataURL/URL 그대로 텍스처로
    const tex = new THREE.Texture();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    const src = def.src || '';
    let plainTried = false;
    const img = new Image();
    const fail = () => {
      // 사진을 받지 못해도 액자가 새까맣게 보이지않도록 안내 그림으로 채움
      tex.image = placeholderImage(def.title);
      tex.needsUpdate = true;
    };
    img.onload = () => { tex.image = img; tex.needsUpdate = true; if (def.id) artDataUrls.set(def.id, src); };
    img.onerror = () => {
      // Drive 썸네일 등은 crossOrigin 을 붙이면 막히는 경우가 있어 일반 로딩으로 한 번 더 시도
      if (!plainTried && /^https?:/i.test(src)) {
        plainTried = true;
        const plain = new Image();
        plain.onload = () => { tex.image = plain; tex.needsUpdate = true; if (def.id) artDataUrls.set(def.id, src); };
        plain.onerror = fail;
        plain.src = src;
        return;
      }
      fail();
    };
    if (/^https?:/i.test(src)) img.crossOrigin = 'anonymous';
    img.src = src;
    return tex;
  }

  function syncPhotos(list) {
    const defs = Array.isArray(list) ? list : [];
    for (const [id, e] of [...artById]) {
      if (!defs.some(d => d.id === id)) {
        artRoot.remove(e.grp);
        e.grp.traverse(o => { if (o.geometry) o.geometry.dispose(); });
        artById.delete(id);
      }
    }
    for (const def of defs) {
      if (artById.has(def.id)) {
        const e = artById.get(def.id);
        if (def.title && e.title !== def.title) {
          e.title = def.title;
          artNamePlate(e.plateCanvas, def.title);
          e.plateTex.needsUpdate = true;
        }
        if (def.src && e.srcRef !== def.src) {
          e.srcRef = def.src;
          e.imgMat.map = loadArtImage(def);
          e.imgMat.needsUpdate = true;
        }
        continue;
      }
      const e = makeArtFrame(def);
      e.imgMat.map = def.season ? artTextureFor(def) : loadArtImage(def);
      e.srcRef = def.src || '';
      e.imgMat.needsUpdate = true;
      artRoot.add(e.grp);
      artById.set(def.id, e);
    }
    artOrder = defs.map(d => d.id);
    layoutArt();
    nightDirty = true;
  }

  /* 액자 수에 맞춰 1줄 ↔ 위·아래 다단으로 배치한다. 액자·명판·조명을 단위 크기 그대로 통째로
     축소해 어느 단에서도 서로 겹치지 않고 벽면 안에 들어오게 한다. */
  function artRowMetrics(rows) {
    const avail = ART_ROW_TOP - ART_ROW_BOTTOM;
    // 단 수가 아주 많아져도 틈새와 액자를 함께 줄여 벽면 안에서 계속 겹치지 않게 한다
    const gap = rows <= 2 ? 0.16 : rows === 3 ? 0.12 : Math.min(0.10, avail * 0.2 / (rows - 1));
    const scale = (avail - (rows - 1) * gap) / (rows * ART_UNIT_H);
    return { gap, scale, step: ART_UNIT_H * scale + gap };
  }

  /* 액자를 통째로 축소하면 벽 쪽 z도 같이 줄어 밴드 뒤로 숨는다 — 앞면이 늘 같은 평면에 오도록 앞으로 당긴다 */
  function artMountZ(scale) {
    return ART_WALL_Z - (1 - scale) * 0.0755;
  }

  function layoutArt() {
    const n = artOrder.length;
    if (!n) { layoutArtBand(0, 1); return; }

    if (n <= ART_SINGLE_MAX) {
      // 기존 1줄 배치 그대로 — 어느 위치에서 시점을 돌려도 가까운 액자가 보이도록 넓게 펼친다
      const spacing = n > 1 ? clamp(25 / (n - 1), 2.15, 7.2) : 0;
      artOrder.forEach((id, i) => {
        const e = artById.get(id);
        if (!e) return;
        const x = n === 1 ? 0 : -spacing * (n - 1) / 2 + spacing * i;
        e.grp.position.set(x, ART_Y, artMountZ(1));
        e.grp.scale.setScalar(1);
        e.x = x; e.y = ART_Y; e.row = 0; e.baseScale = 1;
      });
      layoutArtBand(n, 1);
      return;
    }

    // 13점~24점은 2단, 25점 이상은 3단부터 시작해 가로 자리가 모자라면 단을 더 늘린다
    let rows = n <= ART_SINGLE_MAX * 2 ? 2 : 3;
    let m = artRowMetrics(rows);
    const maxColsFor = (met) => Math.max(1, Math.floor(ART_SPAN_MULTI / (1.62 * met.scale + 0.24)) + 1);
    while (n > rows * maxColsFor(m)) { rows++; m = artRowMetrics(rows); }

    const cols = Math.ceil(n / rows);
    const minSpacing = 1.62 * m.scale + 0.24;
    const spacing = cols > 1 ? clamp(ART_SPAN_MULTI / (cols - 1), minSpacing, 7.2) : 0;
    const base = Math.floor(n / rows), extra = n % rows;
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const count = base + (r < extra ? 1 : 0);
      const y = ART_ROW_TOP - ART_FRAME_TOP * m.scale - r * m.step;
      for (let j = 0; j < count; j++) {
        const id = artOrder[idx++];
        const e = artById.get(id);
        if (!e) continue;
        const x = count === 1 ? 0 : (j - (count - 1) / 2) * spacing;
        e.grp.position.set(x, y, artMountZ(m.scale));
        e.grp.scale.setScalar(m.scale);
        e.x = x; e.y = y; e.row = r; e.baseScale = m.scale;
      }
    }
    layoutArtBand(n, rows);
  }

  /* 액자 뒤에 깔리는 갤러리 밴드 — 벽이 허전하지 않게, 액자 높이에 맞춰 은은한 띠를 두른다 */
  let artBand = null;
  const ART_BAND_BASE_H = 1.82;
  function layoutArtBand(n, rows) {
    if (!n) { if (artBand) artBand.visible = false; return; }
    // 밴드는 액자 수와 상관없이 창문 사이 전체 벽을 덮어, 벽의 일부로 읽히게 한다
    const len = 32;
    if (!artBand) {
      artBand = new THREE.Group();
      const matBand = new THREE.MeshStandardMaterial({ color: 0xcdbb9c, roughness: 0.88, envMapIntensity: 0.2 });
      const matTrim = new THREE.MeshStandardMaterial({ color: 0xd8b46c, roughness: 0.42, metalness: 0.55, envMapIntensity: 0.7 });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1, ART_BAND_BASE_H, 0.02), matBand);
      panel.name = 'panel';
      const trimT = new THREE.Mesh(new THREE.BoxGeometry(1, 0.035, 0.03), matTrim);
      trimT.name = 'trimT';
      const trimB = new THREE.Mesh(new THREE.BoxGeometry(1, 0.035, 0.03), matTrim);
      trimB.name = 'trimB';
      const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.035, ART_BAND_BASE_H, 0.03), matTrim);
      trimL.name = 'trimL';
      const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.035, ART_BAND_BASE_H, 0.03), matTrim);
      trimR.name = 'trimR';
      artBand.add(panel, trimT, trimB, trimL, trimR);
      artBandRoot.add(artBand);
    }
    artBand.visible = true;
    // 1줄일 때는 기존 밴드(1.14~2.96) 그대로, 다단이면 천장 직전까지 밴드를 높여 윗줄을 감싼다
    const bottom = 1.14;
    const top = rows > 1 ? Math.min(CH - 0.03, ART_ROW_TOP + 0.02) : 2.96;
    const h = top - bottom;
    artBand.position.set(0, (top + bottom) / 2, ART_WALL_Z - 0.03);
    const panel = artBand.getObjectByName('panel');
    const trimT = artBand.getObjectByName('trimT');
    const trimB = artBand.getObjectByName('trimB');
    const trimL = artBand.getObjectByName('trimL');
    const trimR = artBand.getObjectByName('trimR');
    const sy = h / ART_BAND_BASE_H;
    panel.scale.set(len, sy, 1);
    trimT.scale.x = len; trimB.scale.x = len;
    trimT.position.set(0, h / 2, 0.008);
    trimB.position.set(0, -h / 2, 0.008);
    trimL.scale.y = sy; trimR.scale.y = sy;
    trimL.position.set(-len / 2 + 0.012, 0, 0.008);
    trimR.position.set(len / 2 - 0.012, 0, 0.008);
  }

  function pickArt() {
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([...artById.values()].map(e => e.hit), false);
    if (hits.length) return hits[0].object.userData.artId;
    return null;
  }

  // 복도 끝 LED 전광판(베젤·화면·간판)을 눌렀는지 — 커진 전광판 전체가 클릭 영역
  function pickLed() {
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects([ledBezel, ledScreen, ledSign, ledSignFace], false).length > 0;
  }

  // 입구 쪽 주크박스를 눌렀는지 — 보이지 않는 박스가 클릭 영역
  function pickJukebox() {
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(jukebox3d.hit, false).length > 0;
  }

  syncPhotos([]);   // 기본 사계절 갤러리 4점

  /* ────────────────────────── 아바타 (4방향 빌보드 캐릭터) ────────────────────────── */
  let avatarRoot = null, avatarParts = null, avatarGender = '';
  let badgeCanvas = null, badgeTex = null;
  let backTagCanvas = null, backTagTex = null;   // 등에 붙는 이름표(런닝맨 스타일)

  // 4방향 투명 PNG — 원본 416×1024를 가로 512px(512×1260)로 키우고 몸통 축을 중앙에 맞춰 저장
  const CHAR_H = 1.84;                        // 텍스처 캔버스 전체(세로 1260px)의 월드 높이(m)
  const CHAR_W = CHAR_H * (512 / 1260);       // ≈ 0.748m (모든 방향 동일 비율 → 찌그러짐 없음)
  const CHAR_FOOT_PAD = (33 / 1260) * CHAR_H; // 캔버스 아래 여백 — 발끝이 정확히 바닥(y=0)에 닿도록
  const CHAR_VIEWS = ['front', 'back', 'left', 'right'];
  const CHAR_TEX_H = 1260;                    // 캐릭터 텍스처 세로 픽셀(512×1260)
  const BACK_TAG_ROW = 452;                   // 뒷모습 텍스처에서 등 한가운데 높이(어깨선 372 ~ 허리 790)                   // 뒷모습 텍스처에서 등 한가운데 높이(어개선 372 ~ 허리 790)
  const BACK_TAG_W = 0.30;                    // 월드 폭(m) — 몸통 폭(0.41~0.53m) 안에 들어가는 패치 크기
  const BACK_TAG_H = BACK_TAG_W * (196 / 512); // 캔버스 비율 그대로
  const charTextures = { boy: {}, girl: {} };
  {
    const loader = new THREE.TextureLoader();
    for (const g of ['boy', 'girl']) {
      for (const v of CHAR_VIEWS) {
        const t = loader.load(`./char_${g}_${v}.png?v=20261217d`);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = aniso;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        charTextures[g][v] = t;
      }
    }
  }

  // 걷기 프레임 — 다리를 엇갈려 내딛고 반대쪽 팔을 흔드는 자세 _w1(왼발 앞·오른팔 앞) / _w2(오른발 앞·왼팔 앞).
  // 용량이 커서 화면에 필요한 캐릭터의 것만 게으르게 불러오고, 도착 전에는 차렷 이미지로 대신한다.
  const charWalkTextures = { boy: {}, girl: {} };
  function loadWalkFrames(gkey, view) {
    const slot = charWalkTextures[gkey];
    if (slot[view]) return slot[view];
    const loader = new THREE.TextureLoader();
    slot[view] = [1, 2].map((n) => {
      const t = loader.load(`./char_${gkey}_${view}_w${n}.png?v=20261217d`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = aniso;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      return t;
    });
    return slot[view];
  }
  function walkFrameTex(gkey, view, step) {
    const pair = loadWalkFrames(gkey, view);
    const t = pair[step - 1];
    return t && t.image ? t : null;      // 아직 안 왔으면 null → 차렷 이미지 유지
  }

  /** 캐릭터 텍스처의 픽셀 행(row) → sway 로컬 y(m). mesh 중심이 (CHAR_H/2 - CHAR_FOOT_PAD - 0.92) */
  function charRowY(row) {
    return (CHAR_H / 2 - CHAR_FOOT_PAD - 0.92) + (0.5 - row / CHAR_TEX_H) * CHAR_H;
  }

  /* 등 이름표 — SBS 런닝맨 스타일: 흰 직사각 패치 + 진한 테두리 + 굵은 검정 이름, 살짝 뜬 그림자 */
  function drawBackTag(name) {
    if (!backTagCanvas) return;
    const g = backTagCanvas.getContext('2d');
    const W = backTagCanvas.width, H = backTagCanvas.height;
    g.clearRect(0, 0, W, H);

    /* 그림자 — 옷에 붙은 패치가 살짝 떠 보이도록 */
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.55)';
    g.shadowBlur = 16;
    g.shadowOffsetY = 9;
    g.fillStyle = '#171717';
    roundRect(g, 12, 6, W - 24, H - 26, 24);
    g.fill();
    g.restore();

    /* 진한 테두리(검정) + 흰 천 패치 (테두리 안쪽에 위 밝고 아래 어두운 원단 느낌) */
    g.fillStyle = '#141414';
    roundRect(g, 8, 4, W - 16, H - 22, 24);
    g.fill();
    const grad = g.createLinearGradient(0, 14, 0, H - 28);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#f6f7f7');
    grad.addColorStop(1, '#dfe3e5');
    g.fillStyle = grad;
    roundRect(g, 22, 18, W - 44, H - 46, 14);
    g.fill();
    /* 위쪽 밝은 실밥 · 아래쪽 그림자로 살짝 입체감 */
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(34, 24); g.lineTo(W - 34, 24);
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.16)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(34, H - 34); g.lineTo(W - 34, H - 34);
    g.stroke();

    const label = (String(name || '').replace(/\s+/g, ' ').trim() || '교직원').slice(0, 8);
    let size = 96;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    do { g.font = `900 ${size}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`; size -= 4; }
    while (g.measureText(label).width > W - 92 && size > 34);
    g.fillStyle = '#111111';
    g.fillText(label, W / 2, 18 + (H - 46) / 2 + 2);
    if (backTagTex) backTagTex.needsUpdate = true;
  }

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

  function buildAvatar(gender, job, name) {
    const gkey = gender === '남' ? 'boy' : 'girl';
    const root = new THREE.Group();
    const billboard = new THREE.Group();  // 매 프레임 카메라 쪽을 수평으로 바라보는 평면 (종잇장처럼 얇아지지 않음)
    root.add(billboard);
    const bob = new THREE.Group();        // 보행 상하 바운스
    billboard.add(bob);
    const sway = new THREE.Group();       // 허리 높이(0.92m)를 축으로 한 좌우 기울기
    sway.position.y = 0.92;
    bob.add(sway);

    const geo = new THREE.PlaneGeometry(CHAR_W, CHAR_H);
    const mat = new THREE.MeshBasicMaterial({
      map: charTextures[gkey].front,
      transparent: true, alphaTest: 0.15, toneMapped: false,
      side: THREE.FrontSide, depthWrite: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, CHAR_H / 2 - CHAR_FOOT_PAD - sway.position.y, 0);
    mesh.renderOrder = 2;
    sway.add(mesh);

    // 이름 배지 (머리 위 · 스프라이트라 항상 카메라 쪽을 향함)
    if (!badgeCanvas) {
      badgeCanvas = makeCanvas(256, 120);
      badgeTex = canvasTex(badgeCanvas, { aniso });
    }
    drawBadge(name, job);
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthWrite: false, toneMapped: false });
    const badge = new THREE.Sprite(badgeMat);
    badge.scale.set(0.36, 0.169, 1);
    badge.position.set(0, 1.94 - sway.position.y, 0);
    badge.renderOrder = 3;
    sway.add(badge);

    /* 등 이름표 (뒷모습 전용) — 빌보드 평면 위에서 몸보다 살짝 카메라 쪽으로 띄운다 */
    if (!backTagCanvas) {
      backTagCanvas = makeCanvas(512, 196);
      backTagTex = canvasTex(backTagCanvas, { aniso });
    }
    drawBackTag(name);
    const tagMat = new THREE.MeshBasicMaterial({ map: backTagTex, transparent: true, depthWrite: false, toneMapped: false });
    const backTag = new THREE.Mesh(new THREE.PlaneGeometry(BACK_TAG_W, BACK_TAG_H), tagMat);
    backTag.position.set(0, charRowY(BACK_TAG_ROW), 0.006);
    backTag.renderOrder = 4;
    backTag.visible = false;   // 정면·엄모습에서는 숨김 (setCharView 가 켜고 끔)
    sway.add(backTag);

    // 바닥 타원 그림자 (기존 유지 · 빌보드/바운스와 무관하게 바닥에 고정)
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.62), new THREE.MeshBasicMaterial({ map: blobMap, transparent: true, depthWrite: false, toneMapped: false }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.012;
    blob.renderOrder = 1;
    root.add(blob);

    return { root, billboard, bob, sway, mesh, mat, badge, backTag, tagMat, blob, gkey, view: 'front', step: 0 };
  }

  // 카메라가 캐릭터 정면에서 얼마나 돌아가 있는지(rel)에 따라 4방향 텍스처 선택
  //  rel = 0 → 정면(front), ±π → 뒤(back), + → 카메라가 캐릭터 왼쪽(left), − → 오른쪽(right)
  function pickCharView(rel) {
    const a = Math.atan2(Math.sin(rel), Math.cos(rel));
    const aa = Math.abs(a);
    // 카메라가 캐릭터 왼쪽 뒤(-50° 안팎)에서 따라오므로 정면/뒷면 판정은 여유 있게 잡는다
    if (aa <= Math.PI / 3) return 'front';
    if (aa >= (Math.PI * 3) / 4) return 'back';
    return a > 0 ? 'left' : 'right';
  }

  /** 뒷모습일 때: 머리 위 이름표를 숨기고 등 중앙 이름표를 보여준다. 정면·엄모습은 반대. */
  function applyViewDecor(p, view) {
    const back = view === 'back';
    if (p.badge) p.badge.visible = !back;
    if (p.backTag) p.backTag.visible = back;
  }

  function setCharView(p, view) {
    if (p.view === view) return;
    p.view = view;
    p.mat.map = charTextures[p.gkey][view];
    p.mat.needsUpdate = true;
    p.step = 0;
    applyViewDecor(p, view);
  }

  // 0 = 차렷 · 1 = 왼발 들기(_w1) · 2 = 오른발 들기(_w2)
  function setCharFrame(p, view, step) {
    setCharView(p, view);
    const tex = step ? walkFrameTex(p.gkey, view, step) : null;
    const eff = tex ? step : 0;            // 아직 안 받았으면 차렷 유지 → 나중에 도착하면 그때 전환
    if (p.step === eff) return;
    p.step = eff;
    const next = tex || charTextures[p.gkey][view];
    if (p.mat.map !== next) { p.mat.map = next; p.mat.needsUpdate = true; }
  }

  function disposeAvatar(root) {
    root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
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
      drawBackTag(profile.name);   // 이름을 바꾸면 등 이름표도 즉시 새 이름으로
    }
    if (avatarParts) for (const v of CHAR_VIEWS) loadWalkFrames(avatarParts.gkey, v);   // 걷기 프레임 미리 받아 두기
    if (avatarRoot) avatarRoot.position.set(state.x, 0, state.z);
  }

  /* ────────────────────────── 천장 조명 끄기 · 야간 스포트라이트 모드 ──────────────────────────
     nightK: 0 = 천장 형광등을 켠 밝은 낮 복도, 1 = 천장 불을 끈 미술관 밤 분위기(기본 시작 상태).
     환경광·태양광·천장 패널 발광·창문·바닥 반사를 줄이는 대신
     포스터/액자 스포트라이트, 액자 위 화상 조명, 신조어 LED 전광판만 도드라지게 만든다. */
  const NIGHT_BG_DAY = new THREE.Color('#e8efe6'), NIGHT_BG = new THREE.Color('#0b111d');
  const NIGHT_CEIL_DAY = new THREE.Color(0xf3eee3), NIGHT_CEIL = new THREE.Color(0x141a26);
  const NIGHT_PANEL_DAY = new THREE.Color(0xffffff), NIGHT_PANEL = new THREE.Color(0x232b38);
  const NIGHT_GLASS_DAY = new THREE.Color(0xffffff), NIGHT_GLASS = new THREE.Color(0x1e2b45);
  const NIGHT_HEMI_SKY_DAY = new THREE.Color(0xfff7e8), NIGHT_HEMI_SKY = new THREE.Color(0x7f95c8);
  const NIGHT_HEMI_GND_DAY = new THREE.Color(0xb7a18b), NIGHT_HEMI_GND = new THREE.Color(0x151b2a);
  const NIGHT_SUN_DAY = new THREE.Color(0xfff0d2), NIGHT_SUN = new THREE.Color(0x8fa6d8);
  const envBase = new WeakMap();

  function applyNight(k) {
    const t = clamp(k, 0, 1);
    scene.background.copy(NIGHT_BG_DAY).lerp(NIGHT_BG, t);
    hemi.intensity = lerp(1.05, 0.16, t);
    hemi.color.copy(NIGHT_HEMI_SKY_DAY).lerp(NIGHT_HEMI_SKY, t);
    hemi.groundColor.copy(NIGHT_HEMI_GND_DAY).lerp(NIGHT_HEMI_GND, t);
    sun.intensity = lerp(2.2, 0.10, t);
    sun.color.copy(NIGHT_SUN_DAY).lerp(NIGHT_SUN, t);
    fill.intensity = lerp(0.45, 0.04, t);
    for (const pl of pointLights) pl.intensity = lerp(30, 1.2, t);
    endGlow.intensity = lerp(30, 4, t);
    ledNightGlow.intensity = lerp(0, 26, t);
    if (entranceGlow) entranceGlow.intensity = lerp(0, 9, t);
    renderer.toneMappingExposure = lerp(1.02, 0.96, t);
    matCeiling.color.copy(NIGHT_CEIL_DAY).lerp(NIGHT_CEIL, t);
    matLightPanel.emissiveIntensity = lerp(1.5, 0.02, t);
    matLightPanel.color.copy(NIGHT_PANEL_DAY).lerp(NIGHT_PANEL, t);
    matGlass.color.copy(NIGHT_GLASS_DAY).lerp(NIGHT_GLASS, t);
    if (beamMat) beamMat.opacity = lerp(0.42, 0, t);
    matLedSign.emissiveIntensity = lerp(0.55, 1.9, t);
    matLedSub.color.setScalar(lerp(1, 0.5, t));

    // 교육영상 포스터(첫 화면 인화지) — 조명 영향 없는 재질이라 밤에는 살짝 어둡게 두고 빛무리·스포트라이트로 살린다
    const pDim = lerp(1, 0.62, t), pPlaqueDim = lerp(1, 0.56, t);
    for (const p of posterById.values()) {
      p.dim = pDim;
      p.nightBase = lerp(0, 0.6, t);
      if (p.plaqueMat && p.plaqueMat.color) p.plaqueMat.color.setScalar(pPlaqueDim);
      if (p.ribbonMat) p.ribbonMat.color.setScalar(lerp(1, 0.7, t));
      if (p.circMat) p.circMat.color.setScalar(lerp(1, 0.72, t));
    }
    for (const s of spotPool) s.sp.intensity = lerp(14, 32, t);

    // 사진 액자 — 화상 조명(핀 스포트라이트 + 전구)이 따뜻하게 비추고 빛무리가 감싼다
    for (const e of artById.values()) {
      e.imgMat.color.setScalar(lerp(1, 0.62, t));
      if (e.plateMat) e.plateMat.color.setScalar(lerp(1, 0.62, t));
      if (e.bulbMat) e.bulbMat.emissiveIntensity = lerp(0, 2.4, t);
      if (e.pinSpot) e.pinSpot.intensity = lerp(0, 4.0, t);
      e.nightBase = lerp(0, 0.55, t);
    }

    // 아바타·이름 배지도 밤 분위기에 맞춰 살짝 낮춘다
    if (avatarParts) {
      if (avatarParts.mat && avatarParts.mat.color) avatarParts.mat.color.setScalar(lerp(1, 0.72, t));
      if (avatarParts.badge && avatarParts.badge.material && avatarParts.badge.material.color) avatarParts.badge.material.color.setScalar(lerp(1, 0.85, t));
      if (avatarParts.backTag && avatarParts.backTag.material && avatarParts.backTag.material.color) avatarParts.backTag.material.color.setScalar(lerp(1, 0.88, t));
    }

    // 표준 재질의 환경 반사광(RoomEnvironment)도 밤에는 줄여 벽·바닥이 어둑해지게
    const envScale = lerp(1, 0.2, t);
    scene.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null;
      if (!mats) return;
      for (const m of mats) {
        if (!m || !m.isMeshStandardMaterial) continue;
        if (!envBase.has(m)) envBase.set(m, m.envMapIntensity ?? 1);
        m.envMapIntensity = envBase.get(m) * envScale;
      }
    });
  }
  applyNight(1);

  /* ────────────────────────── 상태 & 입력 ────────────────────────── */
  const START_X = -11.8;
  const X_MIN = -13.4, X_MAX = 13.4;
  const Z_MIN = -1.95, Z_MAX = 1.95;      // 벽·벤치·액자를 뚫지 않는 좌우 걷기 범위
  const state = {
    x: START_X, z: 0, targetX: null, targetZ: null, pendingFilm: null,
    vx: 0, vz: 0, moveX: 0, moveZ: 0,
    phase: 0, walkAmt: 0, camX: START_X, camZ: 0, nearFilm: null, hoverFilm: null, hoverArt: null,
    hoverLed: false, hoverJukebox: false,
    suppress: new Set(), dwell: 0, dwellFilm: null, yaw: IDLE_YAW, posterLook: 0,
    camOrbit: START_ORBIT, camOrbitTarget: START_ORBIT, camFocus: START_X, portrait: false,
  };

  /* ── 360° 시점 궤도 표 — 네 구도를 한 바퀴로 이어 붙인 곡선 ──
     카메라 각도(phi)는 한 바퀴 도는 방향(감소)으로 이어 붙여 2π 주기로 샘플링하고,
     반지름·높이·시선 목표점은 각각 주기 Catmull-Rom 으로 부드럽게 잇습니다. */
  function buildOrbitTable(portrait) {
    const rigs = VIEW_RIGS.map((r) => (portrait && r.portrait ? r.portrait : r));
    const phi = [];
    rigs.forEach((r, i) => {
      let p = Math.atan2(r.dx, r.dz);
      if (i > 0) while (p >= phi[i - 1]) p -= TAU;   // 항상 같은 방향으로 이어 붙임
      phi.push(p);
    });
    return {
      phi,
      rad: rigs.map((r) => Math.hypot(r.dx, r.dz)),
      y: rigs.map((r) => r.y),
      lx: rigs.map((r) => r.lx),
      lz: rigs.map((r) => r.lz),
      ly: rigs.map((r) => r.ly),
    };
  }
  const ORBIT_WIDE = buildOrbitTable(false);
  const ORBIT_NARROW = buildOrbitTable(true);

  /* 배열 하나를 궤도 비율 u(0~1)에서 주기적으로 샘플링. wrapTurns 면 각도처럼 ±2π 로 이어 붙입니다. */
  function sampleOrbit(arr, u, wrapTurns) {
    const n = arr.length;
    const x = u * n;
    const i = Math.floor(x);
    const t = x - i;
    const at = (k) => arr[((k % n) + n) % n] + (wrapTurns ? TAU * Math.floor(k / n) : 0);
    return catmullRom(at(i - 1), at(i), at(i + 1), at(i + 2), t);
  }

  /* 시점 각도 θ(라디안, 2π 주기)에서의 카메라·시선 위치(아바타 기준 상대값)
     어느 각도에서든 끊김·역회전 없이 좌우 360° 부드럽게 돌며 캐릭터를 항상 정중앙에 둡니다. */
  function orbitRigAt(theta, portrait) {
    const rx = portrait ? 2.62 : 3.48;
    const rz = portrait ? 2.48 : 2.55;
    return {
      x: -Math.sin(theta) * rx,
      z: Math.cos(theta) * rz,
      y: 1.64,
      lx: 0,
      ly: 1.42,
      lz: 0,
    };
  }

  /* 시점 각도를 -π ~ π 로 접기 / 같은 시점을 가리키되 기준 각도에서 가장 가까운 각도 찾기 */
  function wrapAngle(v) {
    let a = ((v % TAU) + TAU) % TAU;
    if (a > Math.PI) a -= TAU;
    return a;
  }
  function nearestTurn(base, ref) {
    return base + Math.round((ref - base) / TAU) * TAU;
  }
  /* 영상 포스터 벽(-Z)을 보고 있는가 — 포스터 자동 열림·근접 안내 판단 */
  function facingVideoWall(th = state.camOrbitTarget) {
    return Math.abs(wrapAngle(th)) < Math.PI * 0.5;
  }
  /* 반대편 사진 액자 벽(+Z) 쪽을 보고 있는가 (0 ~ 2π 로 편 각도 기준) */
  function isGalleryView(th = state.camOrbitTarget) {
    const a = ((th % TAU) + TAU) % TAU;
    return a > Math.PI * 0.5 && a < Math.PI * 1.5;
  }

  /* 화면 기준 이동 축 — 실제 카메라가 바라보는 방향(camLook - camPos)에서 계산합니다.
     따라서 어떤 각도로 돌더라도 ▲는 항상 화면 안쪽(앞), ▼는 뒤, ◀/▶는 화면 좌/우로 움직입니다.
     복도 축(±X)을 거의 정면으로 보고 있을 때(|fX| > 0.78)는 미세한 기울기 없이 카펫 중앙을 따라 직진합니다. */
  function screenAxes() {
    const dx = camLook.x - camPos.x;
    const dz = camLook.z - camPos.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return { fX: 1, fZ: 0, rX: 0, rZ: 1 };
    let fX = dx / len, fZ = dz / len;
    if (Math.abs(fX) > 0.78) {
      fX = fX > 0 ? 1 : -1;
      fZ = 0;
    }
    return { fX, fZ, rX: -fZ, rZ: fX };
  }

  /* 시점 회전 — 360° 연속(2π 주기). 각도는 계속 더하고 빼도 되며, 같은 시점을 가리키는
     값 중 지금 각도에서 가장 가까운 쪽으로 목표를 잡아 짧은 쪽으로 돕니다. */
  function setOrbitTarget(v) {
    const prev = state.camOrbitTarget;
    const next = nearestTurn(v, prev);
    if (Math.abs(next - prev) < 1e-5) return prev;
    state.camOrbitTarget = next;
    // 영상 벽 쪽 ↔ 사진 벽 쪽 경계를 넘을 때만 화면(버튼)에 알린다
    const wasGallery = isGalleryView(prev);
    const nowGallery = isGalleryView(next);
    if (wasGallery !== nowGallery) opts.onViewChange?.(nowGallery);
    return next;
  }
  function nudgeOrbit(dir) {
    // dir>0 : ⟳, dir<0 : ⟲ — 한 번에 22.5°씩 조금씩 부드럽게 360° 회전
    const step = Math.PI / 8;
    return setOrbitTarget(state.camOrbitTarget + (dir > 0 ? step : -step));
  }
  function toggleGallery() {
    return setOrbitTarget(isGalleryView() ? 0 : Math.PI);
  }
  function lookGallery() { return setOrbitTarget(Math.PI); }
  function lookCorridor() { return setOrbitTarget(0); }

  function openFilm(id) {
    if (!id) return;
    state.dwell = 0; state.dwellFilm = null;
    lookCorridor();
    opts.onOpenFilm?.(id);
  }
  function setHold(dir) { setHold2D(dir, 0); }   // 예전 1차원 입력 호환

  // 화면 기준 2축 입력 (sx: 오른쪽 +, sy: 앞 +) — 방향키·WASD·십자 버튼
  function setHold2D(sx, sy) {
    sx = clamp(Number(sx) || 0, -1, 1); sy = clamp(Number(sy) || 0, -1, 1);
    const len = Math.hypot(sx, sy);
    if (len > 1) { sx /= len; sy /= len; }      // 대각선이 더 빠르지 않도록 정규화
    if (sx || sy) { state.targetX = null; state.targetZ = null; state.pendingFilm = null; }
    state.moveX = sx; state.moveZ = sy;
  }
  function stopMove() { state.moveX = 0; state.moveZ = 0; state.targetX = null; state.targetZ = null; }
  function suppressNear(id) {
    if (id) state.suppress.add(id);
    state.dwell = 0; state.dwellFilm = null;
  }
  // 바닥/지점 클릭 이동 — 복도 안 어디든 걸어간다
  function walkToPoint(x, z) {
    state.targetX = clamp(x, X_MIN, X_MAX);
    state.targetZ = clamp(z === undefined || z === null ? state.z : z, Z_MIN, Z_MAX);
    state.pendingFilm = null;
    state.moveX = 0; state.moveZ = 0;
  }
  function walkToX(x) { walkToPoint(x, state.z); }
  // 십자 버튼을 키보드(Enter/Space)로 눌렀을 때 한 걸음
  function stepScreen(sx, sy, dist = 1.6) {
    const a = screenAxes();
    walkToPoint(
      state.x + (a.fX * sy + a.rX * sx) * dist,
      state.z + (a.fZ * sy + a.rZ * sx) * dist,
    );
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
  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', (ev) => {
    pointer.down = true; pointer.moved = false;
    pointer.sx = ev.clientX; pointer.sy = ev.clientY;
    pointer.x = ev.clientX; pointer.y = ev.clientY; pointer.inside = true;
    pointer.lastX = ev.clientX;
    try { dom.setPointerCapture?.(ev.pointerId); } catch (e) { /* ignore */ }
  });
  // 마우스 드래그 / 터치 스와이프로 시점을 돌린다 (오른쪽으로 끌면 복도가 오른쪽으로 흐르는 느낌)
  function dragOrbit(deltaPx) {
    setOrbitTarget(state.camOrbitTarget - deltaPx * 0.0062);
  }
  dom.addEventListener('pointermove', (ev) => {
    pointer.x = ev.clientX; pointer.y = ev.clientY; pointer.inside = true;
    if (pointer.down) {
      const step = ev.clientX - (pointer.lastX ?? ev.clientX);
      if (!pointer.moved && Math.hypot(ev.clientX - pointer.sx, ev.clientY - pointer.sy) > 7) pointer.moved = true;
      if (pointer.moved) dragOrbit(step);
      pointer.lastX = ev.clientX;
    }
  });
  dom.addEventListener('pointerleave', () => { pointer.inside = false; pointer.down = false; });
  dom.addEventListener('pointerup', (ev) => {
    if (!pointer.down) return;
    pointer.down = false;
    if (pointer.moved) return;
    setNdc(ev);
    // 복도 끝 LED 전광판 — 클릭하면 요즘 신조어 목록 창을 연다
    if (pickLed()) {
      stopMove();
      opts.onOpenLed?.();
      return;
    }
    // 입구 쪽 주크박스 — 클릭하면 주크박스 모달을 연다
    if (pickJukebox()) {
      stopMove();
      opts.onOpenJukebox?.();
      return;
    }
    // 반대편 사진 갤러리 — 클릭하면 그 자리에서 큰 사진 감상
    const artId = pickArt();
    if (artId) {
      stopMove();
      lookGallery();
      opts.onOpenArt?.(artId);
      return;
    }
    const filmId = pickPoster();
    if (filmId) {
      const p = posterById.get(filmId);
      if (!p) return;
      if (Math.abs(state.x - p.stationX) <= NEAR_DIST + 0.25 && state.z <= NEAR_Z + 0.45) {
        openFilm(filmId);
      } else {
        state.targetX = p.stationX;
        state.targetZ = POSTER_STAND_Z;         // 포스터 앞까지 걸어가 서기
        state.pendingFilm = filmId;
        state.moveX = 0; state.moveZ = 0;
        opts.onWalkToFilm?.(filmId);
      }
      return;
    }
    // 바닥 클릭 → 그 위치로 걷기 (앞뒤·좌우 모두)
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
      if (Math.abs(hitPoint.z) <= WZ && hitPoint.x >= -HALF && hitPoint.x <= HALF) {
        walkToPoint(hitPoint.x, hitPoint.z);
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
    state.portrait = (w / h) < 1.0;
    // 세로가 긴 모바일에서는 살짝 더 넓게
    camera.fov = w / h < 0.85 ? 58 : 52;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  /* ── 🎵 주크박스 애니메이션 — 재생 중이면 네온 아치가 은은하게 반짝이고 레코드판·음표가 살아난다 ── */
  let jbPlaying = false;
  let jbBlend = 0;
  function updateJukebox(dt) {
    jbBlend = damp(jbBlend, jbPlaying ? 1 : 0, 4.2, dt);
    const night = nightK;
    const hover = state.hoverJukebox ? 1 : 0;
    const t = elapsed;
    const pulse = 0.5 + 0.5 * Math.sin(t * (3.0 + jbBlend * 3.2));
    // 네온 아치 — 평소에도 은은히 빛나고, 재생 중에는 리듬처럼 반짝인다
    const neonBase = 0.55 + 0.28 * night + 0.18 * hover;
    const neonPlay = jbBlend * (0.55 + 0.55 * pulse + 0.10 * Math.sin(t * 7.3));
    jukebox3d.neonOuterMat.color.copy(jukebox3d.neonPink).multiplyScalar(neonBase + neonPlay);
    jukebox3d.neonInnerMat.color.copy(jukebox3d.neonGold).multiplyScalar(neonBase * 0.92 + neonPlay * 0.9);
    jukebox3d.haloMat.opacity = 0.10 + night * 0.22 + hover * 0.18 + jbBlend * (0.26 + 0.20 * pulse);
    jukebox3d.light.intensity = (1.4 + 5.2 * night + 1.6 * hover) * (0.35 + 0.65 * jbBlend) * (0.86 + 0.14 * pulse);
    // 레코드판 — 재생 중에만 돈다(멈추면 천천히 멈춤)
    jukebox3d.record.rotation.z -= dt * (0.35 + 4.4 * jbBlend);
    // 음표 — 재생 중에는 위아래로 떠오르며 반짝, 멈추면 가라앉는다
    for (const sp of jukebox3d.notes) {
      const u = sp.userData;
      sp.position.y = u.by + Math.sin(t * u.speed + u.ph) * (0.025 + 0.075 * jbBlend) + 0.05 * jbBlend * Math.sin(t * 0.8 + u.ph);
      sp.position.x = u.bx + Math.sin(t * 0.9 + u.ph * 1.7) * 0.035 * jbBlend;
      const tw = 0.55 + 0.45 * Math.abs(Math.sin(t * (1.6 + u.speed * 0.4) + u.ph));
      sp.material.opacity = 0.14 + jbBlend * 0.82 * tw;
      const sc = 0.17 + 0.07 * jbBlend + 0.035 * jbBlend * tw;
      sp.scale.set(sc, sc, 1);
    }
    // 스피커 그릴·명판 — 재생 중에 살짝 밝아진다
    jukebox3d.grilleMat.color.setScalar(0.86 + night * 0.14 + jbBlend * (0.08 + 0.14 * pulse));
    jukebox3d.plateMat.color.setScalar(0.9 + night * 0.1 + hover * 0.06 + jbBlend * 0.12 * pulse);
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.12, clock.getDelta());
    elapsed += dt;
    updateLed(dt);

    /* 천장 조명 온/오프 전환 — nightK를 부드럽게 보간해 밤 분위기로 서서히 바뀐다 */
    const targetNight = lightsOn ? 0 : 1;
    const prevNight = nightK;
    nightK = damp(nightK, targetNight, 3.0, dt);
    if (Math.abs(nightK - targetNight) < 0.0008) nightK = targetNight;
    if (nightDirty || nightK !== prevNight) { applyNight(nightK); nightDirty = false; }

    /* 이동 — 화면 기준 2차원 보행 (앞뒤·좌우)
       시점을 돌린 만큼 이동 축도 같이 돌아가므로, 어느 시점에서든 ▲ 는 화면 안쪽으로,
       ▶ 는 화면 오른쪽으로 걸음을 뗀다. 복도 정면(θ=π/2)에서는 카펫 가운데(z≈0)를 따라 +X 로 똑바로 전진한다. */
    const axes = screenAxes();
    const pressing = !!(state.moveX || state.moveZ);
    const goingTo = state.targetX !== null || state.targetZ !== null;
    let wantVx = 0, wantVz = 0;
    if (pressing) {
      wantVx = (axes.fX * state.moveZ + axes.rX * state.moveX) * SPEED;
      wantVz = (axes.fZ * state.moveZ + axes.rZ * state.moveX) * SPEED;
    } else if (goingTo) {
      const tx = state.targetX === null ? state.x : state.targetX;
      const tz = state.targetZ === null ? state.z : state.targetZ;
      const ddx = tx - state.x, ddz = tz - state.z;
      const dist = Math.hypot(ddx, ddz);
      const stepNow = Math.hypot(state.vx, state.vz) * dt;
      if (dist <= Math.max(0.06, stepNow * 1.15)) {
        // 목표 지점 도착 (이번 프레임에 지나칠 거리면 그 자리에서 멈춘다)
        state.x = tx; state.z = tz; state.vx = 0; state.vz = 0;
        state.targetX = null; state.targetZ = null;
        const f = state.pendingFilm; state.pendingFilm = null;
        if (f) openFilm(f);
      } else {
        const sp = SPEED * Math.min(1, 0.35 + dist * 0.55);
        wantVx = (ddx / dist) * sp;
        wantVz = (ddz / dist) * sp;
      }
    }
    const accel = (pressing || goingTo) ? 9 : 11;
    state.vx = damp(state.vx, wantVx, accel, dt);
    state.vz = damp(state.vz, wantVz, accel, dt);
    if (Math.abs(state.vx) < 0.01) state.vx = 0;
    if (Math.abs(state.vz) < 0.01) state.vz = 0;
    state.x = clamp(state.x + state.vx * dt, X_MIN, X_MAX);
    state.z = clamp(state.z + state.vz * dt, Z_MIN, Z_MAX);

    const speedNorm = Math.min(1, Math.hypot(state.vx, state.vz) / SPEED);
    state.walkAmt = damp(state.walkAmt, speedNorm > 0.06 ? 1 : 0, 10, dt);
    if (speedNorm > 0.03) state.phase += dt * 8.2 * (0.55 + speedNorm * 0.55);
    else state.phase += dt * 0.0;

    /* 가까운 포스터 감지 + 자동 열림 — 영상 벽(z=-3.2) 쪽으로 다가갔을 때만 */
    let near = null, nearDist = 1e9;
    for (const id of posterOrder) {
      const p = posterById.get(id);
      if (!p) continue;
      const d = Math.abs(state.x - p.stationX);
      if (d <= NEAR_DIST && state.z <= NEAR_Z && d < nearDist) { near = id; nearDist = d; }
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
    if (state.nearFilm && !opts.isBlocked?.() && !state.suppress.has(state.nearFilm) && Math.abs(state.vx) < 0.45
        && facingVideoWall()) {   // 영상 벽 쪽을 보고 있을 때만 영상이 저절로 열리게
      if (state.dwellFilm === state.nearFilm) state.dwell += dt;
      else { state.dwellFilm = state.nearFilm; state.dwell = 0; }
      if (state.dwell > 0.55) { const id = state.nearFilm; state.dwell = 0; state.dwellFilm = null; openFilm(id); }
    } else if (Math.abs(state.vx) >= 0.45) {
      state.dwell = 0; state.dwellFilm = null;
    }

    /* 카메라 — 360° 시점 궤도(θ)에 맞춰 캐릭터 둘레를 부드럽게 돈다 */
    state.camX = damp(state.camX, state.x, 3.2, dt);
    state.camZ = damp(state.camZ, state.z, 3.0, dt);
    state.camOrbit = damp(state.camOrbit, state.camOrbitTarget, 3.4, dt);
    // 여러 번 돌아 각도 값이 커져도(2π 배수) 시점은 그대로 — 계산이 가볍도록 정리
    if (Math.abs(state.camOrbit - state.camOrbitTarget) < 1e-4 && Math.abs(state.camOrbit) > TAU * 2) {
      const k = Math.round(state.camOrbit / TAU) * TAU;
      state.camOrbit -= k; state.camOrbitTarget -= k;
    }
    // 사진 액자 벽으로 시점이 돌아가도 캐릭터는 화면 왼쪽에 남겨 두고, 액자가 복도 폭에 고르게 걸려 있어
    // 어느 위치에서든 가까운 액자가 함께 보인다.
    state.camFocus = damp(state.camFocus, state.camX, 2.4, dt);
    // 캐릭터 둘레를 도는 궤도에서 위치를 잡고, 시선은 벽 쪽으로 함께 돌린다.
    // 좌우(z) 걷기를 따라가되, 카메라가 벽을 뚫지 않도록 궤도는 벽 안쪽으로 제한한다.
    const rig = orbitRigAt(state.camOrbit, state.portrait);
    camPos.set(
      clamp(state.camFocus + rig.x, -HALF + 0.6, HALF - 0.6),   // 복도 끝 벽 안쪽
      rig.y + Math.sin(state.phase) * 0.012 * state.walkAmt,
      clamp(state.camZ + rig.z, CAM_Z_LIMIT[0], CAM_Z_LIMIT[1]),
    );
    camLook.set(
      state.camFocus + rig.lx,
      rig.ly,
      clamp(state.camZ + rig.lz, LOOK_Z_LIMIT[0], LOOK_Z_LIMIT[1]),
    );
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    /* 아바타 */
    if (avatarParts) {
      avatarRoot.position.set(state.x, 0, state.z);
      const p = avatarParts;
      const walking = Math.hypot(state.vx, state.vz) > 0.35;
      const nearPoster = state.nearFilm ? posterById.get(state.nearFilm) : null;
      let yawTarget;
      if (walking) {
        // 실제 2차원 이동 벡터(atan2(dx, dz))를 향해 부드럽게 회전:
        // 앞·뒤·옆모습이 걸음 방향에 맞춰 자연스럽게 바뀐다
        yawTarget = Math.atan2(state.vx, state.vz);
      } else if (nearPoster && facingVideoWall()) {
        // 액자 앞(관람 위치)에서는 미술관 벽(-Z)의 액자 쪽으로 몸을 틀어 감상하되,
        // 살짝 카메라 쪽으로 열어 옆모습이 자연스럽게 보이도록
        const toPoster = Math.atan2(nearPoster.x - state.x, (WALL_FRONT + 0.06) - state.z);
        const toCam = Math.atan2(camPos.x - state.x, camPos.z - state.z);
        yawTarget = angLerp(toPoster, toCam, 0.50);
      } else {
        // 서 있을 때는 카메라가 바라보는 쪽(화면 안쪽)을 함께 바라본다 —
        // 시점이 360° 어느 쪽으로 돌아가 있든 자연스러운 뒷모습이 된다.
        yawTarget = Math.atan2(camLook.x - camPos.x, camLook.z - camPos.z);
      }
      state.yaw = angLerp(state.yaw, yawTarget, 1 - Math.exp(-dt * 4.6));
      state.posterLook = damp(state.posterLook, (!walking && nearPoster) ? 1 : 0, 5, dt);

      // 빌보드: 캐릭터 평면은 항상 카메라를 수평으로 바라보고(얇아짐 방지),
      // 카메라가 바라보는 상대 각도(rel)로 4방향 텍스처를 고른다.
      const camAngle = Math.atan2(camPos.x - state.x, camPos.z - state.z);
      p.billboard.rotation.y = camAngle;
      const view = pickCharView(camAngle - state.yaw);

      // 걷기 프레임: 보행 위상에 맞춰 _w1(왼발 앞·오른팔 앞) ↔ _w2(오른발 앞·왼팔 앞)를 번갈아 보여주고,
      //   두 보폭 사이 짧은 구간만 차렷 자세(다리 모음)를 섞는다
      const spd = Math.hypot(state.vx, state.vz);
      let step = 0;
      if (spd > 0.22 && state.walkAmt > 0.25) {
        const ph = ((state.phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        if (ph >= Math.PI * 0.13 && ph < Math.PI * 0.87) step = 1;
        else if (ph >= Math.PI * 1.13 && ph < Math.PI * 1.87) step = 2;
      }
      setCharFrame(p, view, step);

      // 보행: 보폭을 벌릴 때(step) 살짝 내려앉고 다리 모을 때(차렷) 살짝 솟는 바운스 + 허리 축 좌우 스웨이
      const w = state.walkAmt;
      const sinp = Math.sin(state.phase);
      const stride = Math.abs(sinp);                       // 1 = 보폭 최대(_w1/_w2), 0 = 다리 모음
      const passing = Math.abs(Math.cos(state.phase));     // 1 = 다리 모음(차렷)
      p.bob.position.y = (0.010 + 0.044 * passing) * w + Math.sin(elapsed * 1.8) * 0.006;
      p.sway.rotation.z = sinp * 0.052 * w - (state.vx / SPEED) * 0.045;      // 좌우로 걸을 땐 몸을 살짝 숙임
      p.bob.rotation.z = (state.vz / SPEED) * 0.02;
      // 바닥 그림자: 보폭을 벌릴 때 퍼지고, 다리 모을 때 작아진다
      if (p.blob) {
        const pulse = 1 + 0.10 * w * stride;
        p.blob.scale.set(pulse, 1 + 0.06 * w * stride, 1);
        p.blob.material.opacity = 1 - 0.22 * w * stride;
      }
    }

    /* 포스터 하이라이트 + 호버 */
    updateJukebox(dt);
    if (pointer.inside && !pointer.down) {
      setNdc({ clientX: pointer.x, clientY: pointer.y });
      const artHover = pickArt();
      const h = pickPoster();
      state.hoverFilm = opts.isBlocked?.() ? null : h;
      state.hoverArt = opts.isBlocked?.() ? null : artHover;
      state.hoverLed = opts.isBlocked?.() ? false : pickLed();
      state.hoverJukebox = opts.isBlocked?.() ? false : pickJukebox();
      dom.style.cursor = (state.hoverFilm || state.hoverArt || state.hoverLed || state.hoverJukebox) ? 'pointer' : 'default';
    } else if (!pointer.inside) {
      state.hoverFilm = null;
      state.hoverArt = null;
      state.hoverLed = false;
      state.hoverJukebox = false;
    }
    // LED 전광판 — 마우스를 자리에 올리면 살짝 밝아진다
    matLedScreen.color.setScalar(damp(matLedScreen.color.r, state.hoverLed ? 1.12 : 1, 10, dt));
    // 반대편 벽 사진 액자 — 마우스를 올리면 은은하게 밝아진다
    for (const id of artOrder) {
      const e = artById.get(id);
      if (!e) continue;
      // 사진 비율에 맞춰 액자 안에서 찌그러지지 않게 맞춤(비율이 다른 사진도 자연스럽게)
      const map = e.imgMat.map;
      const im = map && map.image;
      if (im && e.fitFor !== im) {
        const iw = im.naturalWidth || im.width || 0;
        const ih = im.naturalHeight || im.height || 0;
        if (iw && ih) {
          e.fitFor = im;
          const ar = iw / ih, maxW = 1.26, maxH = 0.945;
          let w = maxW, h = maxW / ar;
          if (h > maxH) { h = maxH; w = maxH * ar; }
          e.img.scale.set(w / maxW, h / maxH, 1);
        }
      }
      const on = id === state.hoverArt;
      e.halo.material.opacity = damp(e.halo.material.opacity, (e.nightBase || 0) + (on ? 0.55 : 0), 8, dt);
      const baseScale = e.baseScale || 1;
      const sc = damp(e.grp.scale.x, baseScale * (on ? 1.03 : 1), 8, dt);
      e.grp.scale.setScalar(sc);
    }
    if (Math.abs(state.x - lastSpotX) > 1.2) { lastSpotX = state.x; syncSpotlights(); }
    for (const id of posterOrder) {
      const p = posterById.get(id);
      if (!p) continue;
      const active = id === state.nearFilm || id === state.hoverFilm;
      const target = (p.nightBase || 0) + (active ? (id === state.hoverFilm ? 0.6 : 0.4) : 0);
      const cur = p.halo.material.opacity;
      p.halo.material.opacity = damp(cur, target, 9, dt);
      const sc = damp(p.grp.scale.x, (p.baseScale || 1) * (active ? 1.035 : 1), 9, dt);
      p.grp.scale.setScalar(sc);
      /* 사진은 '걸어 둔 그대로' — 위아래로 흔들리면 작은 화면에서 사진 테두리가 계속 떨려 깜빡이는 것처럼 보인다. */
      p.grp.position.y = p.y ?? POSTER_Y;
      p.glow = damp(p.glow ?? 1, active ? 1.08 : 1, 8, dt);
      if (p.imgMat.color) p.imgMat.color.setScalar(p.glow * (p.dim ?? 1));
    }

    renderer.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);

  /* ────────────────────────── 공개 API ────────────────────────── */
  const api = {
    isReady: true,
    setProfile,
    /* 천장 조명 끄기/켜기 — false 면 야간 스포트라이트 모드 */
    setCeilingLights(on) { lightsOn = !!on; nightDirty = true; return lightsOn; },
    toggleLights() { lightsOn = !lightsOn; nightDirty = true; return lightsOn; },
    getCeilingLights() { return lightsOn; },
    syncPhotos,
    getArtImage(id) { return artDataUrls.get(id) || ''; },
    // 테스트·진단용: 화면 좌표(클라이언트 px)에서 무엇이 잡히는지
    pickAt(x, y) { setNdc({ clientX: x, clientY: y }); return { art: pickArt(), film: pickPoster(), led: pickLed(), jukebox: pickJukebox() }; },
    getArtScreen(id) {
      const e = artById.get(id);
      if (!e) return null;
      const v = new THREE.Vector3();
      e.img.getWorldPosition(v);
      v.project(camera);
      const r = dom.getBoundingClientRect();
      return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height, visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    },
    syncPosters,
    /* 진단용: 복도 액자(포스터)에 걸린 제목 — 제목 수정이 3D 명판까지 반영했는지 확인할 때 쓴다 */
    getPosterTitles() {
      return posterOrder.map((id) => {
        const p = posterById.get(id);
        return { id, title: (p && p.title) || '', dataTitle: (p && p.data && p.data.title) || '' };
      });
    },
    setWatched,
    setHold,
    setHold2D,
    suppressNear,
    walkToX,
    walkToPoint,
    stepScreen,
    screenAxes,
    /* 복도 끝 LED 전광판 (slang.json 연동) */
    refreshSlang: fetchSlang,
    getSlang() {
      return {
        updatedAt: ledState.updatedAt,
        source: ledState.source,
        items: ledState.items.map((it) => ({ word: it.word, meaning: it.meaning })),
        offset: Math.round(ledState.offset * 10) / 10,
        totalW: ledState.totalW,
      };
    },
    getLedScreen() {
      const v = new THREE.Vector3(ledGroup.position.x - 0.081, ledGroup.position.y, 0).project(camera);
      const r = dom.getBoundingClientRect();
      const x = Math.round(r.left + (v.x * 0.5 + 0.5) * r.width);
      const y = Math.round(r.top + (-v.y * 0.5 + 0.5) * r.height);
      return { x, y, visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1, ndcX: Math.round(v.x * 1000) / 1000, ndcY: Math.round(v.y * 1000) / 1000 };
    },
    getLedTexture() { return ledCanvas.toDataURL('image/png'); },
    /* 진단용: LED 간판·입구 현판 캔버스(교표가 그려졌는지 확인) */
    getLedSignTexture() { return ledSignCanvas.toDataURL('image/png'); },
    getWallPlaqueTexture() { return plaqueCanvas.toDataURL('image/png'); },
    /* 🎵 주크박스 — 재생 상태에 따라 네온·레코드·음표 애니메이션을 켜고 끈다 */
    setJukeboxPlaying(on) { jbPlaying = !!on; return jbPlaying; },
    getJukeboxState() { return { playing: jbPlaying, blend: Math.round(jbBlend * 1000) / 1000, hover: !!state.hoverJukebox }; },
    getJukeboxDebug() {
      const mats = { grille: jukebox3d.grilleMat, plate: jukebox3d.plateMat, outer: jukebox3d.neonOuterMat, inner: jukebox3d.neonInnerMat, halo: jukebox3d.haloMat };
      const out = {};
      for (const k of Object.keys(mats)) {
        const m = mats[k];
        out[k] = { type: m.type, color: m.color ? m.color.getHexString() : '', r: m.color ? Math.round(m.color.r * 1000) / 1000 : 0, map: !!m.map, mapOk: !!(m.map && m.map.image), opacity: m.opacity, visible: m.visible };
      }
      out.record = { visible: jukebox3d.record.visible, map: !!jukebox3d.record.material.map, rot: jukebox3d.record.rotation.z, col: jukebox3d.record.material.color.getHexString() };
      out.notes = jukebox3d.notes.map((s) => ({ op: Math.round(s.material.opacity * 100) / 100, col: s.material.color.getHexString(), map: !!s.material.map }));
      out.nightK = Math.round(nightK * 1000) / 1000;
      return out;
    },
    getJukeboxScreen() {
      const v = new THREE.Vector3(jukebox3d.x, 1.62, jukebox3d.frontZ + 0.06).project(camera);
      const r = dom.getBoundingClientRect();
      const x = Math.round(r.left + (v.x * 0.5 + 0.5) * r.width);
      const y = Math.round(r.top + (-v.y * 0.5 + 0.5) * r.height);
      return { x, y, visible: v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1, ndcX: Math.round(v.x * 1000) / 1000, ndcY: Math.round(v.y * 1000) / 1000 };
    },
    // 진단용: 전광판 화면 네 모서리의 화면 좌표(좌상·우상·좌하·우하)
    getLedRect() {
      const w = LED_W / 2, h = LED_H / 2, gx = ledGroup.position.x - 0.081, gy = ledGroup.position.y;
      const r = dom.getBoundingClientRect();
      return [[w, h], [-w, h], [-w, -h], [w, -h]].map(([dz, dy]) => {
        const v = new THREE.Vector3(gx, gy + dy, dz).project(camera);
        return [Math.round(r.left + (v.x * 0.5 + 0.5) * r.width), Math.round(r.top + (-v.y * 0.5 + 0.5) * r.height)];
      });
    },
    /* 시점(카메라 궤도) 제어 — 360° 연속(2π 주기)
       0 = 영상 포스터 벽, π/2 = 복도 정면(LED), π = 반대편 사진 액자 벽, 3π/2 = 뒤돌아 입구 쪽 */
    nudgeOrbit,
    toggleGallery,
    lookGallery,
    lookCorridor,
    getOrbit() {
      return {
        current: state.camOrbit,
        target: state.camOrbitTarget,
        angle: Math.round(wrapAngle(state.camOrbitTarget) * 1000) / 1000,
        gallery: isGalleryView(),
      };
    },
    setOrbit(v) {
      const next = nearestTurn(v, state.camOrbitTarget);
      const wasGallery = isGalleryView();
      state.camOrbitTarget = next;
      state.camOrbit = next;
      if (wasGallery !== isGalleryView()) opts.onViewChange?.(isGalleryView());
    },
    openNear() { if (state.nearFilm) openFilm(state.nearFilm); },
    resize,
    getStations() { const o = {}; for (const id of posterOrder) o[id] = posterById.get(id)?.stationX ?? 0; return o; },
    /* 진단용: 영상 액자 배치(행·크기·배지) — 다단 배치 검증에 쓴다 */
    getPosterLayout() {
      return posterOrder.map((id) => {
        const p = posterById.get(id);
        if (!p) return null;
        return {
          id, x: Math.round(p.x * 100) / 100, y: Math.round(p.grp.position.y * 100) / 100,
          row: p.row || 0, scale: Math.round((p.baseScale || 1) * 1000) / 1000,
          ribbon: !!p.ribbon.visible, circular: !!p.circBadge.visible,
          frameW: Math.round(2.0 * (p.baseScale || 1) * 100) / 100,
        };
      }).filter(Boolean);
    },
    getSpotlights() {
      return spotPool.map((s) => ({
        visible: !!s.sp.visible,
        x: Math.round(s.sp.position.x * 100) / 100,
        targetY: Math.round(s.sp.target.position.y * 100) / 100,
        intensity: s.sp.intensity,
      }));
    },
    getPosterScreen(id) {
      const p = posterById.get(id);
      if (!p) return null;
      const v = new THREE.Vector3(p.grp.position.x, p.grp.position.y, p.grp.position.z + 0.06).project(camera);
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
    getScreenPoint(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const r = dom.getBoundingClientRect();
      return { x: Math.round(r.left + (v.x * 0.5 + 0.5) * r.width), y: Math.round(r.top + (-v.y * 0.5 + 0.5) * r.height), ndcX: Math.round(v.x * 1000) / 1000, ndcY: Math.round(v.y * 1000) / 1000 };
    },
    getCamera() { return { pos: camera.position.toArray().map(v => Math.round(v * 100) / 100), rot: [camera.rotation.x, camera.rotation.y, camera.rotation.z].map(v => Math.round(v * 1000) / 1000), fov: camera.fov, aspect: Math.round(camera.aspect * 100) / 100 }; },
    getDebug() {
      return {
        x: Math.round(state.x * 1000) / 1000, z: Math.round(state.z * 1000) / 1000,
        vx: Math.round(state.vx * 100) / 100, vz: Math.round(state.vz * 100) / 100, camX: state.camX,
        moveX: state.moveX, moveZ: state.moveZ, nearFilm: state.nearFilm,
        camOrbit: Math.round(state.camOrbit * 1000) / 1000, camOrbitTarget: Math.round(state.camOrbitTarget * 1000) / 1000,
        hoverArt: state.hoverArt, hoverLed: state.hoverLed, hoverJukebox: state.hoverJukebox,
        jukebox: { playing: jbPlaying, blend: Math.round(jbBlend * 1000) / 1000 },
        led: { source: ledState.source, updatedAt: ledState.updatedAt, count: ledState.items.length,
          offset: Math.round(ledState.offset * 10) / 10, totalW: ledState.totalW },
        camPos: { x: Math.round(camPos.x * 100) / 100, y: Math.round(camPos.y * 100) / 100, z: Math.round(camPos.z * 100) / 100 },
        lightsOn, nightK: Math.round(nightK * 1000) / 1000,
        posters: posterOrder.map(id => ({ id, x: posterById.get(id)?.x, stationX: posterById.get(id)?.stationX, texLoaded: posterById.get(id)?.texLoaded })),
        drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        webgl: !!renderer.getContext(), gender: avatarGender, contextLostCount,
        yaw: state.yaw, posterLook: state.posterLook, walkAmt: state.walkAmt, view: avatarParts?.view || '',
        step: avatarParts?.step || 0,
        badgeVisible: !!avatarParts?.badge?.visible,
        backTagVisible: !!avatarParts?.backTag?.visible,
        art: artOrder.map((id) => {
          const e = artById.get(id);
          return { id, title: e?.title || '', x: Math.round((e?.x || 0) * 100) / 100,
            y: Math.round((e?.y || 0) * 100) / 100, row: e?.row || 0,
            scale: Math.round((e?.baseScale || 1) * 1000) / 1000 };
        }),
        frame: (() => { const m = avatarParts?.mat?.map; const s = m && m.image && (m.image.currentSrc || m.image.src); return s ? String(s).split('/').pop() : ''; })(),
        walkTextures: Object.fromEntries(CHAR_VIEWS.map(v => [v, !!walkFrameTex(avatarGender === '남' ? 'boy' : 'girl', v, 1)])),
      };
    },
    teleport(x, z) {
      state.x = clamp(x, X_MIN, X_MAX);
      state.z = z === undefined || z === null ? state.z : clamp(z, Z_MIN, Z_MAX);
      state.targetX = null; state.targetZ = null;
      state.camX = state.x; state.camZ = state.z; state.camFocus = state.x;
      state.vx = 0; state.vz = 0; state.moveX = 0; state.moveZ = 0; state.suppress.clear();
    },
    // 복도 처음(입구)으로: 위치·카메라·시선·걸음 상태를 초기값으로 되돌린다 (카펫 한가운데 z=0)
    resetToStart() {
      state.x = START_X;
      state.z = 0;
      state.targetX = null;
      state.targetZ = null;
      state.camX = START_X;
      state.camZ = 0;
      state.camFocus = START_X;
      state.camOrbit = START_ORBIT;
      state.camOrbitTarget = START_ORBIT;
      opts.onViewChange?.(false);
      state.vx = 0; state.vz = 0;
      state.moveX = 0; state.moveZ = 0;
      state.phase = 0;
      state.walkAmt = 0;
      state.yaw = IDLE_YAW;
      state.posterLook = 0;
      state.nearFilm = null;
      state.hoverFilm = null;
      state.dwell = 0;
      state.dwellFilm = null;
      state.pendingFilm = null;
      state.suppress.clear();
      if (avatarRoot) avatarRoot.position.set(state.x, 0, state.z);
      if (avatarParts) avatarParts.step = -1;   // 다음 프레임에 차렷 자세로 다시 계산
    },
    dispose() {
      cancelAnimationFrame(raf);
      clearInterval(slangTimer);
      ro.disconnect();
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    },
  };
  return api;
}
