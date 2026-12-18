/* 만천초 교육시청 & 갤러리 — UI · 영상 시청 · 관리자 · Drive 연동 */
import { createAcademyScene } from './scene3d.js?v=20261218f';

const $ = (id) => document.getElementById(id);

const SIGN_BASE = 'https://hong3256.github.io/mancheon-edu/';
const ADMIN_PIN = '0629';
/* 만천초 회람서명 서버 — 활성 회람(campaigns) 목록을 읽어 영상별로 연결합니다. */
const EDU_STATE_URL = 'https://script.google.com/macros/s/AKfycbzgyQ32KQyvOWgZIvQU6A4zqNWlhu_2AD37rhFj8TH9HoVIkPWtvcVnuYZK_Hfci5ubCw/exec?action=state';

/* Apps Script 웹앱 /exec 주소를 여기에 넣으면 Google Drive 'mancheonedu' 폴더의
   영상들이 3D 복도에 자동으로 추가 전시됩니다. (관리자 화면에서 입력한 주소가 우선) */
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzq_N3kIVRN9MCp56nHYLeT4msGKdzRR55LG65oEXFxu1AN3x-nvRsNkYoUmUe7OD5ukQ/exec';
const SCRIPT_URL_KEY = 'mancheon-academy-script-url';
/* 이름·직군·성별은 저장하지 않는다(접속·새로고침마다 이름 입력부터 시작).
   아래 두 키는 예전 버전이 기기에 남긴 값을 한 번 지우는 데만 쓴다.
   시청 완료 기록은 이 컴퓨터(localStorage)에 이름별로 누적 저장한다: { [이름]: { [영상id]: true } } */
const PROFILE_KEY = 'mancheon-academy-profile-v1';
const WATCHED_KEY = 'mancheon-academy-watched-v1';
const WATCHED_BY_NAME_KEY = 'mancheon-academy-watched-by-name-v1';
const HIDDEN_KEY = 'mancheon-academy-hidden-v1';   // 관리자가 이 기기에서 숨긴 기본 내장 영상
const TITLE_KEY = 'mancheon-academy-title-overrides-v1';  // 관리자가 바꾼 기본 내장 영상 제목
const ORDER_KEY = 'mancheon-academy-order-v1';            // 이 기기에 저장한 전시 순서(영상)
const PHOTO_ORDER_KEY = 'mancheon-academy-photo-order-v1'; // 이 기기에 저장한 사진 순서
const CAMPAIGN_KEY = 'mancheon-academy-campaigns-v1';
/* 기본 내장 영상의 기본 회람 연결 (관리자가 바꾼 선택값이 항상 우선) */
const DEFAULT_CAMPAIGN = { committee: '2026-safety-01' };
const MAX_FILMS = 48;

const BASE_VIDEOS = [
  { id: 'winter', title: '겨울철 안전보건', tag: '안전보건', src: './winter.mp4', poster: './thumbs/winter.jpg', posterFallback: './winter.jpg', length: '1분 25초', base: true, fileName: '만천주무관_겨울철_안전보건.mp4' },
  { id: 'committee', title: '산업안전보건위원회 결과', tag: '안전보건', src: './committee.mp4', poster: './thumbs/committee.jpg', posterFallback: './committee.jpg', length: '1분 29초', base: true, fileName: '만천주무관_제4회_산업안전보건위원회_하준_공람안내.mp4' },
  { id: 'budget', title: '학교회계 예산 편성 및 집행 유의사항', tag: '학교회계', src: './budget.mp4', poster: './thumbs/budget.jpg', posterFallback: './budget.jpg', length: '1분 55초', base: true, fileName: '학교회계_예산_편성_및_집행_유의사항_차분한_나레이션.mp4' },
];

/* 기본 3편과 겹치는 Drive 파일(파일명·제목)을 걸러내기 위한 정규화 키 */
function normKey(s) {
  return String(s || '').toLowerCase()
    .replace(/\.[a-z0-9]+$/, '')
    .replace(/[\s_\-()[\]·.]+/g, '');
}
const BASE_KEYS = new Set();
for (const b of BASE_VIDEOS) {
  BASE_KEYS.add(normKey(b.fileName));
  BASE_KEYS.add(normKey(b.title));
}

/* 관리자가 바꾼 기본 내장 영상 제목 — 이 기기에 저장(localStorage). 기본 제목으로 되돌리면 항목을 지운다.
   Drive 영상 제목은 Apps Script(adminRenameVideo)가 Drive 설명에 저장하므로 모든 교직원 화면에 함께 반영된다. */
let titleOverrides = {};
try {
  const t = JSON.parse(localStorage.getItem(TITLE_KEY) || '{}');
  if (t && typeof t === 'object' && !Array.isArray(t)) titleOverrides = t;
} catch (e) { /* ignore */ }
function persistTitleOverrides() {
  try { localStorage.setItem(TITLE_KEY, JSON.stringify(titleOverrides)); } catch (e) { /* ignore */ }
}

/* 이 기기에 저장한 전시 순서 — Drive 영상·사진은 서버(adminReorder)가 정본이고,
   기본 내장 영상처럼 서버에 없는 항목까지 포함한 화면 순서는 이 기기에 함께 저장한다. */
function loadOrderIds(key) {
  try {
    const a = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x) : [];
  } catch (e) { return []; }
}
function saveOrderIds(key, ids) {
  try { localStorage.setItem(key, JSON.stringify(ids)); } catch (e) { /* ignore */ }
}
/** 저장된 순서를 현재 영상 목록에 적용 (없는 항목은 뒤에 기존 순서대로) */
function applySavedVideoOrder() {
  const saved = loadOrderIds(ORDER_KEY).filter((id) => videos.has(id));
  if (!saved.length) return;
  const rest = order.filter((id) => !saved.includes(id));
  order.length = 0;
  for (const id of saved) order.push(id);
  for (const id of rest) order.push(id);
}
/** 저장된 순서를 현재 사진 목록에 적용 */
function applySavedPhotoOrder() {
  if (!photos.length) return;
  const saved = loadOrderIds(PHOTO_ORDER_KEY).filter((id) => photos.some((p) => p.id === id));
  if (!saved.length) return;
  const byId = new Map(photos.map((p) => [p.id, p]));
  const out = saved.map((id) => byId.get(id));
  for (const p of photos) if (!saved.includes(p.id)) out.push(p);
  photos.length = 0;
  for (const p of out) photos.push(p);
}
/** 기본 내장 영상 사본 — 관리자가 바꾼 제목이 있으면 그 제목으로 */
function baseFilm(b) {
  const t = String(titleOverrides[b.id] || '').replace(/\s+/g, ' ').trim();
  return t ? { ...b, title: t } : { ...b };
}

/* ───────────── 상태 ───────────── */
const videos = new Map();
const order = [];
for (const b of BASE_VIDEOS) { videos.set(b.id, baseFilm(b)); order.push(b.id); }
applySavedVideoOrder();

/* 이 기기에서 숨긴 기본 영상 (관리자 화면에서 복구 가능) */
let hiddenBase = new Set();
try {
  const h = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]');
  if (Array.isArray(h)) hiddenBase = new Set(h.filter((id) => BASE_VIDEOS.some((b) => b.id === id)));
} catch (e) { /* ignore */ }
function persistHiddenBase() {
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hiddenBase])); } catch (e) { /* ignore */ }
}
for (const id of hiddenBase) {
  const i = order.indexOf(id);
  if (i >= 0) order.splice(i, 1);
  videos.delete(id);
}

/* 공용 PC에서 여러 사람이 번갈아 쓰므로 접속할 때마다(새로고침 포함) 이름을 새로 입력받는다.
   이름·성별·직군은 페이지 메모리 안에만 두고 저장하지 않는다.
   시청 완료 기록은 이 컴퓨터의 localStorage에 이름별로 누적 저장해, 같은 이름으로 다시 들어오면 이어서 보인다.
   예전 버전이 localStorage/sessionStorage에 남긴 이름·시청 기록 값은 여기서 한 번 정리한다. */
try { localStorage.removeItem(PROFILE_KEY); localStorage.removeItem(WATCHED_KEY); } catch (e) { /* ignore */ }
try { sessionStorage.removeItem(PROFILE_KEY); sessionStorage.removeItem(WATCHED_KEY); } catch (e) { /* ignore */ }

const state = { profile: { name: '', job: '행정직', gender: '여' } };

/* 이름별 시청 완료 기록 맵 (localStorage에 누적) */
let watchedByName = {};
try {
  const w = JSON.parse(localStorage.getItem(WATCHED_BY_NAME_KEY) || '{}');
  if (w && typeof w === 'object' && !Array.isArray(w)) watchedByName = w;
} catch (e) { /* ignore */ }

let watched = {};
function watcherKey() { return (state.profile.name || '').trim(); }
function watchedForName(name) {
  const k = String(name || '').trim();
  const rec = k && watchedByName[k];
  const out = {};
  if (rec && typeof rec === 'object' && !Array.isArray(rec)) {
    for (const id of Object.keys(rec)) if (rec[id]) out[id] = true;
  }
  return out;
}

/* 기본 내장 영상(및 이 기기 전용 설정)의 영상 id → 연결할 회람 id ('' 이면 연결 안 함) */
let campaignOverrides = {};
try {
  const c = JSON.parse(localStorage.getItem(CAMPAIGN_KEY) || '{}');
  if (c && typeof c === 'object' && !Array.isArray(c)) campaignOverrides = c;
} catch (e) { /* ignore */ }
function persistCampaignOverrides() {
  try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(campaignOverrides)); } catch (e) { /* ignore */ }
}

/* 만천초 회람서명 서버에서 읽어 온 회람 목록 */
let eduCampaigns = [];
let eduCampaignsLoaded = false;
let eduCampaignsError = '';
function findEduCampaign(id) {
  const k = String(id || '');
  if (!k) return null;
  return eduCampaigns.find((c) => String(c.campaignId) === k) || null;
}
function campaignShortTitle(id) {
  const c = findEduCampaign(id);
  if (!c) return String(id || '');
  return c.title || c.material || String(id || '');
}
/* 이 영상에 연결된 회람 id (연결 안 함이면 '') */
function getFilmCampaign(id) {
  const f = videos.get(id);
  if (!f) return '';
  if (f.base) {
    if (Object.prototype.hasOwnProperty.call(campaignOverrides, id)) return String(campaignOverrides[id] || '');
    return String(DEFAULT_CAMPAIGN[id] || '');
  }
  return String(f.campaignId || '');
}
function campaignChoices(selectedId) {
  const sel = String(selectedId || '');
  const active = eduCampaigns.filter((c) => c && c.campaignId && (c.active !== false || String(c.campaignId) === sel));
  const out = [{ id: '', label: '연결 안 함 (단순 시청)' }];
  for (const c of active) {
    const mat = String(c.material || '');
    const label = (c.title || c.campaignId)
      + (mat ? ' — ' + (mat.length > 26 ? mat.slice(0, 25) + '…' : mat) : '')
      + (c.active === false ? ' (마감)' : '');
    out.push({ id: String(c.campaignId), label });
  }
  if (sel && !out.some((o) => o.id === sel)) out.push({ id: sel, label: sel + ' (연결됨 · 목록에 없음)' });
  return out;
}

let scene = null;
let sceneReadyResolve;
const sceneReady = new Promise((res) => { sceneReadyResolve = res; });
let entered = false;
let entryOpen = false;
let nearFilm = null;
let adminUnlocked = false;
let serverVideoCount = 0;

let currentFilm = null;
let lastOpenedFilm = null;
let embedMode = false;
let redirectTimer = null;
let redirecting = false;

/* ───────────── DOM ───────────── */
const entryOverlay = $('entryOverlay');
const entryForm = $('entryForm');
const entryName = $('entryName');
const entrySubmit = $('entrySubmit');
const entryNote = $('entryNote');
const entryError = $('entryError');
const watchDialog = $('watch');
const adminDialog = $('admin');
const video = $('video');
const embed = $('embed');
const embedWrap = $('embedWrap');
const watchSign = $('watchSign');
const chipsEl = $('chips');
const badge = $('badge');
const nearTip = $('nearTip');

/* ───────────── 저장 ───────────── */
/* 이름·직군·성별은 저장하지 않는다 — 새로고침하면 이름 입력부터 다시 시작한다. */
function saveProfile() { /* 저장하지 않음 */ }
/* 시청 완료 기록은 이 컴퓨터의 localStorage에 이름별로 누적 저장한다. */
function persistWatched() {
  const k = watcherKey();
  if (!k) return;
  watchedByName[k] = { ...watched };
  try { localStorage.setItem(WATCHED_BY_NAME_KEY, JSON.stringify(watchedByName)); } catch (e) { /* ignore */ }
}

/* ───────────── 기본 포스터(Drive 영상용) ───────────── */
function defaultPoster(title, tag) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 360;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 640, 360);
  grd.addColorStop(0, '#1f4d40'); grd.addColorStop(1, '#3b7c65');
  g.fillStyle = grd; g.fillRect(0, 0, 640, 360);
  g.fillStyle = 'rgba(255,255,255,.06)';
  g.beginPath(); g.arc(560, 40, 150, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(70, 330, 110, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(217,181,108,.9)';
  g.fillRect(36, 36, 8, 40);
  g.fillStyle = '#e9f2e8';
  g.font = '700 22px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText(tag || 'Google Drive', 58, 66);
  // play badge
  g.fillStyle = 'rgba(255,255,255,.94)';
  g.beginPath(); g.arc(320, 150, 42, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1f5b48';
  g.beginPath(); g.moveTo(307, 128); g.lineTo(345, 150); g.lineTo(307, 172); g.closePath(); g.fill();
  // title (2 lines)
  g.fillStyle = '#fdf9ee';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 34;
  g.font = `800 ${size}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`;
  const words = String(title || '교육영상').split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (g.measureText((cur ? cur + ' ' : '') + w).width > 560 && cur) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  while (lines.length > 1 && g.measureText(lines[0]).width > 560) { size -= 2; g.font = `800 ${size}px "Malgun Gothic","Apple SD Gothic Neo",sans-serif`; }
  lines.slice(0, 2).forEach((ln, i) => g.fillText(ln.length > 22 ? ln.slice(0, 21) + '…' : ln, 320, 240 + i * 44));
  g.fillStyle = 'rgba(233,242,232,.75)';
  g.font = '700 18px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  g.fillText('만천초등학교 · Google Drive', 320, 334);
  return c.toDataURL('image/jpeg', 0.86);
}

/* ───────────── 화면 갱신 ───────────── */
function refreshScenePosters() {
  if (!scene) return;
  scene.syncPosters(order.map((id) => {
    const f = videos.get(id);
    return {
      id: f.id, title: f.title, tag: f.tag, length: f.length || '',
      poster: f.poster, posterFallback: f.posterFallback || '',
      watched: !!watched[f.id], hasCircular: !!getFilmCampaign(f.id),
    };
  }));
}
function updateChipsNav() {
  const prevBtn = $('chipsPrev'), nextBtn = $('chipsNext');
  if (!prevBtn || !nextBtn || !chipsEl) return;
  const overflow = chipsEl.scrollWidth > chipsEl.clientWidth + 4;
  prevBtn.hidden = !overflow;
  nextBtn.hidden = !overflow;
  if (overflow) {
    prevBtn.disabled = chipsEl.scrollLeft <= 2;
    nextBtn.disabled = chipsEl.scrollLeft + chipsEl.clientWidth >= chipsEl.scrollWidth - 2;
  }
}
function renderChips() {
  chipsEl.replaceChildren();
  for (const id of order) {
    const f = videos.get(id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'film-chip' + (watched[id] ? ' done' : '');
    b.dataset.chip = id;
    const dot = document.createElement('span');
    dot.className = 'dot';
    b.append(dot);
    if (getFilmCampaign(id)) {
      const circ = document.createElement('span');
      circ.className = 'circ-tag';
      circ.textContent = '[회람]';
      b.append(circ);
    }
    b.append(document.createTextNode((watched[id] ? '✓ ' : '') + f.title));
    b.addEventListener('click', () => openFilm(id));
    chipsEl.append(b);
  }
  requestAnimationFrame(updateChipsNav);
}
if (chipsEl) chipsEl.addEventListener('scroll', updateChipsNav, { passive: true });
window.addEventListener('resize', updateChipsNav);
$('chipsPrev')?.addEventListener('click', () => chipsEl?.scrollBy({ left: -240, behavior: 'smooth' }));
$('chipsNext')?.addEventListener('click', () => chipsEl?.scrollBy({ left: 240, behavior: 'smooth' }));
function updateBadge() {
  const done = order.filter((id) => watched[id]).length;
  badge.textContent = `${order.length}편 중 ${done}편 시청`;
}
function refreshAll() {
  refreshScenePosters();
  renderChips();
  updateBadge();
  if (adminUnlocked) renderAdminList();
}
function updateUserUI() {
  const name = (state.profile.name || '').trim();
  $('userChip').hidden = !name;
  $('renameBtn').hidden = !name;
  $('userNameLabel').textContent = name;
  updateSignShortcut();
}
function updateSignShortcut() {
  const name = (state.profile.name || '').trim();
  const act = eduCampaigns.find((c) => c.active !== false) || null;
  const q = [];
  if (act && act.campaignId) q.push('c=' + encodeURIComponent(act.campaignId));
  if (name) q.push('name=' + encodeURIComponent(name));
  $('signShortcut').href = SIGN_BASE + (q.length ? '?' + q.join('&') : '');
}
function updateNearHint() {
  if (!nearFilm || !entered || watchDialog.open || adminDialog.open || entryOpen || jukeboxDialog.open) { nearTip.hidden = true; return; }
  const f = videos.get(nearFilm);
  if (!f) { nearTip.hidden = true; return; }
  nearTip.hidden = false;
  nearTip.textContent = '🎬 ' + f.title + ' — 포스터를 클릭하거나 Enter를 눌러 시청';
}

/* ───────────── 입장 / 이름 ───────────── */
function setOption(containerId, attr, value) {
  document.querySelectorAll(`#${containerId} button`).forEach((b) => {
    b.setAttribute('aria-pressed', String(b.getAttribute(attr) === value));
  });
}
function selectedOption(containerId, attr) {
  const b = document.querySelector(`#${containerId} button[aria-pressed="true"]`);
  return b ? b.getAttribute(attr) : '';
}
function openEntry(edit) {
  entryOpen = true;
  entryName.value = state.profile.name || '';
  setOption('jobChips', 'data-job', state.profile.job || '행정직');
  setOption('genderChips', 'data-gender', state.profile.gender || '여');
  entryError.hidden = true;
  entrySubmit.textContent = edit ? '적용하고 입장하기' : '교육원 입장하기 →';
  entryOverlay.hidden = false;
  if (scene) scene.setHold(0);
  setTimeout(() => { entryName.focus(); entryName.select(); }, 60);
  updateNearHint();
}
document.querySelectorAll('#jobChips button').forEach((b) => b.addEventListener('click', () => setOption('jobChips', 'data-job', b.dataset.job)));
document.querySelectorAll('#genderChips button').forEach((b) => b.addEventListener('click', () => setOption('genderChips', 'data-gender', b.dataset.gender)));
$('renameBtn').addEventListener('click', () => openEntry(true));

entryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = entryName.value.trim().replace(/\s+/g, ' ').slice(0, 12);
  if (!name) {
    entryError.hidden = false;
    entryName.focus();
    return;
  }
  entryError.hidden = true;
  state.profile = {
    name,
    job: selectedOption('jobChips', 'data-job') || '행정직',
    gender: selectedOption('genderChips', 'data-gender') || '여',
  };
  saveProfile();
  entryOpen = false;
  entered = true;
  entryOverlay.hidden = true;
  /* 이 이름으로 이 컴퓨터에 누적된 시청 기록을 불러온다 (처음 보는 이름이면 0편) */
  watched = watchedForName(name);
  refreshScenePosters();
  updateBadge();
  renderChips();
  if (adminUnlocked) renderAdminList();
  await sceneReady;
  if (scene) {
    order.forEach((id) => scene.setWatched(id, !!watched[id]));
    scene.setProfile(state.profile);
  }
  updateUserUI();
  updateNearHint();
});

/* ───────────── 영상 시청 ───────────── */
function driveStreamUrl(id) {
  return 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(id);
}

let coverage = new Set();
let coverageStart = null;
let prevTime = 0;
let prevWall = 0;

function updateProgressBar() {
  const fill = $('progressFill');
  if (!fill) return;
  let pct = 0;
  if (embedMode) pct = 100;
  else if (Number.isFinite(video.duration) && video.duration > 0) {
    pct = Math.min(100, Math.round((coverage.size / video.duration) * 100));
  }
  fill.style.width = pct + '%';
}

function trackCoverage() {
  if (!currentFilm || video.seeking || !Number.isFinite(video.duration) || (video.paused && !video.ended)) return;
  const now = video.currentTime, wall = performance.now();
  if (prevWall && now >= prevTime && now - prevTime <= Math.max(0.75, ((wall - prevWall) / 1000) * video.playbackRate + 0.35)) {
    if (coverageStart === null) coverageStart = prevTime;
    for (let i = Math.ceil(coverageStart); i + 1 <= now; i++) coverage.add(i);
    if (coverageStart < 1 && now >= 1) coverage.add(0);
    coverageStart = Math.max(coverageStart, Math.floor(now));
  } else {
    coverageStart = now;
  }
  prevTime = now; prevWall = wall;
  updateProgressBar();
}
video.addEventListener('timeupdate', trackCoverage);
video.addEventListener('seeking', () => { coverageStart = null; prevWall = 0; });
video.addEventListener('play', () => { prevTime = video.currentTime; prevWall = performance.now(); coverageStart = prevTime; });
video.addEventListener('pause', () => { prevWall = 0; });

video.addEventListener('error', () => {
  if (!currentFilm) return;
  const f = videos.get(currentFilm);
  if (f && f.driveId && !embedMode) { toEmbed(f); return; }
  $('watchStatus').textContent = '영상을 불러오지 못했어요. 잠시 후 다시 눌러 주세요.';
});

video.addEventListener('ended', () => {
  trackCoverage();
  if (!currentFilm) return;
  const f = videos.get(currentFilm);
  const d = video.duration;
  const enough = Number.isFinite(d) && d > 0 && coverage.size >= Math.floor(d * 0.95);
  if (enough || watched[currentFilm]) completeWatch(currentFilm);
  else $('watchStatus').textContent = '건너뛴 부분이 있어 시청 완료로 기록되지 않았어요. 처음부터 끝까지 재생해 주세요.';
});

function signUrlFor(campaignId) {
  const q = [];
  if (campaignId) q.push('c=' + encodeURIComponent(campaignId));
  const name = (state.profile.name || '').trim();
  if (name) q.push('name=' + encodeURIComponent(name));
  return SIGN_BASE + (q.length ? '?' + q.join('&') : '');
}

function completeWatch(id) {
  if (!id) return;
  watched[id] = true;
  persistWatched();
  updateBadge();
  renderChips();
  if (scene) scene.setWatched(id, true);
  if (adminUnlocked) renderAdminList();
  const card = $('watchCard');
  card.classList.add('complete');
  $('watchReset').hidden = false;
  updateProgressBar();
  clearTimeout(redirectTimer); redirectTimer = null;
  const cid = getFilmCampaign(id);
  if (cid) {
    const label = campaignShortTitle(cid);
    $('watchStatus').textContent = '시청 완료! 「' + label + '」 회람서명 화면으로 이동합니다…';
    watchSign.hidden = false;
    watchSign.disabled = false;
    watchSign.textContent = '✍️ ' + label + ' 회람서명 하러 가기';
    redirectTimer = setTimeout(() => goSign(cid), 1500);
  } else {
    // 회람과 연결되지 않은 영상: 시청 완료만 표시하고 회람서명으로 넘어가지 않음
    $('watchStatus').textContent = '시청 완료! 이 영상은 회람서명과 연결되어 있지 않습니다.';
    watchSign.hidden = true;
    watchSign.disabled = true;
    watchSign.textContent = '✍️ 만천초 회람서명 하러 가기';
  }
}

/* ───────────── 시청 기록 초기화 ─────────────
   한 번 시청 완료한 영상도 처음부터 다시 볼 수 있게 기록을 지운다.
   - resetWatched(id): 영상 한 편
   - resetAllWatched(): 이 이름으로 이 컴퓨터에 누적된 모든 시청 완료 기록 */
function resetWatched(id) {
  if (!id || !watched[id]) return false;
  delete watched[id];
  persistWatched();
  updateBadge();
  renderChips();
  if (scene) scene.setWatched(id, false);
  if (adminUnlocked) renderAdminList();
  return true;
}

function resetAllWatched(silent) {
  const ids = Object.keys(watched);
  if (ids.length === 0) return 0;
  const nm = watcherKey();
  if (!silent && !confirm('모든 영상의 시청 완료 기록을 초기화할까요?\n(이 컴퓨터에 저장된 ' + (nm ? '「' + nm + '」 님의 ' : '') + '시청 기록만 지워집니다.)')) return 0;
  watched = {};
  persistWatched();
  updateBadge();
  renderChips();
  if (scene) order.forEach((id) => scene.setWatched(id, false));
  if (adminUnlocked) renderAdminList();
  return ids.length;
}

let badgeFlashTimer = 0;
function flashBadge(msg) {
  if (!badge) return;
  badge.textContent = msg;
  clearTimeout(badgeFlashTimer);
  badgeFlashTimer = setTimeout(() => { updateBadge(); }, 2800);
}

function goSign(campaignId) {
  if (redirecting) return;
  redirecting = true;
  window.location.href = signUrlFor(campaignId || '');
}
window.addEventListener('pageshow', (e) => { if (e.persisted) redirecting = false; });

function toEmbed(film) {
  embedMode = true;
  video.pause();
  video.removeAttribute('src');
  try { video.load(); } catch (e) { /* ignore */ }
  video.hidden = true;
  embedWrap.hidden = false;
  document.querySelector('#watch .video-wrap')?.classList.add('is-drive-embed');
  embed.src = 'https://drive.google.com/file/d/' + encodeURIComponent(film.driveId) + '/preview';
  const openEl = $('watchDriveOpen');
  if (openEl) {
    openEl.href = 'https://drive.google.com/file/d/' + encodeURIComponent(film.driveId) + '/view';
    openEl.hidden = false;
  }
  $('watchStatus').textContent = 'Google Drive 플레이어로 재생합니다. 시청을 마치면 아래 버튼을 눌러 주세요.';
  watchSign.hidden = false;
  watchSign.disabled = false;
  const embedCid = getFilmCampaign(film.id);
  watchSign.textContent = embedCid
    ? ('✍️ 시청 완료 · ' + campaignShortTitle(embedCid) + ' 회람서명 하러 가기')
    : '✅ 시청 완료로 표시';
  updateProgressBar();
}

function openFilm(id) {
  const film = videos.get(id);
  if (!film) return;
  if (watchDialog.open) return;
  currentFilm = id;
  lastOpenedFilm = id;
  nearFilm = nearFilm === id ? id : nearFilm;
  if (scene) { scene.setHold(0); scene.lookCorridor(); }
  // 교육영상 모달이 열리면 주크박스 음악은 자동으로 일시정지 (소리 겹침 방지)
  jukeboxPauseForVideo();
  clearTimeout(redirectTimer); redirectTimer = null;
  coverage = new Set(); coverageStart = null; prevTime = 0; prevWall = 0;
  embedMode = false;

  $('watchTag').textContent = film.tag || '교육영상';
  $('filmTitle').textContent = film.title;
  $('watchMeta').textContent = [film.length, film.youtubeId ? 'YouTube 영상' : (film.driveId ? 'Google Drive 영상' : '')].filter(Boolean).join(' · ');
  $('watchCard').classList.remove('complete');
  $('watchReset').hidden = !watched[film.id];
  watchSign.hidden = true;
  watchSign.disabled = false;
  watchSign.textContent = '✍️ 만천초 회람서명 하러 가기';
  embedWrap.hidden = true;
  embed.removeAttribute('src');
  document.querySelector('#watch .video-wrap')?.classList.remove('is-drive-embed');
  if ($('watchDriveOpen')) $('watchDriveOpen').hidden = true;
  video.hidden = false;
  $('progressFill').style.width = '0%';
  const filmCid = getFilmCampaign(film.id);
  if (filmCid) {
    const label = campaignShortTitle(filmCid);
    $('watchStatus').textContent = (watched[film.id] ? '이미 시청을 마친 영상입니다. ' : '')
      + '끝까지 재생하면 시청 완료로 기록되고 「' + label + '」 회람서명 화면으로 이동합니다.';
  } else {
    $('watchStatus').textContent = (watched[film.id] ? '이미 시청을 마친 영상입니다. ' : '')
      + '끝까지 재생하면 시청 완료로 기록됩니다. (회람서명과 연결되지 않은 영상입니다.)';
  }

  const src = film.src || (film.driveId ? driveStreamUrl(film.driveId) : '');
  if (!src) { $('watchStatus').textContent = '영상 주소를 찾지 못했어요.'; return; }
  video.src = src;
  if (film.poster) video.poster = film.poster; else video.removeAttribute('poster');

  nearTip.hidden = true;
  if (!watchDialog.open) watchDialog.showModal();
  if (film.youtubeId) { toYoutube(film); return; }
  video.play().catch(() => { /* 자동재생이 막히면 사용자가 재생 버튼을 누름 */ });
}

/* ───────────── 유튜브 영상 재생 ─────────────
   <video> 대신 유튜브 임베드(enablejsapi=1)를 띄우고, IFrame Player API 의 메시지로
   재생 끝(playerState 0)을 감지해 시청 완료로 기록한다. 감지가 안 되는 환경에서는
   '✅ 시청 완료로 표시' 버튼을 누르면 된다. */
let ytListenTimer = 0;
function ytPost(obj) {
  try {
    if (embed.contentWindow) embed.contentWindow.postMessage(JSON.stringify(obj), '*');
  } catch (e) { /* 무시 */ }
}
function startYoutubeListen() {
  clearInterval(ytListenTimer);
  let tries = 0;
  const tick = () => {
    if (!embedMode || !currentFilm) { clearInterval(ytListenTimer); ytListenTimer = 0; return; }
    const f = videos.get(currentFilm);
    if (!f || !f.youtubeId) { clearInterval(ytListenTimer); ytListenTimer = 0; return; }
    ytPost({ event: 'listening', id: 1, channel: 'widget' });
    if (++tries > 30) { clearInterval(ytListenTimer); ytListenTimer = 0; }
  };
  tick();
  ytListenTimer = setInterval(tick, 1000);
}
function onYoutubeEnded() {
  if (!embedMode) return;
  const id = currentFilm || lastOpenedFilm;
  if (!id) return;
  const f = videos.get(id);
  if (!f || !f.youtubeId) return;
  if (watched[id]) { $('watchReset').hidden = false; return; }
  completeWatch(id);
}
window.addEventListener('message', (e) => {
  const origin = String(e.origin || '');
  if (!/^https:\/\/(www\.|m\.)?youtube(-nocookie)?\.com$/.test(origin)) return;
  let d = e.data;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch (err) { return; } }
  if (!d || typeof d !== 'object') return;
  const st = d.info && typeof d.info.playerState === 'number' ? d.info.playerState : null;
  if (st === 0) onYoutubeEnded();
});

function toYoutube(film) {
  embedMode = true;
  video.pause();
  video.removeAttribute('src');
  try { video.load(); } catch (e) { /* ignore */ }
  video.hidden = true;
  embedWrap.hidden = false;
  embed.src = youtubeEmbedUrl(film.youtubeId);
  $('watchStatus').textContent = (watched[film.id] ? '이미 시청을 마친 영상입니다. ' : '')
    + '유튜브에서 재생합니다. 끝까지 보거나 아래 버튼을 누르면 시청 완료로 기록됩니다.';
  watchSign.hidden = false;
  watchSign.disabled = false;
  const cid = getFilmCampaign(film.id);
  watchSign.textContent = cid
    ? ('✍️ 시청 완료 · ' + campaignShortTitle(cid) + ' 회람서명 하러 가기')
    : '✅ 시청 완료로 표시';
  updateProgressBar();
  startYoutubeListen();
}

watchSign.addEventListener('click', () => {
  if (!watchDialog.open) return;
  const id = lastOpenedFilm;
  if (!id) return;
  const cid = getFilmCampaign(id);
  if (embedMode) {
    if (!watched[id]) {
      watched[id] = true;
      persistWatched();
      updateBadge();
      renderChips();
      if (scene) scene.setWatched(id, true);
      if (adminUnlocked) renderAdminList();
    }
    if (cid) { goSign(cid); return; }
    /* 회람과 연결되지 않은 영상: 시청 완료 표시만 하고 이동하지 않음 */
    clearTimeout(redirectTimer); redirectTimer = null;
    $('watchCard').classList.add('complete');
    $('watchStatus').textContent = '시청 완료! 이 영상은 회람서명과 연결되어 있지 않습니다.';
    watchSign.hidden = true;
    watchSign.disabled = true;
    updateProgressBar();
    return;
  }
  if (cid) goSign(cid);
});

/* 시청 모달 안의 '시청 초기화' — 이 영상의 시청 완료 기록을 지우고 바로 다시 볼 수 있게 */
$('watchReset').addEventListener('click', () => {
  const id = lastOpenedFilm || currentFilm;
  if (!id) return;
  if (!resetWatched(id)) { $('watchReset').hidden = true; return; }
  coverage = new Set(); coverageStart = null; prevTime = 0; prevWall = 0;
  $('progressFill').style.width = '0%';
  $('watchCard').classList.remove('complete');
  clearTimeout(redirectTimer); redirectTimer = null;
  $('watchReset').hidden = true;
  if (!embedMode) watchSign.hidden = true;
  const cid = getFilmCampaign(id);
  $('watchStatus').textContent = '시청 기록을 초기화했어요. 처음부터 다시 보면 다시 시청 완료로 기록됩니다.'
    + (cid ? ' 끝까지 재생하면 「' + campaignShortTitle(cid) + '」 회람서명 화면으로 이동합니다.' : '');
});

/* 상단 진행 표시 옆 — 이번 접속의 전체 시청 기록 초기화 */
$('resetWatchedBtn').addEventListener('click', () => {
  const n = resetAllWatched(false);
  if (!n) { flashBadge('초기화할 시청 기록이 없어요'); return; }
  if (watchDialog.open) { $('watchReset').hidden = true; }
  flashBadge('시청 기록 ' + n + '편을 초기화했어요');
});

/* 관리자 패널 — 전체 시청 기록 초기화 */
$('adminResetWatched').addEventListener('click', () => {
  const n = resetAllWatched(false);
  const st = $('adminWatchState');
  if (st) {
    st.textContent = n
      ? '시청 완료 기록 ' + n + '편을 초기화했어요. 이제 모든 영상을 처음부터 다시 볼 수 있어요.'
      : '초기화할 시청 완료 기록이 없어요.';
  }
  if (n && watchDialog.open) $('watchReset').hidden = true;
});

watchDialog.addEventListener('close', () => {
  clearTimeout(redirectTimer); redirectTimer = null;
  clearInterval(ytListenTimer); ytListenTimer = 0;
  const closedFilm = lastOpenedFilm;
  currentFilm = null;
  embedMode = false;
  try { video.pause(); } catch (e) { /* ignore */ }
  video.removeAttribute('src');
  try { video.load(); } catch (e) { /* ignore */ }
  embedWrap.hidden = true;
  embed.removeAttribute('src');
  $('watchCard').classList.remove('complete');
  if (scene && closedFilm) scene.suppressNear(closedFilm);
  setTimeout(updateNearHint, 0);
});

document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
  const d = document.getElementById(b.dataset.close);
  if (d && d.open) d.close();
}));

/* ───────────── 이동 입력 (화면 기준 2축: 앞뒤·좌우) ───────────── */
// 화면을 바라보는 방향 기준 — ▲/W = 앞, ▼/S = 뒤, ◀/A = 왼쪽, ▶/D = 오른쪽
const MOVE_KEYS = {
  ArrowUp: { x: 0, z: 1 }, w: { x: 0, z: 1 },
  ArrowDown: { x: 0, z: -1 }, s: { x: 0, z: -1 },
  ArrowLeft: { x: -1, z: 0 }, a: { x: -1, z: 0 },
  ArrowRight: { x: 1, z: 0 }, d: { x: 1, z: 0 },
};
const pressedKeys = new Set();
function moveKeyOf(e) {
  const k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return MOVE_KEYS[k] ? k : '';
}
// 누르고 있는 키를 합쳐 한 번에 전달(대각선 이동도 자연스럽게)
function applyMoveKeys() {
  let x = 0, z = 0;
  for (const k of pressedKeys) { const v = MOVE_KEYS[k]; x += v.x; z += v.z; }
  if (scene) scene.setHold2D(x, z);
}
function inputBlocked(e) {
  if (!entered || entryOpen || watchDialog.open || adminDialog.open || artDialog.open || slangDialog.open || jukeboxDialog.open) return true;
  const t = e && e.target;
  if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return true;
  return false;
}
window.addEventListener('keydown', (e) => {
  if (inputBlocked(e)) return;
  if (e.key === 'Enter') {
    if (nearFilm) { e.preventDefault(); if (scene) scene.setHold2D(0, 0); openFilm(nearFilm); }
    return;
  }
  // Q / E — 시점을 좌우로 돌려 반대편 사진 벽을 본다
  if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); if (scene) scene.nudgeOrbit(-1); return; }
  if (e.key === 'e' || e.key === 'E') { e.preventDefault(); if (scene) scene.nudgeOrbit(1); return; }
  const mk = moveKeyOf(e);
  if (mk) { e.preventDefault(); pressedKeys.add(mk); applyMoveKeys(); }
});
window.addEventListener('keyup', (e) => {
  const mk = moveKeyOf(e);
  if (mk) { pressedKeys.delete(mk); applyMoveKeys(); }
});
window.addEventListener('blur', () => { pressedKeys.clear(); applyMoveKeys(); });

// 십자 버튼 — 화면 기준 앞뒤·좌우
const DPAD_VEC = {
  up: { x: 0, z: 1 }, down: { x: 0, z: -1 },
  left: { x: -1, z: 0 }, right: { x: 1, z: 0 },
};
document.querySelectorAll('#dpad [data-move]').forEach((btn) => {
  const v = DPAD_VEC[btn.dataset.move] || { x: 0, z: 0 };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (scene) scene.setHold2D(v.x, v.z);
  });
  const release = () => { if (scene) scene.setHold2D(0, 0); };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  // 키보드 접근성: Enter/Space 로 눌렀을 때 그 방향으로 한 걸음
  btn.addEventListener('click', (e) => {
    if (e.detail === 0 && scene) scene.stepScreen(v.x, v.z);
  });
});

/* ───────────── 시점 회전 버튼(반대편 사진 벽) ───────────── */
$('camLeftBtn').addEventListener('click', () => { if (scene) scene.nudgeOrbit(-1); });
$('camRightBtn').addEventListener('click', () => { if (scene) scene.nudgeOrbit(1); });
$('camGalleryBtn').addEventListener('click', () => { if (scene) scene.toggleGallery(); });
function updateCamUI(isGallery) {
  const b = $('camGalleryBtn');
  if (!b) return;
  b.classList.toggle('on', !!isGallery);
  b.setAttribute('aria-pressed', isGallery ? 'true' : 'false');
  b.textContent = isGallery ? '🎬 영상 갤러리' : '🖼️ 사진 갤러리';
  b.title = isGallery ? '영상 포스터 벽 보기' : '반대편 사진 벽 보기';
  // 사진 벽을 보는 동안에는 포스터 안내를 숨긴다
  if (isGallery) nearTip.hidden = true; else updateNearHint();
}

/* ───────────── 천장 조명 끄기/켜기 (야간 스포트라이트 모드) ───────────── */
let ceilingLightsOn = false;   // 처음 진입은 조명 꺼진 야간 모드로 시작
function updateLightUI() {
  const b = $('lightBtn');
  if (!b) return;
  b.classList.toggle('on', !ceilingLightsOn);
  b.setAttribute('aria-pressed', ceilingLightsOn ? 'false' : 'true');
  $('lightIcon').textContent = ceilingLightsOn ? '💡' : '🌙';
  $('lightVerb').textContent = ceilingLightsOn ? ' 끄기' : ' 켜기';
  b.title = ceilingLightsOn ? '천장 조명 끄기 — 스포트라이트 모드로 감상' : '천장 조명 켜기 — 밝은 낮 복도로';
  b.setAttribute('aria-label', ceilingLightsOn ? '천장 조명 끄기' : '천장 조명 켜기');
}
$('lightBtn').addEventListener('click', () => {
  ceilingLightsOn = !ceilingLightsOn;
  if (scene) scene.setCeilingLights(ceilingLightsOn);
  updateLightUI();
});

/* ───────────── 🎵 주크박스 (Google Drive hongpage_music 폴더) ─────────────
   구글 드라이브의 내려받기 주소(drive.google.com/uc?…)는 다른 사이트(GitHub Pages)에서
   <audio>로 열면 브라우저가 막아요(교차 사이트 403 / cross-origin-resource-policy).
   그래서 서버의 action=media(JSONP)로 받아 blob URL로 바꿔 재생합니다.
   - Apps Script(SCRIPT_URL)가 v1.3.0 이상이면 SCRIPT_URL 의 action=media 사용
   - 아직 v1.3.0 을 배포하지 않았으면 hongpage 서버(HONG_MUSIC_SERVER)로 그대로 재생
   곡 목록은 서버 ?action=list 의 audios 를 우선 쓰고, 오디오 목록을 내려주지 않으면
   아래 기본 목록(지금 Drive hongpage_music 에 있는 9곱)을 그대로 사용합니다. */
const HONG_MUSIC_SERVER = 'https://script.google.com/macros/s/AKfycbzT2ywkMiLZaqLKAdwdxCRtNNSGDEXXZUeq-hUBs_6Uq5zRl8w4BKosIhvEFTIAGqSO/exec';
const JUKEBOX_KEY = 'mancheon-academy-jukebox-v1';
const JUKEBOX_FALLBACK_TRACKS = [
  { id: '1YJ740A8l_XiKzD5rtw6NQtxwj4YFKWYV', title: 'Jingle Bell Rock', artist: 'aespa', dur: 131 },
  { id: '1B5b0Bzn7b-R_4IgdMVcKCKk7W9a35AMv', title: 'All I Want for Christmas Is You', artist: 'Mariah Carey', dur: 242 },
  { id: '1VPv73Z6wlYFKqChVaiEAbeTJKAV_hJo_', title: '너에게 못했던 내 마지막 말은', artist: '다비치', dur: 268 },
  { id: '1nzlgPurs40wkcM2YanS4xTDCVBYssQSW', title: '081', artist: '', dur: 246 },
  { id: '1W45bLR4HnU83GnN4svSmkbLvWFm0nl0p', title: '057', artist: '', dur: 265 },
  { id: '1ju_fiqzbQZ1-Tans15dSfme_5o5O-rim', title: '064', artist: '', dur: 257 },
  { id: '13LDxmWwgzuNAUzL0WQVGEJNp0ETc25GU', title: '075', artist: '', dur: 238 },
  { id: '19hUC7WsMCx8EY_KVp-YvbxurhaVPZZDJ', title: '079', artist: '', dur: 217 },
  { id: '1yFTH42HWcX0nf0rFsDfHfxI9dVqYOwVy', title: '시든 꽃에 물을 주듯', artist: 'HYNN', dur: 199 },
];
/* 지금 재생 목록 — 서버 audios 가 내려오면 그 목록으로 바뀝니다 */
let JUKEBOX_TRACKS = JUKEBOX_FALLBACK_TRACKS.map((t) => ({ ...t }));
/* 주크박스 서버 상태: audios 를 내려주는 v1.3.0 이상인지 */
const jbServer = { url: '', version: '', supportsAudio: false, loaded: false, loadedAt: 0, audios: [], error: '' };
const JB_LIST_TTL = 5 * 60 * 1000;   // 곡 목록을 다시 확인하는 간격(5분)
const MAX_AUDIO_BYTES = 3670016;      // 3.5MB — media 로 받을 수 있는 한도

const jukeboxDialog = $('jukeboxView');
const jukeboxAudio = $('jukeboxAudio');
const jb = {
  index: 0, playing: false, loading: false, shuffle: false, loop: true, volume: 0.6,
  loadToken: 0, loadedId: '', error: '', refreshing: false,
};
try {
  const s = JSON.parse(localStorage.getItem(JUKEBOX_KEY) || 'null');
  if (s && typeof s === 'object') {
    if (Number.isInteger(s.index) && s.index >= 0 && s.index < JUKEBOX_TRACKS.length) jb.index = s.index;
    jb.shuffle = !!s.shuffle;
    jb.loop = s.loop !== false;
    if (typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1) jb.volume = s.volume;
  }
} catch (e) { /* ignore */ }
function jbSave() {
  try { localStorage.setItem(JUKEBOX_KEY, JSON.stringify({ index: jb.index, shuffle: jb.shuffle, loop: jb.loop, volume: jb.volume })); } catch (e) { /* ignore */ }
}
const jbCache = new Map();     // track id → blob object URL (최근 4곳만 보관)
const jbPending = new Map();   // track id → Promise<blob url>
const jbPrefetching = new Set();

function jbFmt(sec) {
  const n = Math.max(0, Math.floor(Number(sec) || 0));
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}
function jbB64ToBlob(b64, mime) {
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime || 'audio/mpeg' });
}
/* 서버(JSONP) — 교차 출처라 <script> 콜백으로 받는다 */
function jbJsonp(params, serverUrl, timeoutMs = 90000) {
  const base = serverUrl || jbMediaServer();
  return new Promise((resolve, reject) => {
    const cb = 'mcJukebox' + Date.now().toString(36) + Math.floor(Math.random() * 100000);
    const s = document.createElement('script');
    let done = false;
    const timer = setTimeout(() => finish(new Error('음악을 불러오는 데 시간이 너무 오래 걸려요. 잠시 뒤 다시 눌러 주세요.')), timeoutMs);
    function finish(err, data) {
      if (done) return; done = true;
      clearTimeout(timer);
      try { delete window[cb]; } catch (e) { window[cb] = undefined; }
      if (s.parentNode) s.parentNode.removeChild(s);
      if (err) reject(err); else resolve(data);
    }
    window[cb] = (j) => {
      if (!j || j.ok === false) { finish(new Error((j && (j.error || j.message)) || '음악 서버에서 오류가 났어요.')); return; }
      finish(null, j.data === undefined ? j : j.data);
    };
    s.onerror = () => finish(new Error('음악 서버에 연결하지 못했어요.'));
    const q = Object.keys(params).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    q.push('callback=' + cb);
    s.src = base + (base.includes('?') ? '&' : '?') + q.join('&');
    document.head.appendChild(s);
  });
}
/** 곡 파일을 내려줄 서버 — Apps Script v1.3.0 이상이면 SCRIPT_URL, 아니면 hongpage 서버 */
function jbMediaServer() {
  return jbServer.supportsAudio && jbServer.url ? jbServer.url : HONG_MUSIC_SERVER;
}

/** 주크박스 모달의 '목록 새로고침' — 서버 ?action=list 로 최신 곡 목록을 다시 받아 온다.
    지금 재생 중인 곡이 목록에 남아 있으면 그대로 이어 듣고, 사라졌을 때만 안전하게 멈춘다. */
async function jbReloadList() {
  const btn = $('jbReload');
  const note = $('jbReloadNote');
  if (btn) btn.disabled = true;
  if (note) note.textContent = '서버에서 최신 음악 목록을 불러오는 중이에요…';
  try {
    const url = scriptUrl();
    if (!url) throw new Error('Apps Script URL이 연결되지 않았어요. 관리자 화면에서 주소를 먼저 저장해 주세요.');
    const res = await fetchJson(url + (url.includes('?') ? '&' : '?') + 'action=list');
    if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '목록을 불러오지 못했어요.');
    jbAdoptListResponse(url, res);
    const keep = (JUKEBOX_TRACKS[jb.index] || {}).title || '';
    if (note) {
      note.textContent = '목록을 새로 불러왔어요 — ' + JUKEBOX_TRACKS.length + '곡'
        + (jbServer.supportsAudio ? '' : ' (Code.gs v1.3.0 배포 전: 기본 ' + JUKEBOX_FALLBACK_TRACKS.length + '곡)')
        + (keep ? ' · 「' + keep + '」 유지' : '');
    }
  } catch (e) {
    if (note) note.textContent = '목록을 새로 불러오지 못했어요: ' + (e && e.message ? e.message : '오류');
  } finally {
    if (btn) btn.disabled = false;
    jbSyncUI();
  }
}
$('jbReload').addEventListener('click', jbReloadList);
$('audioReload').addEventListener('click', async () => {
  const st = $('audioStatus');
  if (st) st.textContent = '주크박스 곡 목록을 다시 불러오는 중이에요…';
  await loadServerList(true);
  renderAdminAudioList();
  if (st) st.textContent = '주크박스 곡 목록을 새로 불러왔어요 — ' + JUKEBOX_TRACKS.length + '곡';
});
function jbTrimCache(keepId) {
  while (jbCache.size > 4) {
    let victim = '';
    for (const k of jbCache.keys()) { if (k !== keepId) { victim = k; break; } }
    if (!victim) break;
    try { URL.revokeObjectURL(jbCache.get(victim)); } catch (e) { /* ignore */ }
    jbCache.delete(victim);
  }
}
function jbEnsureSrc(track) {
  if (jbCache.has(track.id)) {
    const u = jbCache.get(track.id);
    jbCache.delete(track.id); jbCache.set(track.id, u);     // 최근 사용으로 갱신
    return Promise.resolve(u);
  }
  if (jbPending.has(track.id)) return jbPending.get(track.id);
  const pr = jbJsonp({ action: 'media', id: track.id })
    .then((data) => {
      const d = data && data.data ? data.data : data;
      if (!d || !d.base64) throw new Error('음악 데이터를 받지 못했어요.');
      const url = URL.createObjectURL(jbB64ToBlob(d.base64, d.mime || 'audio/mpeg'));
      jbCache.set(track.id, url);
      jbTrimCache(jb.loadedId);
      return url;
    })
    .finally(() => { jbPending.delete(track.id); });
  jbPending.set(track.id, pr);
  return pr;
}
function jbErrorText(err) {
  const m = String((err && err.message) || '');
  if (/시간|응답|연결/.test(m)) return m;
  return '이 곡을 불러오지 못했어요' + (m ? ' (' + m + ')' : '') + '. 잠시 뒤 다시 시도해 주세요.';
}
function jbNextIndex() {
  const n = JUKEBOX_TRACKS.length;
  if (jb.shuffle && n > 1) { let r; do { r = Math.floor(Math.random() * n); } while (r === jb.index); return r; }
  return (jb.index + 1) % n;
}
function jbPrefetchNeighbor() {
  if (!jb.loop) return;
  const next = JUKEBOX_TRACKS[jbNextIndex()];
  if (!next || jbCache.has(next.id) || jbPending.has(next.id) || jbPrefetching.has(next.id)) return;
  jbPrefetching.add(next.id);
  setTimeout(() => {
    jbEnsureSrc(next).catch(() => {}).finally(() => jbPrefetching.delete(next.id));
  }, 1200);
}
function jbSyncScene() {
  if (scene && scene.setJukeboxPlaying) scene.setJukeboxPlaying(jb.playing);
}
function jbSyncUI() {
  const track = JUKEBOX_TRACKS[jb.index] || JUKEBOX_TRACKS[0];
  const playBtn = $('jbPlay');
  if (playBtn) {
    playBtn.textContent = jb.loading ? '⏳' : (jb.playing ? '⏸' : '▶');
    playBtn.setAttribute('aria-label', jb.loading ? '불러오는 중' : (jb.playing ? '일시정지' : '재생'));
    playBtn.title = jb.loading ? '불러오는 중…' : (jb.playing ? '일시정지' : '재생');
  }
  const disc = $('jbDisc');
  if (disc) disc.classList.toggle('spinning', jb.playing && !jb.loading);
  $('jbNowTitle').textContent = track ? track.title : '곡을 선택해 주세요';
  $('jbNowArtist').textContent = track ? (track.artist || '') : '';
  const sh = $('jbShuffle'), lp = $('jbLoop'), vol = $('jbVolume');
  if (sh) sh.setAttribute('aria-pressed', jb.shuffle ? 'true' : 'false');
  if (lp) lp.setAttribute('aria-pressed', jb.loop ? 'true' : 'false');
  if (vol && document.activeElement !== vol) vol.value = String(Math.round(jb.volume * 100));
  const st = $('jbStatus');
  if (st) {
    if (jb.error) st.textContent = jb.error;
    else if (jb.loading) st.textContent = '「' + track.title + '」 음악을 불러오는 중이에요… (Google Drive에서 받아오는 중)';
    else if (jb.playing) st.textContent = '♪ 「' + track.title + '」 재생 중 — 창을 닫아도 복도에서 계속 들려요.';
    else st.textContent = '곡을 누르면 바로 재생돼요. Google Drive 음악은 처음 불러올 때 몇 초 걸려요.';
  }
  const chip = $('jukeboxChip'), chipText = $('jukeboxChipText');
  if (chip) {
    chip.classList.toggle('playing', jb.playing && !jb.loading);
    if (chipText) chipText.textContent = jb.playing && !jb.loading ? ('🎵 ' + track.title) : (jb.loading ? '🎵 불러오는 중…' : '🎵 주크박스');
  }
  const list = $('jbList');
  if (list) {
    for (const btn of list.querySelectorAll('.jb-track')) {
      const on = Number(btn.dataset.i) === jb.index;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-current', on ? 'true' : 'false');
      const num = btn.querySelector('.jb-num');
      if (num) num.textContent = on && jb.playing && !jb.loading ? '♪' : String(Number(btn.dataset.i) + 1).padStart(2, '0');
    }
  }
  jbUpdateProgress();
}
function jbUpdateProgress() {
  const track = JUKEBOX_TRACKS[jb.index] || JUKEBOX_TRACKS[0];
  const dur = Number.isFinite(jukeboxAudio.duration) && jukeboxAudio.duration > 0 ? jukeboxAudio.duration : (track ? track.dur : 0);
  const cur = Number.isFinite(jukeboxAudio.currentTime) ? jukeboxAudio.currentTime : 0;
  const pct = dur > 0 ? Math.min(100, Math.max(0, Math.round((cur / dur) * 100))) : 0;
  const fill = $('jbProgressFill');
  if (fill) fill.style.width = pct + '%';
  const pr = $('jbProgress');
  if (pr) pr.setAttribute('aria-valuenow', String(pct));
  $('jbCur').textContent = jbFmt(cur);
  $('jbDur').textContent = jbFmt(dur);
}
function jbRenderList() {
  const list = $('jbList');
  const meta = $('jukeboxMeta');
  if (meta) {
    meta.textContent = 'Google Drive hongpage_music · ' + JUKEBOX_TRACKS.length + '곡'
      + (jbServer.supportsAudio ? ' · 관리자에서 곡 추가·삭제' : ' · 관리자에서 곡 관리(Apps Script v1.3.0 배포 후)')
      + ' · 창을 닫아도 음악은 계속 재생돼요';
  }
  if (!list) return;
  list.replaceChildren();
  JUKEBOX_TRACKS.forEach((t, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'jb-track'; btn.dataset.i = String(i);
    btn.setAttribute('aria-label', (i + 1) + '번 곡 ' + t.title + (t.artist ? ' — ' + t.artist : '') + ' 재생');
    const num = document.createElement('span'); num.className = 'jb-num'; num.textContent = String(i + 1).padStart(2, '0');
    const info = document.createElement('span'); info.className = 'jb-tinfo';
    const b = document.createElement('b'); b.textContent = t.title;
    const sm = document.createElement('small'); sm.textContent = t.artist || '내가 올린 음악';
    info.append(b, sm);
    const dur = document.createElement('span'); dur.className = 'jb-tdur';
    dur.textContent = t.playable === false ? '재생 불가' : (t.dur ? jbFmt(t.dur) : '--:--');
    btn.append(num, info, dur);
    btn.addEventListener('click', () => { jbPlayIndex(i); });
    li.append(btn);
    list.append(li);
  });
  jbSyncUI();
}
/** 서버 ?action=list 응답의 audios 로 주크박스 목록을 맞춘다.
    - audios 배열이 아예 없으면(v1.3.0 이전) 기존 기본 목록을 그대로 둔다.
    - 배열이 있으면 빈 배열이라도 그대로 따른다(드라이브에서 지운 곡이 다시 보이지 않도록).
    - 있는 목록은 기본 목록의 제목·가수·길이와 파일 id 로 합쳐서 보이게 한다. */
function jbApplyServerAudios(audios) {
  if (!Array.isArray(audios)) return false;   // v1.3.0 이전: 목록 정보 자체가 없을 때만 기본 목록 유지
  const byId = new Map(JUKEBOX_FALLBACK_TRACKS.map((t) => [String(t.id), t]));
  const merged = [];
  for (const a of audios) {
    const id = String((a && (a.driveFileId || a.id)) || '').trim();
    if (!id) continue;
    const fb = byId.get(id);
    merged.push({
      id,
      title: (fb && fb.title) || String(a.title || '').trim() || '내가 올린 음악',
      artist: fb ? (fb.artist || '') : String(a.artist || '').trim(),
      dur: fb && fb.dur ? fb.dur : 0,
      remote: true,
      size: Number(a.size) || 0,
      playable: a.playable !== false,
    });
  }
  const prevId = (JUKEBOX_TRACKS[jb.index] || {}).id || '';
  JUKEBOX_TRACKS = merged;
  if (!merged.length) {
    /* 서버가 정말 "곡 없음"을 알려 준 경우 — 예전 기본 목록을 다시 보여 주지 않는다 */
    if (jb.playing || jb.loading) jbPause();
    jb.index = 0;
    jb.loadedId = '';
    jb.error = '주크박스에 곡이 없어요. 관리자 화면에서 음악을 올려 주세요.';
    jbSave();
    jbRenderList();
    renderAdminAudioList();
    jbSyncUI();
    return true;
  }
  const keep = prevId ? JUKEBOX_TRACKS.findIndex((t) => t.id === prevId) : -1;
  if (keep >= 0) {
    jb.index = keep;
  } else {
    if (jb.playing || jb.loading) jbPause();
    jb.index = Math.min(jb.index, JUKEBOX_TRACKS.length - 1);
    if (jb.index < 0) jb.index = 0;
    jb.loadedId = '';
  }
  jbSave();
  jbRenderList();
  renderAdminAudioList();
  return true;
}
/** 영상·사진 목록(?action=list) 응답에 audios 가 들어 있으면 주크박스도 갱신한다. */
function jbAdoptListResponse(baseUrl, res) {
  if (!res || res.ok !== true) return;
  const hasAudios = Array.isArray(res.audios);
  jbServer.url = String(baseUrl || '');
  jbServer.version = String(res.version || '');
  jbServer.supportsAudio = hasAudios;
  jbServer.audios = hasAudios ? res.audios : [];
  jbServer.loaded = true;
  jbServer.loadedAt = Date.now();
  jbServer.error = '';
  if (hasAudios) jbApplyServerAudios(res.audios);
  else { jbRenderList(); renderAdminAudioList(); }
}
async function jbPlayIndex(i) {
  const n = JUKEBOX_TRACKS.length;
  if (!n) { jb.error = '주크박스에 곡이 없어요. 관리자 화면에서 음악을 올려 주세요.'; jbSyncUI(); return; }
  i = ((i % n) + n) % n;
  const track = JUKEBOX_TRACKS[i];
  if (!track) return;
  if (track.playable === false) {
    jb.index = i; jb.playing = false; jb.loading = false;
    jb.error = '「' + track.title + '」은 3.5MB를 넘어 재생할 수 없어요. 3.5MB 이하 파일로 다시 올려 주세요.';
    jbSave(); jbSyncUI(); jbSyncScene();
    return;
  }
  jb.index = i;
  jb.error = '';
  jbSave();
  const token = ++jb.loadToken;
  jb.loading = true; jb.playing = false;
  jbSyncUI(); jbSyncScene();
  try {
    const url = await jbEnsureSrc(track);
    if (token !== jb.loadToken) return;
    if (jb.loadedId !== track.id || jukeboxAudio.src !== url) {
      jb.loadedId = track.id;
      jukeboxAudio.src = url;
      try { jukeboxAudio.load(); } catch (e) { /* ignore */ }
    }
    try { jukeboxAudio.volume = Math.max(0, Math.min(1, jb.volume)); } catch (e) { /* ignore */ }
    await jukeboxAudio.play();
    if (token !== jb.loadToken) return;
    jb.loading = false; jb.playing = true;
    jbSyncUI(); jbSyncScene();
    jbPrefetchNeighbor();
  } catch (err) {
    if (token !== jb.loadToken) return;
    jb.loading = false; jb.playing = false;
    jb.error = jbErrorText(err);
    jbSyncUI(); jbSyncScene();
  }
}
function jbPause() {
  jb.loadToken++;             // 불러오는 중이었으면 취소
  try { jukeboxAudio.pause(); } catch (e) { /* ignore */ }
  jb.loading = false; jb.playing = false; jb.error = '';
  jbSyncUI(); jbSyncScene();
}
function jbToggle() {
  if (jb.playing) { jbPause(); return; }
  const track = JUKEBOX_TRACKS[jb.index];
  if (!track) return;
  if (jb.loadedId === track.id && jukeboxAudio.src && !jb.loading) {
    try { jukeboxAudio.volume = Math.max(0, Math.min(1, jb.volume)); } catch (e) { /* ignore */ }
    jukeboxAudio.play().then(() => {
      jb.playing = true; jb.loading = false; jb.error = '';
      jbSyncUI(); jbSyncScene(); jbPrefetchNeighbor();
    }).catch((err) => {
      jb.playing = false; jb.error = jbErrorText(err);
      jbSyncUI(); jbSyncScene();
    });
    return;
  }
  jbPlayIndex(jb.index);
}
function jbNext(auto) {
  if (auto && !jb.loop) {
    jb.playing = false; jbSyncUI(); jbSyncScene();
    return;
  }
  jbPlayIndex(jbNextIndex());
}
function jbPrev() {
  if (jb.playing && jukeboxAudio.currentTime > 4) {
    try { jukeboxAudio.currentTime = 0; } catch (e) { /* ignore */ }
    return;
  }
  jbPlayIndex((jb.index - 1 + JUKEBOX_TRACKS.length) % JUKEBOX_TRACKS.length);
}
function openJukebox() {
  if (scene) scene.setHold(0);
  if (!jukeboxDialog.open) jukeboxDialog.showModal();
  jbRenderList();
  jbSyncUI();
  /* 열 때마다 드라이브(hongpage_music)의 최신 곡 목록을 확인한다
     — 처음 열었거나 마지막 확인 뒤 5분이 지났으면 ?action=list 를 다시 부른다. */
  if (!jbServer.loaded || (Date.now() - (jbServer.loadedAt || 0)) > JB_LIST_TTL) jbRefreshQuietly();
}

/** 주크박스를 열 때 조용히 곡 목록만 새로 받아 온다(실패하면 기존 목록 유지) */
async function jbRefreshQuietly() {
  if (jb.refreshing) return;
  const url = scriptUrl();
  if (!url) return;
  jb.refreshing = true;
  try {
    const res = await fetchJson(url + (url.includes('?') ? '&' : '?') + 'action=list');
    if (res && res.ok === true) {
      jbAdoptListResponse(url, res);
      jbSyncUI();
    }
  } catch (e) {
    /* 조용히 넘어간다 — 지금 보이던 목록을 그대로 쓴다 */
  } finally {
    jb.refreshing = false;
  }
}
/** 교육영상 모달이 열릴 때 소리가 겹치지 않게 주크박스를 자동 일시정지한다 */
function jukeboxPauseForVideo() {
  if (jb.playing || jb.loading) jbPause();
}

jukeboxAudio.addEventListener('loadedmetadata', jbUpdateProgress);
jukeboxAudio.addEventListener('durationchange', jbUpdateProgress);
jukeboxAudio.addEventListener('timeupdate', jbUpdateProgress);
jukeboxAudio.addEventListener('play', () => { if (!jb.playing) { jb.playing = true; jb.loading = false; jbSyncUI(); jbSyncScene(); } });
jukeboxAudio.addEventListener('pause', () => { if (jb.playing) { jb.playing = false; jbSyncUI(); jbSyncScene(); } });
jukeboxAudio.addEventListener('ended', () => {
  if (jb.loop) jbNext(true);
  else { jb.playing = false; jbSyncUI(); jbSyncScene(); }
});
jukeboxAudio.addEventListener('error', () => {
  if (!jb.loadedId || jb.loading) return;
  jb.playing = false;
  jb.error = '이 곡을 재생하지 못했어요. 잠시 뒤 다시 눌러 주세요.';
  jbSyncUI(); jbSyncScene();
});
$('jbPlay').addEventListener('click', jbToggle);
$('jbNext').addEventListener('click', () => jbNext(false));
$('jbPrev').addEventListener('click', jbPrev);
$('jbShuffle').addEventListener('click', () => {
  jb.shuffle = !jb.shuffle; jbSave(); jbSyncUI();
});
$('jbLoop').addEventListener('click', () => { jb.loop = !jb.loop; jbSave(); jbSyncUI(); });
$('jbVolume').addEventListener('input', (e) => {
  jb.volume = Math.max(0, Math.min(1, Number(e.target.value) / 100));
  try { jukeboxAudio.volume = jb.volume; } catch (err) { /* ignore */ }
  jbSave();
});
$('jbProgress').addEventListener('click', (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  const p = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
  const dur = jukeboxAudio.duration;
  if (Number.isFinite(dur) && dur > 0) {
    try { jukeboxAudio.currentTime = p * dur; } catch (err) { /* ignore */ }
    jbUpdateProgress();
  }
});
$('jbProgress').addEventListener('keydown', (e) => {
  const dur = jukeboxAudio.duration;
  if (!Number.isFinite(dur) || dur <= 0) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault(); e.stopPropagation();
    const d = e.key === 'ArrowRight' ? 5 : -5;
    try { jukeboxAudio.currentTime = Math.max(0, Math.min(dur, jukeboxAudio.currentTime + d)); } catch (err) { /* ignore */ }
  }
});
$('jukeboxChip').addEventListener('click', openJukebox);
jukeboxDialog.addEventListener('close', () => {
  if (scene && scene.setHold) scene.setHold(0);
});
function initJukebox() {
  try { jukeboxAudio.volume = Math.max(0, Math.min(1, jb.volume)); } catch (e) { /* ignore */ }
  jbRenderList();
  renderAdminAudioList();
  jbSyncScene();
}

/* ───────────── 3D 씬 부팅 ───────────── */
function showSceneError(err) {
  const el = $('loading');
  el.hidden = false;
  el.classList.remove('fade-out');
  el.classList.add('error');
  $('loadingText').textContent = '3D 교육원을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침해 주세요.' + (err && err.message ? ' (' + err.message + ')' : '');
}

async function bootScene() {
  try {
    scene = createAcademyScene($('scene'), {
      onOpenFilm: (id) => openFilm(id),
      onOpenArt: (id) => openArt(id),
      onOpenLed: () => openSlang(),
      onOpenJukebox: () => openJukebox(),
      onNearPoster: (id) => { nearFilm = id; updateNearHint(); },
      onWalkToFilm: () => { if (nearFilm) { nearFilm = null; updateNearHint(); } },
      onViewChange: (isGallery) => updateCamUI(isGallery),
      isBlocked: () => watchDialog.open || adminDialog.open || jukeboxDialog.open || !entered || entryOpen,
    });
    window.__academy = scene;
    scene.setCeilingLights(ceilingLightsOn);
    updateLightUI();
    if (state.profile.name) scene.setProfile(state.profile);
    syncGallery();
    refreshScenePosters();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await new Promise((r) => setTimeout(r, 350));
    const el = $('loading');
    el.classList.add('fade-out');
    setTimeout(() => { el.hidden = true; }, 500);
  } catch (err) {
    console.error('[mancheon-academy] scene init failed', err);
    showSceneError(err);
  } finally {
    entrySubmit.disabled = false;
    if (!$('loading').classList.contains('error')) entryNote.textContent = '이름을 입력하고 입장해 주세요.';
    sceneReadyResolve();
  }
}

/* ───────────── Google Drive · Apps Script 연동 ───────────── */
function scriptUrl() {
  try { return String(localStorage.getItem(SCRIPT_URL_KEY) || SCRIPT_URL || '').trim(); } catch (e) { return SCRIPT_URL || ''; }
}
function setServer(t) { $('serverState').textContent = t; }
function updateUploadHelp() {
  const connected = !!scriptUrl();
  $('uploadHelp').textContent = connected
    ? "Google Drive 'mancheonedu' 폴더에 업로드되고 복도에 포스터가 걸리며, 모든 교직원 화면에 표시됩니다."
    : "Apps Script URL이 아직 연결되지 않아, 지금 추가하는 영상은 이 기기(브라우저)에만 저장됩니다.";
}

function fetchJson(url, opt) {
  const ctrl = ('AbortController' in window) ? new AbortController() : null;
  const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, 40000);
  const options = Object.assign({ cache: 'no-store' }, opt || {});
  if (ctrl) options.signal = ctrl.signal;
  return fetch(url, options)
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .then((txt) => { clearTimeout(timer); try { return JSON.parse(txt); } catch (e) { throw new Error('서버 응답을 읽지 못했어요.'); } },
      (e) => { clearTimeout(timer); throw e; });
}

function cleanTitleFromFile(fileName) {
  return String(fileName || '').replace(/\.[A-Za-z0-9]+$/, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() || '추가 교육영상';
}

/** 유튜브 주소 → 11자리 영상 ID (watch·youtu.be·shorts·embed·live 모두) */
function youtubeIdFrom(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i.exec(s);
  return m ? m[1] : '';
}
function youtubeWatchUrl(id) { return 'https://www.youtube.com/watch?v=' + encodeURIComponent(id); }
function youtubeEmbedUrl(id) {
  return 'https://www.youtube.com/embed/' + encodeURIComponent(id)
    + '?enablejsapi=1&rel=0&playsinline=1&autoplay=1&origin=' + encodeURIComponent(location.origin);
}
function youtubePosterUrl(id) { return 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/maxresdefault.jpg'; }
function youtubePosterFallback(id) { return 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg'; }

/* Google Drive 영상의 '첫 화면' 썬네일 주소.
   Drive가 영상마다 만들어 두는 대표 화면(첫 장면)을 그대로 사진으로 받아 쓸 수 있고,
   사진 갤러리에서 이미 쓰고 있는 lh3.googleusercontent.com 주소라 CORS·표시가 확실하다. */
function drivePosterUrl(id, w) {
  return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(id) + '=w' + (w || 1200);
}

/** Drive 목록의 한 영상을 복도에 추가. 반환: 'added' | 'dup' | 'exists' | 'full' | 'skip' */
function addRemoteVideo(v) {
  if (!v) return 'skip';
  const driveId = v.driveFileId || v.id;
  if (!driveId) return 'skip';
  const fileName = v.fileName || v.name || '';
  const title = (v.title || cleanTitleFromFile(fileName) || '추가 교육영상').trim();
  const id = 'drive:' + driveId;
  if (videos.has(id)) {
    const ex = videos.get(id);
    if (ex) {
      if (v.campaignId !== undefined) ex.campaignId = String(v.campaignId || '');
      /* 서버가 내려준 제목(관리자가 바꾼 제목 포함)이 다르면 맞춰 둔다 */
      const serverTitle = String(v.title || '').replace(/\s+/g, ' ').trim();
      if (serverTitle && serverTitle !== ex.title) ex.title = serverTitle;
    }
    return 'exists';
  }
  // 기본 내장 3편과 파일명 또는 제목이 같으면 중복으로 제외 (단, Drive ID는 순서 동기화를 위해 연결)
  if (BASE_KEYS.has(normKey(fileName)) || BASE_KEYS.has(normKey(title))) {
    const match = BASE_VIDEOS.find((b) => normKey(b.fileName) === normKey(fileName) || normKey(b.title) === normKey(title));
    if (match && videos.has(match.id)) videos.get(match.id).driveId = driveId;
    return 'dup';
  }
  // 이미 같은 제목의 영상이 있으면 중복 제외
  for (const f of videos.values()) if (normKey(f.title) === normKey(title)) return 'dup';
  if (order.length >= MAX_FILMS) return 'full';
  const ytId = String(v.youtubeId || '').trim();
  const isYt = /^[A-Za-z0-9_-]{11}$/.test(ytId);
  /* 액자에는 영상의 첫 화면을 **정지 사진**으로 걸어 둔다(움직이는 영상 아님 → 깜빡임 없음).
     · 유튜브: i.ytimg.com 대표 썸네일(고화질 → 없으면 hqdefault)
     · 드라이브: Drive가 만든 영상 대표 화면(lh3.googleusercontent.com)
     · 둘 다 막히면 업로드 때 캐처한 첫 화면(posterDataUrl) → 그것도 없으면 캔버스 기본 인화지 */
  const captured = String(v.posterDataUrl || '').trim();
  const isDataPoster = /^data:/i.test(captured);
  const poster = isYt ? youtubePosterUrl(ytId) : drivePosterUrl(driveId);
  const posterFallback = isYt
    ? youtubePosterFallback(ytId)
    : (isDataPoster ? captured : defaultPoster(title, v.category || 'Google Drive'));
  videos.set(id, {
    id, title, tag: v.category || (isYt ? '유튜브' : 'Google Drive'), src: '', poster, posterFallback,
    length: v.durationLabel || '', driveId, youtubeId: isYt ? ytId : '',
    youtubeUrl: isYt ? (v.youtubeUrl || youtubeWatchUrl(ytId)) : '',
    driveUrl: 'https://drive.google.com/file/d/' + driveId + '/view',
    fileName, remote: true, campaignId: String(v.campaignId || ''),
  });
  order.push(id);
  refreshAll();
  return 'added';
}

const LIST_CACHE_KEY = 'mancheon-academy-list-cache-v1'; // 마지막 서버 목록 캐시 (첫 화면 깜빡임 방지)

function saveListCache(res) {
  try {
    if (!res || res.ok !== true) return;
    const slimVideos = (Array.isArray(res.videos) ? res.videos : []).map((v) => {
      const p = String(v.posterDataUrl || '');
      return { ...v, posterDataUrl: p.length > 2048 ? '' : p };
    });
    localStorage.setItem(LIST_CACHE_KEY, JSON.stringify({
      videos: slimVideos,
      photos: Array.isArray(res.photos) ? res.photos : [],
      audios: Array.isArray(res.audios) ? res.audios : null,
    }));
  } catch (e) { /* ignore */ }
}

function applyServerListData(res, url) {
  const list = Array.isArray(res.videos) ? res.videos : [];
  let added = 0, dup = 0;
  for (const v of list) {
    const r = addRemoteVideo(v);
    if (r === 'added') added++;
    else if (r === 'dup') dup++;
  }
  serverVideoCount = list.length;
  /* 서버(컴퓨터에서 저장한 순서)를 최우선으로 적용하고, 기기 localStorage도 서버 순서에 맞춘다 */
  const serverIds = [];
  for (const v of list) {
    const did = v && (v.driveFileId || v.id);
    if (!did) continue;
    let vid = 'drive:' + did;
    if (!videos.has(vid)) {
      for (const [k, f] of videos.entries()) {
        if (f && f.driveId === did) { vid = k; break; }
      }
    }
    if (videos.has(vid) && !serverIds.includes(vid)) serverIds.push(vid);
  }
  if (serverIds.length) {
    const rest = order.filter((id) => !serverIds.includes(id));
    order.length = 0;
    for (const id of serverIds) order.push(id);
    for (const id of rest) order.push(id);
    saveOrderIds(ORDER_KEY, [...order]);
  } else {
    applySavedVideoOrder();
  }
  if (Array.isArray(res.photos)) mergeServerPhotos(res.photos);
  jbAdoptListResponse(url, res);
  return { list, added, dup };
}

function restoreListCache() {
  try {
    const raw = localStorage.getItem(LIST_CACHE_KEY);
    if (!raw) return false;
    const cached = JSON.parse(raw);
    if (!cached || typeof cached !== 'object') return false;
    if (Array.isArray(cached.videos) && cached.videos.length) {
      applyServerListData({ ok: true, ...cached }, scriptUrl());
      return true;
    }
  } catch (e) { /* ignore */ }
  return false;
}

async function loadServerList(quiet) {
  const url = scriptUrl();
  if (!url) {
    serverVideoCount = 0;
    jbServer.url = ''; jbServer.version = ''; jbServer.supportsAudio = false; jbServer.loaded = false; jbServer.audios = [];
    jbRenderList(); renderAdminAudioList();
    setServer("Apps Script URL이 아직 연결되지 않았습니다. 연결하면 Google Drive 'mancheonedu' 폴더의 영상이 복도에 자동으로 전시됩니다. (연결 전에는 기본 영상 3편만 표시)");
    updateUploadHelp();
    return;
  }
  if (!quiet) setServer("Google Drive 'mancheonedu' 폴더의 영상 목록을 불러오는 중이에요…");
  try {
    const res = await fetchJson(url + (url.includes('?') ? '&' : '?') + 'action=list');
    if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '목록을 불러오지 못했어요.');
    const { list, added, dup } = applyServerListData(res, url);
    saveListCache(res);
    setServer(`서버 연결됨 · Drive 영상 ${list.length}편 확인` +
      (added ? ` · 새로 전시한 영상 ${added}편` : '') +
      (dup ? ` · 기본 3편과 겹쳐 제외 ${dup}편` : ''));
    updateUploadHelp();
    refreshAll();
  } catch (e) {
    serverVideoCount = 0;
    setServer('서버에 연결하지 못했어요 (' + (e && e.message ? e.message : '오류') + '). 기본 영상만 표시합니다. 주소를 다시 확인해 주세요.');
  }
}

/* ───────────── 로컬(IndexedDB) 추가 영상 ───────────── */
const mediaDB = new Promise((resolve, reject) => {
  try {
    const r = indexedDB.open('mancheon-academy-videos', 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  } catch (e) { reject(e); }
});
mediaDB.catch(() => {});
async function txStore(store, mode, fn) {
  const db = await mediaDB;
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const q = fn(t.objectStore(store));
    t.oncomplete = () => resolve(q ? q.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
async function tx(mode, fn) { return txStore('videos', mode, fn); }

/* ───────────── 반대편 사진 갤러리 (구경용) ───────────── */
const ART_BUILTIN = [];
/** photos: 관리자가 추가한 사진 { id, title, src(dataURL), remote, driveId, fileName } */
let photos = [];
const artDialog = $('artView');
const artImg = $('artImg');
const slangDialog = $('slangView');

/* 복도 끝 LED 전광판 — 지금 흐르는 신조어 목록과 뜻을 한눈에 */
function openSlang() {
  const info = scene && scene.getSlang ? scene.getSlang() : null;
  const list = $('slangList');
  if (!list) return;
  list.replaceChildren();
  const items = (info && info.items) || [];
  for (const it of items) {
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = it.word;
    const sp = document.createElement('span');
    sp.textContent = it.meaning;
    li.append(b, sp);
    list.append(li);
  }
  const meta = $('slangMeta');
  if (meta) {
    const parts = [];
    if (info && info.updatedAt) parts.push(info.updatedAt + ' 기준');
    parts.push(items.length + '개');
    if (info && info.source === 'fallback') parts.push('기본 목록');
    meta.textContent = parts.join(' · ');
  }
  if (!slangDialog.open) slangDialog.showModal();
}

function photoSrc(p) {
  if (!p) return '';
  // 구글 드라이브 사진은 CORS 를 허용하는 CDN 주소(lh3)로 불러와야 3D 액자 텍스처로 올릴 수 있다
  if (p.driveId) return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(p.driveId) + '=w1280';
  return p.src || '';
}
function allArt() {
  return [...ART_BUILTIN, ...photos.map((p) => ({ id: p.id, title: p.title || '사진', note: '추가된 사진' }))];
}
function syncGallery() {
  if (!scene) return;
  // 기기 사진은 dataURL, 구글 드라이브 사진은 썸네일 주소로 액자에 건다
  scene.syncPhotos(photos.map((p) => ({ id: p.id, title: p.title || '사진', src: photoSrc(p) })));
  renderAdminPhotoList();
}
function openArt(id) {
  const meta = allArt().find((a) => a.id === id);
  if (!meta) return;
  const photo = photos.find((p) => p.id === id);
  let src = '';
  if (photo) src = photoSrc(photo);
  else src = (scene && scene.getArtImage(id)) || '';
  artImg.src = src;
  $('artTitle').textContent = meta.title;
  $('artMeta').textContent = meta.note || '';
  if (!artDialog.open) artDialog.showModal();
}
artDialog.addEventListener('close', () => { artImg.removeAttribute('src'); });

function renderAdminPhotoList() {
  const ul = $('adminPhotoList');
  if (!ul) return;
  ul.replaceChildren();
  for (const p of photos) {
    const idx = photos.indexOf(p);
    const li = document.createElement('li');
    const num = document.createElement('span');
    num.className = 'ord-num';
    num.textContent = (idx + 1) + '번';
    const info = document.createElement('span');
    const b = document.createElement('b'); b.textContent = p.title || '사진';
    const sm = document.createElement('small');
    sm.textContent = p.driveId ? 'Google Drive 사진' : '이 기기 사진';
    info.append(b, sm);
    li.append(num, info);
    // 갤러리 순서 변경 (▲ 앞으로 / ▼ 뒤로)
    const ords = document.createElement('div');
    ords.className = 'ord-btns';
    const up = document.createElement('button');
    up.type = 'button'; up.className = 'ord'; up.textContent = '▲';
    up.title = '앞으로 이동'; up.setAttribute('aria-label', (p.title || '사진') + ' 앞으로 이동');
    up.disabled = idx === 0;
    up.addEventListener('click', () => movePhoto(p.id, -1));
    const down = document.createElement('button');
    down.type = 'button'; down.className = 'ord'; down.textContent = '▼';
    down.title = '뒤로 이동'; down.setAttribute('aria-label', (p.title || '사진') + ' 뒤로 이동');
    down.disabled = idx === photos.length - 1;
    down.addEventListener('click', () => movePhoto(p.id, 1));
    ords.append(up, down);
    li.append(ords);
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'danger'; del.textContent = '삭제';
    del.setAttribute('aria-label', (p.title || '사진') + ' 삭제');
    del.addEventListener('click', () => removePhoto(p.id));
    li.append(del);
    ul.append(li);
  }
}

function addPhoto(row) {
  if (!row || !row.id) return;
  if (photos.some((p) => p.id === row.id)) return;
  photos.push(row);
}

async function loadLocalPhotos() {
  try {
    const rows = await txStore('photos', 'readonly', (s) => s.getAll());
    if (Array.isArray(rows) && rows.length) {
      for (const r of rows) addPhoto({ id: r.id, title: r.title, src: r.src, fileName: r.fileName || '' });
      applySavedPhotoOrder();
      if (scene) syncGallery();
    }
  } catch (e) { /* IndexedDB 불가 시 무시 */ }
}

/** 서버(?action=list)가 내려준 photos 목록 중 아직 없는 사진만 추가 (중복·기기 사진은 그대로 둠) */
function mergeServerPhotos(list) {
  if (!Array.isArray(list)) return;
  const serverIds = [];
  for (const p of list) {
    const driveId = p.driveFileId || p.id;
    if (!driveId) continue;
    const id = 'photo:' + driveId;
    serverIds.push(id);
    const existing = photos.find((x) => x.id === id);
    if (existing) {
      existing.title = (p.title || existing.title || '사진').trim();
      continue;
    }
    photos.push({ id, title: (p.title || '사진').trim(), driveId, fileName: p.fileName || '', remote: true });
  }
  /* 서버 사진 순서를 그대로 우선 적용 (기기 localStorage가 덮어쓰지 않도록) */
  if (serverIds.length) {
    const byId = new Map(photos.map((p) => [p.id, p]));
    const ordered = [];
    for (const id of serverIds) {
      const item = byId.get(id);
      if (item && !ordered.includes(item)) ordered.push(item);
    }
    for (const p of photos) if (!serverIds.includes(p.id)) ordered.push(p);
    photos.length = 0;
    for (const p of ordered) photos.push(p);
    saveOrderIds(PHOTO_ORDER_KEY, photos.map((p) => p.id));
  }
  if (scene) syncGallery(); else renderAdminPhotoList();
}

/** 올린 사진을 최대 1280px JPEG로 줄여 보관 (빠른 표시·용량 절약) */
function downscaleImage(file, maxSide = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', quality));
      } catch (e) { reject(e); } finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 읽지 못했어요.')); };
    img.src = url;
  });
}

async function uploadPhotoToServer(title, dataUrl, fileName) {
  const url = scriptUrl();
  if (!url) return null;
  try {
    const res = await fetchJson(url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'adminUploadPhoto', pin: ADMIN_PIN, title, fileName,
        mimeType: 'image/jpeg', imageBase64: String(dataUrl).replace(/^data:[^,]*,/, ''),
      }),
    });
    if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '사진을 올리지 못했어요.');
    return res.photo || null;
  } catch (e) {
    return { error: e && e.message ? e.message : '오류' };
  }
}

$('photoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const titleInput = $('photoTitle');
  const fileInput = $('photoFile');
  const st = $('photoStatus');
  const btn = $('photoAddBtn');
  const files = [...(fileInput.files || [])];
  if (!files.length) { st.textContent = '사진 파일을 선택해 주세요.'; return; }
  btn.disabled = true;
  let okCount = 0, localCount = 0;
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!/^image\//.test(file.type || '')) { st.textContent = '이미지 파일만 올릴 수 있어요.'; continue; }
      st.textContent = `사진을 줄여 저장하는 중이에요… (${i + 1}/${files.length})`;
      const dataUrl = await downscaleImage(file);
      const customTitle = files.length === 1 ? titleInput.value.trim() : '';
      const title = customTitle || cleanTitleFromFile(file.name) || '사진';
      const uploadName = customTitle ? (customTitle + '.jpg') : (file.name || (title + '.jpg'));
      const localId = 'photo-local:' + crypto.randomUUID();
      const server = await uploadPhotoToServer(title, dataUrl, uploadName);
      if (server && server.driveFileId) {
        addPhoto({ id: 'photo:' + server.driveFileId, title: server.title || title, driveId: server.driveFileId, fileName: server.fileName || file.name, src: dataUrl });
        try { await txStore('readwrite', (s) => s.put({ id: 'photo:' + server.driveFileId, title: server.title || title, src: dataUrl, fileName: file.name })); } catch (e2) { /* 캐시 저장 실패 무시 */ }
      } else {
        addPhoto({ id: localId, title, src: dataUrl, fileName: file.name });
        try { await txStore('readwrite', (s) => s.put({ id: localId, title, src: dataUrl, fileName: file.name })); } catch (e2) { /* 무시 */ }
        localCount++;
      }
      okCount++;
      syncGallery();
    }
    st.textContent = okCount
      ? (localCount
        ? `${okCount}장을 갤러리에 걸었어요. 서버에 연결되지 않은 ${localCount}장은 이 기기에만 저장했어요.`
        : `${okCount}장을 Google Drive 'mancheonedu' 폴더에 올리고 복도 갤러리에 걸었어요.`)
      : '사진을 추가하지 못했어요.';
    $('photoForm').reset();
  } catch (err) {
    st.textContent = '사진을 추가하지 못했어요: ' + (err && err.message ? err.message : '오류');
  } finally {
    btn.disabled = false;
  }
});

async function removePhoto(id) {
  const p = photos.find((x) => x.id === id);
  if (!p) return;
  if (!confirm('「' + (p.title || '사진') + '」 사진을 갤러리에서 삭제할까요?')) return;
  if (p.driveId) {
    const url = scriptUrl();
    if (!url) { alert('서버 주소가 없어 Drive 사진을 삭제하지 못했어요.'); return; }
    try {
      const res = await fetchJson(url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'adminDelete', pin: ADMIN_PIN, id: p.driveId }),
      });
      if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '삭제하지 못했어요.');
    } catch (e) {
      alert('Drive 사진을 삭제하지 못했어요: ' + (e && e.message ? e.message : '오류'));
      return;
    }
  }
  try { await txStore('readwrite', (s) => s.delete(id)); } catch (e) { /* 무시 */ }
  photos = photos.filter((x) => x.id !== id);
  syncGallery();
}

/* ───────────── 🎵 관리자: 주크박스 음악 관리 ───────────── */
function audioSizeLabel(bytes) {
  const n = Number(bytes) || 0;
  if (!n) return '';
  return n >= 1048576 ? (Math.round(n / 104857.6) / 10).toFixed(1) + 'MB' : Math.round(n / 1024) + 'KB';
}
function isAudioFileName(file) {
  if (!file) return false;
  if (/^audio\//.test(file.type || '')) return true;
  return /\.(mp3|m4a|mp4|aac|wav|ogg|oga|flac|opus|weba|webm)$/i.test(file.name || '');
}

function renderAdminAudioList() {
  const ul = $('adminAudioList');
  if (!ul) return;
  ul.replaceChildren();
  for (const t of JUKEBOX_TRACKS) {
    const li = document.createElement('li');
    const info = document.createElement('span');
    const b = document.createElement('b'); b.textContent = t.title || '내가 올린 음악';
    const sm = document.createElement('small');
    sm.textContent = [t.artist || '', audioSizeLabel(t.size), t.remote ? 'Google Drive 음악' : '기본 목록', t.playable === false ? '3.5MB 초과 — 재생 불가' : '']
      .filter(Boolean).join(' · ');
    info.append(b, sm);
    li.append(info);
    if (t.remote) {
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'danger'; del.textContent = '🗑️ 삭제';
      del.setAttribute('aria-label', (t.title || '곡') + ' 주크박스에서 삭제');
      del.addEventListener('click', () => removeAudioTrack(t.id));
      li.append(del);
    } else {
      const em = document.createElement('em'); em.textContent = '기본'; li.append(em);
    }
    ul.append(li);
  }
  const st = $('audioServerState');
  if (st) {
    if (!scriptUrl()) st.textContent = 'Apps Script URL이 연결되지 않아 기본 ' + JUKEBOX_FALLBACK_TRACKS.length + '곡만 재생됩니다. 주소를 저장하면 곡 목록을 서버에서 읽어 옵니다.';
    else if (jbServer.loaded && jbServer.supportsAudio) st.textContent = '서버 연결됨 (v' + (jbServer.version || '1.3.0') + ') · 위 목록에서 곡을 올리거나 지울 수 있어요.';
    else if (jbServer.loaded) st.textContent = '서버에 audios 목록이 없어(Code.gs v1.3.0 이전) 기본 ' + JUKEBOX_FALLBACK_TRACKS.length + '곡을 쓰고 있어요. Code.gs v1.3.0을 배포하면 업로드·삭제가 켜집니다.';
    else st.textContent = '곡 목록을 확인하고 있어요…';
  }
}

async function uploadAudioToServer({ title, artist, file, base64 }) {
  const url = scriptUrl();
  if (!url) throw new Error('Apps Script URL이 연결되지 않아 음악을 올릴 수 없어요.');
  const res = await fetchJson(url, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'adminUploadAudio', pin: ADMIN_PIN, title, artist,
      fileName: file.name, mimeType: file.type || 'audio/mpeg', audioBase64: base64,
    }),
  });
  if (!res) throw new Error('음악 서버가 응답하지 않았어요.');
  if (res.ok !== true) {
    const msg = res.message || '음악을 올리지 못했어요.';
    if (res.code === 'UNKNOWN_ACTION' || /알 수 없는 요청/.test(msg)) {
      throw new Error(msg + ' — Apps Script에 Code.gs v1.3.0을 붙여 넣고 [배포 → 배포 관리 → 편집 → 버전: 새 버전 → 배포]로 올렸는지 확인해 주세요.');
    }
    throw new Error(msg);
  }
  return res;
}

$('audioForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const st = $('audioStatus');
  const btn = $('audioAddBtn');
  const fileInput = $('audioFile');
  const titleInput = $('audioTitle');
  const artistInput = $('audioArtist');
  const file = (fileInput.files || [])[0];
  if (!file) { st.textContent = '음악 파일을 선택해 주세요.'; fileInput.focus(); return; }
  if (!isAudioFileName(file)) { st.textContent = '오디오 파일(MP3 · M4A · WAV 등)만 올릴 수 있어요.'; return; }
  const title = titleInput.value.trim() || cleanTitleFromFile(file.name) || '내가 올린 음악';
  const artist = artistInput.value.trim();
  if (file.size > MAX_AUDIO_BYTES) {
    st.textContent = '이 파일은 ' + audioSizeLabel(file.size) + '예요. 3.5MB 이하(mp3 약 3분)로 줄여 올려 주세요.';
    return;
  }
  btn.disabled = true;
  try {
    st.textContent = '음악 파일을 읽는 중이에요…';
    const base64 = await fileToBase64(file);
    st.textContent = "Google Drive 'hongpage_music' 폴더로 올리는 중이에요…";
    const res = await uploadAudioToServer({ title, artist, file, base64 });
    jbServer.url = scriptUrl();
    jbServer.version = String(res.version || jbServer.version || '');
    jbServer.supportsAudio = true;
    jbServer.loaded = true;
    if (!jbApplyServerAudios(res.audios)) {
      // 서버가 목록을 안 내려줬으면 방금 올린 곡만 직접 추가
      const row = res.audio || {};
      const id = String(row.driveFileId || row.id || '');
      if (id) {
        JUKEBOX_TRACKS = [...JUKEBOX_TRACKS, { id, title, artist, dur: 0, remote: true, size: Number(row.size) || 0, playable: true }];
        jbRenderList();
      }
    }
    jbSyncUI();
    renderAdminAudioList();
    st.textContent = '「' + title + '」 곡을 주크박스에 추가했어요. 주크박스를 열어 들어 보세요.';
    $('audioForm').reset();
  } catch (err) {
    st.textContent = '음악을 올리지 못했어요: ' + (err && err.message ? err.message : '오류');
  } finally {
    btn.disabled = false;
  }
});

async function removeAudioTrack(id) {
  const track = JUKEBOX_TRACKS.find((t) => t.id === id);
  if (!track) return;
  if (!track.remote) {
    alert('기본 목록의 곡은 Apps Script v1.3.0을 배포한 뒤 삭제할 수 있어요.');
    return;
  }
  if (!confirm('「' + (track.title || '곡') + '」 곡을 주크박스에서 삭제할까요?\n(Google Drive hongpage_music 폴더의 휴지통으로 이동합니다.)')) return;
  const url = scriptUrl();
  if (!url) { alert('서버 주소가 없어 음악을 삭제하지 못했어요.'); return; }
  try {
    const res = await fetchJson(url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'adminDelete', pin: ADMIN_PIN, id }),
    });
    if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '삭제하지 못했어요.');
  } catch (e) {
    alert('음악을 삭제하지 못했어요: ' + (e && e.message ? e.message : '오류'));
    return;
  }
  if (jbCache.has(id)) {
    try { URL.revokeObjectURL(jbCache.get(id)); } catch (err) { /* ignore */ }
    jbCache.delete(id);
  }
  if (jb.loadedId === id || (JUKEBOX_TRACKS[jb.index] || {}).id === id) jbPause();
  JUKEBOX_TRACKS = JUKEBOX_TRACKS.filter((t) => t.id !== id);
  if (jb.index >= JUKEBOX_TRACKS.length) jb.index = Math.max(0, JUKEBOX_TRACKS.length - 1);
  jb.loadedId = '';
  jbSave();
  jbRenderList();
  renderAdminAudioList();
  const st = $('audioStatus');
  if (st) st.textContent = '「' + (track.title || '곡') + '」 곡을 주크박스에서 지웠어요.';
}

/* ───────────── 관리자: 유튜브 URL 로 영상 추가 ───────────── */
async function addYoutubeToServer({ title, youtubeUrl, youtubeId, category, campaignId }) {
  const url = scriptUrl();
  if (!url) throw new Error('Apps Script URL이 연결되지 않아 유튜브 영상을 등록할 수 없어요.');
  const res = await fetchJson(url, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'adminAddYoutube', pin: ADMIN_PIN, title, youtubeUrl, youtubeId, category, campaignId }),
  });
  if (!res) throw new Error('영상 서버가 응답하지 않았어요.');
  if (res.ok !== true) {
    const msg = res.message || '유튜브 영상을 등록하지 못했어요.';
    if (res.code === 'UNKNOWN_ACTION' || /알 수 없는 요청/.test(msg)) {
      throw new Error(msg + ' — Apps Script에 Code.gs v1.3.0을 붙여 넣고 [배포 → 배포 관리 → 편집 →  버전: 새 버전 → 배포]로 올렸는지 확인해 주세요.');
    }
    throw new Error(msg);
  }
  return res;
}

$('ytForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const st = $('ytStatus');
  const btn = $('ytAddBtn');
  const title = $('ytTitle').value.trim();
  const urlText = $('ytUrl').value.trim();
  const category = $('ytCategory').value.trim() || '유튜브';
  const campaignId = ($('ytCampaign') && $('ytCampaign').value) || '';
  const vid = youtubeIdFrom(urlText);
  if (!title) { st.textContent = '영상 제목을 입력해 주세요.'; $('ytTitle').focus(); return; }
  if (!vid) {
    st.textContent = '유튜브 주소에서 영상 ID를 찾지 못했어요. (예: https://www.youtube.com/watch?v=XXXXXXXXXXX)';
    $('ytUrl').focus();
    return;
  }
  if (!scriptUrl()) {
    st.textContent = 'Apps Script URL이 연결되지 않아 유튜브 영상을 등록할 수 없어요. 위 Google Drive 연동에서 주소를 먼저 저장해 주세요.';
    return;
  }
  if (order.length >= MAX_FILMS) { st.textContent = `영상은 모두 ${MAX_FILMS}편까지 전시할 수 있어요.`; return; }
  btn.disabled = true;
  try {
    st.textContent = '유튜브 영상을 등록하는 중이에요…';
    const res = await addYoutubeToServer({ title, youtubeUrl: urlText || youtubeWatchUrl(vid), youtubeId: vid, category, campaignId });
    const v = res.video || { id: res.driveFileId, driveFileId: res.driveFileId, youtubeId: vid, title, category, campaignId };
    const r = addRemoteVideo(v);
    if (r === 'added' || r === 'exists') {
      st.textContent = '「' + title + '」 유튜브 영상을 복도에 걸었어요. 모든 교직원 화면에도 똑같이 보입니다.';
    } else if (r === 'dup') {
      st.textContent = '이미 같은 제목의 영상이 전시 중이라 새로 추가하지 않았어요.';
    } else if (r === 'full') {
      st.textContent = `영상은 모두 ${MAX_FILMS}편까지 전시할 수 있어요.`;
    } else {
      st.textContent = '유튜브 영상을 등록했지만 복도에 추가하지 못했어요.';
    }
    refreshAll();
    $('ytForm').reset();
    $('ytCategory').value = '유튜브';
    fillCampaignSelect($('ytCampaign'), '');
  } catch (err) {
    st.textContent = '유튜브 영상을 등록하지 못했어요: ' + (err && err.message ? err.message : '오류');
  } finally {
    btn.disabled = false;
  }
});

function addLocalFilm(row) {
  if (!row || !row.id || videos.has(row.id)) return;
  if (order.length >= MAX_FILMS) return;
  const src = URL.createObjectURL(row.data);
  videos.set(row.id, {
    id: row.id, title: row.title || '추가 교육영상', tag: row.tag || '추가 교육영상',
    src, poster: row.poster || defaultPoster(row.title, row.tag), length: row.length || '',
    local: true, fileName: row.fileName || '', campaignId: String(row.campaignId || ''),
  });
  order.push(row.id);
}

function addAndRefreshLocal(row) {
  addLocalFilm(row);
  refreshAll();
}

async function loadLocalVideos() {
  try {
    const rows = await tx('readonly', (s) => s.getAll());
    if (Array.isArray(rows) && rows.length) {
      rows.forEach(addLocalFilm);
      applySavedVideoOrder();
      refreshAll();
    }
  } catch (e) { /* IndexedDB 사용 불가 시 무시 */ }
}

/* 썸네일 · 파일 읽기 */
function thumbnail(file) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    const u = URL.createObjectURL(file);
    let done = false;
    let stage = 0;
    const limit = setTimeout(() => end(null), 12000);
    function end(result) {
      if (done) return;
      done = true;
      clearTimeout(limit);
      URL.revokeObjectURL(u);
      if (result) resolve(result); else reject(new Error('영상에서 화면을 읽지 못했어요.'));
    }
    /* 영상의 '첫 화면'을 사진으로 뽑는다. 첫 장면이 흰 화면·페이드인으로 비어 있으면
       조금 뒤 장면(2초)을 대신 쓴다(빈 사진이 액자에 걸리지 않도록). */
    function grab() {
      try {
        const c = document.createElement('canvas');
        c.width = 640; c.height = 360;
        const g = c.getContext('2d');
        g.fillStyle = '#1f4d40'; g.fillRect(0, 0, 640, 360);
        const f = Math.max(640 / v.videoWidth, 360 / v.videoHeight);
        const w = v.videoWidth * f, h = v.videoHeight * f;
        g.drawImage(v, (640 - w) / 2, (360 - h) / 2, w, h);
        return { c, g };
      } catch (err) { return null; }
    }
    function nearlyBlank(g) {
      try {
        const d = g.getImageData(0, 0, 640, 360).data;
        let sum = 0, sum2 = 0, n = 0;
        for (let y = 0; y < 360; y += 45) {
          for (let x = 0; x < 640; x += 80) {
            const i = (y * 640 + x) * 4;
            const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
            sum += l; sum2 += l * l; n++;
          }
        }
        const mean = sum / n;
        return Math.sqrt(Math.max(0, sum2 / n - mean * mean)) < 6;
      } catch (err) { return false; }
    }
    v.muted = true; v.preload = 'auto'; v.playsInline = true;
    v.onloadedmetadata = () => {
      if (!Number.isFinite(v.duration) || v.duration < 1) { end(null); return; }
      v.currentTime = 0.05;
    };
    v.onseeked = () => {
      const shot = grab();
      if (!shot) { end(null); return; }
      if (stage === 0 && nearlyBlank(shot.g) && v.duration > 2.5) {
        stage = 1;
        v.currentTime = 2;
        return;
      }
      const seconds = Math.round(v.duration);
      end([shot.c.toDataURL('image/jpeg', 0.85), Math.floor(seconds / 60) + '분 ' + (seconds % 60) + '초']);
    };
    v.onerror = () => end(null);
    v.src = u;
  });
}
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result || ''); resolve(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => reject(r.error || new Error('파일을 읽지 못했어요.'));
    r.readAsDataURL(file);
  });
}

/* ───────────── 홈: 교육원 복도 처음(입구)으로 ───────────── */
function goHome() {
  if (watchDialog.open) watchDialog.close();
  if (adminDialog.open) adminDialog.close();
  if (jukeboxDialog.open) jukeboxDialog.close();
  if (entryOpen) { entryOverlay.hidden = true; entryOpen = false; }
  nearFilm = null;
  updateNearHint();
  // 🏠 홈으로 가면 조명도 처음 상태(꺼짐)로 되돌린다
  ceilingLightsOn = false;
  if (scene) { scene.resetToStart(); scene.setCeilingLights(false); }
  updateLightUI();
  if (!scene) window.scrollTo({ top: 0, behavior: 'smooth' });
}
$('homeBtn').addEventListener('click', goHome);

/* ───────────── 관리자 ───────────── */
$('adminBtn').addEventListener('click', () => {
  $('adminPin').value = '';
  $('adminError').hidden = true;
  lockAdmin();
  adminDialog.showModal();
  setTimeout(() => $('adminPin').focus(), 60);
  if (scene) scene.setHold(0);
});

function lockAdmin() {
  adminUnlocked = false;
  $('adminLogin').hidden = false;
  $('adminPanel').hidden = true;
}
function unlockAdmin() {
  adminUnlocked = true;
  $('adminLogin').hidden = true;
  $('adminPanel').hidden = false;
  $('scriptUrlInput').value = scriptUrl();
  renderAdminList();
  renderAdminPhotoList();
  renderAdminAudioList();
  updateUploadHelp();
  loadServerList(true);
  loadEduCampaigns(true);
}
$('adminLogin').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('adminPin').value.trim() === ADMIN_PIN) {
    $('adminError').hidden = true;
    unlockAdmin();
  } else {
    $('adminError').hidden = false;
    $('adminPin').value = '';
    $('adminPin').focus();
  }
});
adminDialog.addEventListener('close', () => {
  lockAdmin();
  $('adminPin').value = '';
  $('adminError').hidden = true;
});

$('saveScriptUrl').addEventListener('click', async () => {
  const v = $('scriptUrlInput').value.trim();
  try { if (v) localStorage.setItem(SCRIPT_URL_KEY, v); else localStorage.removeItem(SCRIPT_URL_KEY); } catch (e) { /* ignore */ }
  jbServer.url = ''; jbServer.version = ''; jbServer.supportsAudio = false; jbServer.loaded = false; jbServer.audios = [];
  updateUploadHelp();
  if (v) {
    setServer("저장했어요. Google Drive 'mancheonedu' 폴더의 영상을 불러오는 중이에요…");
    await loadServerList();
  } else {
    setServer('주소를 비웠어요. 기본 영상만 표시합니다.');
  }
});
$('reloadList').addEventListener('click', () => loadServerList());
$('reloadCampaigns').addEventListener('click', () => loadEduCampaigns(false));

/* ───────────── 영상별 회람 연결 (만천초 회람서명 서버) ───────────── */
async function loadEduCampaigns(quiet) {
  const st = $('campaignState');
  if (st && !quiet) st.textContent = '만천초 회람서명 서버에서 회람 목록을 불러오는 중이에요…';
  try {
    const res = await fetchJson(EDU_STATE_URL);
    const list = Array.isArray(res && res.campaigns) ? res.campaigns : (res && res.campaign && res.campaign.campaignId ? [res.campaign] : []);
    eduCampaigns = list.filter((c) => c && c.campaignId);
    eduCampaignsLoaded = true;
    eduCampaignsError = '';
    if (st) {
      const n = eduCampaigns.filter((c) => c.active !== false).length;
      st.textContent = '만천초 회람서명 서버 연결됨 · 진행 중인 회람 ' + n + '개' + (n ? '' : ' (관리자에서 새 회람을 만들면 여기에 나타나요)');
    }
  } catch (e) {
    eduCampaignsError = e && e.message ? e.message : '오류';
    if (st) st.textContent = '회람 목록을 불러오지 못했어요 (' + eduCampaignsError + '). 잠시 후 [회람 목록 새로고침]을 눌러 주세요.';
  }
  renderCampaignControls();
  updateSignShortcut();
}

function fillCampaignSelect(sel, selectedId) {
  if (!sel) return;
  sel.replaceChildren();
  for (const o of campaignChoices(selectedId)) {
    const opt = document.createElement('option');
    opt.value = o.id; opt.textContent = o.label;
    sel.append(opt);
  }
  sel.value = String(selectedId || '');
}

function renderCampaignControls() {
  const up = $('mediaCampaign');
  if (up) fillCampaignSelect(up, up.value || '');
  const yt = $('ytCampaign');
  if (yt) fillCampaignSelect(yt, yt.value || '');
  if (adminUnlocked) renderAdminList();
}

async function setFilmCampaign(id, campaignId) {
  const f = videos.get(id);
  if (!f) return;
  campaignId = String(campaignId || '');
  if (f.base) {
    // 기본 내장 영상: 이 기기에 선택값을 저장 (기본값보다 관리자 선택값 우선)
    if (campaignId === String(DEFAULT_CAMPAIGN[id] || '')) delete campaignOverrides[id];
    else campaignOverrides[id] = campaignId;
    persistCampaignOverrides();
    refreshScenePosters();
    renderAdminList();
    return;
  }
  if (f.remote) {
    const url = scriptUrl();
    if (!url) { alert('서버 주소가 없어 회람 연결을 저장하지 못했어요.'); renderAdminList(); return; }
    try {
      const res = await fetchJson(url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'adminSetCampaign', pin: ADMIN_PIN, id: f.driveId || id, campaignId }),
      });
      if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '저장하지 못했어요.');
      f.campaignId = campaignId;
      refreshScenePosters();
      renderAdminList();
    } catch (e) {
      alert('회람 연결을 저장하지 못했어요: ' + (e && e.message ? e.message : '오류')
        + '\nApps Script에 새 Code.gs(v1.1.0)를 붙여 넣고 [배포 → 배포 관리 → 편집 → 버전: 새 버전 → 배포]로 올렸는지 확인해 주세요.');
      renderAdminList();
    }
    return;
  }
  // 이 기기에만 저장된 영상(IndexedDB)
  f.campaignId = campaignId;
  try {
    const row = await tx('readonly', (s) => s.get(id));
    if (row) { row.campaignId = campaignId; await tx('readwrite', (s) => s.put(row)); }
  } catch (e) { /* ignore */ }
  refreshScenePosters();
  renderAdminList();
}

function renderAdminList() {
  const ul = $('adminList');
  if (!ul) return;
  ul.replaceChildren();
  for (const id of order) {
    const f = videos.get(id);
    const idx = order.indexOf(id);
    const li = document.createElement('li');
    const num = document.createElement('span');
    num.className = 'ord-num';
    num.textContent = (idx + 1) + '번';
    const info = document.createElement('span');
    const b = document.createElement('b'); b.textContent = f.title;
    const sm = document.createElement('small');
    sm.textContent = [f.tag, f.length, f.base ? '기본 내장' : (f.youtubeId ? 'YouTube' : (f.remote ? 'Google Drive' : '이 기기 저장'))].filter(Boolean).join(' · ');
    info.append(b, sm);
    li.append(num, info);
    // 영상별 연결할 회람 선택
    {
      const curCid = getFilmCampaign(id);
      const wrap = document.createElement('label');
      wrap.className = 'camp-pick';
      const cap = document.createElement('span'); cap.textContent = '연결할 회람';
      const sel = document.createElement('select');
      sel.className = 'camp-select';
      sel.setAttribute('aria-label', f.title + ' — 연결할 회람');
      for (const o of campaignChoices(curCid)) {
        const opt = document.createElement('option');
        opt.value = o.id; opt.textContent = o.label;
        sel.append(opt);
      }
      sel.value = curCid;
      sel.addEventListener('change', () => setFilmCampaign(id, sel.value));
      wrap.append(cap, sel);
      li.append(wrap);
    }
    if (f.base) {
      const em = document.createElement('em'); em.textContent = '기본'; li.append(em);
    } else {
      const em = document.createElement('em'); em.textContent = f.youtubeId ? 'YouTube' : (f.remote ? 'Drive' : '이 기기'); li.append(em);
    }
    // 전시 순서 변경 (▲ 앞으로 / ▼ 뒤로) — 목록·3D 복도·바로 보기 침이 함께 바뀐다
    const ords = document.createElement('div');
    ords.className = 'ord-btns';
    const up = document.createElement('button');
    up.type = 'button'; up.className = 'ord'; up.textContent = '▲';
    up.title = '앞으로 이동'; up.setAttribute('aria-label', f.title + ' 앞으로 이동');
    up.disabled = idx === 0;
    up.addEventListener('click', () => moveFilm(id, -1));
    const down = document.createElement('button');
    down.type = 'button'; down.className = 'ord'; down.textContent = '▼';
    down.title = '뒤로 이동'; down.setAttribute('aria-label', f.title + ' 뒤로 이동');
    down.disabled = idx === order.length - 1;
    down.addEventListener('click', () => moveFilm(id, 1));
    ords.append(up, down);
    li.append(ords);
    // 전시 중인 영상 제목 수정 — 목록 항목 안에 입력창을 열어 저장한다
    const retitle = document.createElement('button');
    retitle.type = 'button'; retitle.className = 'retitle'; retitle.textContent = '✏️ 제목 수정';
    retitle.setAttribute('aria-label', f.title + ' 제목 수정');
    retitle.setAttribute('aria-expanded', 'false');
    retitle.addEventListener('click', () => openTitleEditor(li, id, retitle));
    li.append(retitle);
    // 기본 내장 영상도 이 기기에서 숨길 수 있다(파일은 그대로 두고 복도에서만 가림)
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'danger'; del.textContent = '삭제';
    del.setAttribute('aria-label', f.title + ' 삭제');
    del.addEventListener('click', () => removeFilm(id));
    li.append(del);
    ul.append(li);
  }
  const wrap = $('restoreHiddenWrap');
  if (wrap) wrap.hidden = hiddenBase.size === 0;
}

$('restoreHidden').addEventListener('click', restoreHiddenBase);

/* ───────────── 관리자: 전시 중인 영상 제목 수정 ───────────── */
/** 목록 항목 안에 인라인 입력창을 연다.
    window.prompt 는 모바일 웹뷰에서 막히는 경우가 있어 쓰지 않는다. */
function openTitleEditor(li, id, trigger) {
  const f = videos.get(id);
  if (!f || !li) return;
  const opened = li.querySelector('.title-edit');
  if (opened) {
    const i = opened.querySelector('input');
    if (i) { i.focus(); i.select(); }
    return;
  }
  const box = document.createElement('div');
  box.className = 'title-edit';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'title-edit-input';
  input.maxLength = 60;
  input.value = f.title;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', '새 영상 제목');
  const save = document.createElement('button');
  save.type = 'button'; save.className = 'title-save'; save.textContent = '저장';
  const cancel = document.createElement('button');
  cancel.type = 'button'; cancel.className = 'title-cancel'; cancel.textContent = '취소';
  const note = document.createElement('p');
  note.className = 'title-edit-note'; note.hidden = true; note.setAttribute('role', 'status');
  box.append(input, save, cancel, note);
  li.append(box);
  if (trigger) trigger.setAttribute('aria-expanded', 'true');

  const close = () => {
    box.remove();
    if (trigger) { trigger.setAttribute('aria-expanded', 'false'); trigger.focus(); }
  };
  const commit = async () => {
    const t = input.value.replace(/\s+/g, ' ').trim();
    if (!t) {
      note.hidden = false; note.setAttribute('role', 'alert');
      note.textContent = '제목을 입력해 주세요.';
      input.focus();
      return;
    }
    save.disabled = true; cancel.disabled = true; input.disabled = true;
    save.textContent = '저장 중…';
    note.hidden = false; note.setAttribute('role', 'status');
    note.textContent = '제목을 저장하고 있어요…';
    const res = await renameFilm(id, t);
    if (res && res.ok) { close(); return; }  // refreshAll → 목록·3D 명판·칩이 새 제목으로 다시 그려진다
    save.disabled = false; cancel.disabled = false; input.disabled = false;
    save.textContent = '저장';
    note.setAttribute('role', 'alert');
    note.textContent = (res && res.message) || '제목을 저장하지 못했어요.';
    input.focus();
    input.select();
  };
  save.addEventListener('click', commit);
  cancel.addEventListener('click', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  setTimeout(() => { input.focus(); input.select(); }, 30);
}

/** 바뀐 제목을 3D 액자 명판·바로 보기 칩·시청 창·관리자 목록에 즉시 반영 */function applyRenamedTitle(id, title) {
  const f = videos.get(id);
  if (f) f.title = title;
  if (currentFilm === id) $('filmTitle').textContent = title;
  refreshAll();
}

/** 제목 저장 방식 — 기본 내장: 이 기기(localStorage) · Drive·YouTube: Apps Script(adminRenameVideo)
    · 이 기기 저장(IndexedDB): 그 영상 기록 */
async function renameFilm(id, title) {
  const f = videos.get(id);
  if (!f) return { ok: false, message: '영상을 찾지 못했어요.' };
  const t = String(title || '').replace(/\s+/g, ' ').trim();
  if (!t) return { ok: false, message: '제목을 입력해 주세요.' };
  if (t === f.title) return { ok: true, title: t };

  if (f.base) {
    const def = BASE_VIDEOS.find((b) => b.id === id);
    if (def && t === def.title) delete titleOverrides[id];
    else titleOverrides[id] = t;
    persistTitleOverrides();
    applyRenamedTitle(id, t);
    showAdminToast('✅ 제목을 "' + t + '"(으)로 저장했어요.');
    return { ok: true, title: t };
  }

  if (f.remote) {
    const url = scriptUrl();
    if (!url) return { ok: false, message: 'Apps Script 주소가 없어 제목을 저장하지 못했어요. 관리자 화면에서 주소를 먼저 저장해 주세요.' };
    try {
      const res = await fetchJson(url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'adminRenameVideo', pin: ADMIN_PIN, id: f.driveId || id.replace(/^drive:/, ''), title: t }),
      });
      if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '저장하지 못했어요.');
      const saved = String(res.title || '').replace(/\s+/g, ' ').trim() || t;
      applyRenamedTitle(id, saved);
      showAdminToast('✅ 제목을 "' + saved + '"(으)로 저장했어요.');
      return { ok: true, title: saved };
    } catch (e) {
      let msg = (e && e.message ? e.message : '오류');
      if (!/비밀번호/.test(msg)) {
        msg += '\n\nApps Script에 새 Code.gs(v1.4.0)를 붙여 넣고 [배포 → 배포 관리 → 편집(연필) → 버전: 새 버전 → 배포]로 올렸는지 확인해 주세요.';
      }
      return { ok: false, message: msg };
    }
  }

  /* 이 기기(IndexedDB)에만 저장된 영상 */
  applyRenamedTitle(id, t);
  try {
    const row = await tx('readonly', (s) => s.get(id));
    if (row) { row.title = t; await tx('readwrite', (s) => s.put(row)); }
  } catch (e) { /* 기기 저장 실패해도 화면에는 반영 */ }
  return { ok: true, title: t };
}

/* ───────────── 관리자: 전시 순서 바꾸기 (영상·사진) ───────────── */
let adminToastTimer = 0;
function showAdminToast(msg) {
  const el = $('adminToast');
  if (!el || !msg) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(adminToastTimer);
  adminToastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

/** 순서 변경 결과를 목록 아래 상태줄에 보여준다 */
function setOrderState(el, res, label) {
  if (!el) return;
  if (res && res.ok) {
    el.classList.add('order-state-ok');
    el.textContent = res.local
      ? '✅ ' + label + ' 순서를 이 기기에 저장했어요. Apps Script v1.4.0을 배포하면 모든 교직원 화면에도 같은 순서로 보여요.'
      : '✅ ' + label + ' 순서를 저장했어요. 모든 교직원 화면에 같은 순서로 보여요.';
    showAdminToast('✅ ' + label + ' 순서가 저장됐어요.');
  } else {
    el.classList.remove('order-state-ok');
    el.textContent = label + ' 순서를 서버에 저장하지 못했어요'
      + (res && res.message ? ' (' + res.message + ')' : '') + ' — 이 기기에서는 바뀐 순서로 보여요.';
  }
}

$('adminDoneBtn')?.addEventListener('click', async () => {
  const btn = $('adminDoneBtn');
  const st = $('adminDoneState');
  if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
  try {
    const [vr, pr] = await Promise.all([saveVideoOrder(), savePhotoOrder()]);
    if (vr && vr.ok) setOrderState($('orderState'), vr, '영상');
    if (pr && pr.ok) setOrderState($('photoOrderState'), pr, '사진');
    const allOk = (!vr || vr.ok) && (!pr || pr.ok);
    if (st) {
      st.hidden = false;
      st.textContent = allOk
        ? '✅ 저장 완료! 모든 변경사항이 반영됐습니다.'
        : '⚠️ 이 기기에는 저장됐지만 일부 서버 저장에 실패했어요.';
    }
    showAdminToast(allOk ? '✅ 저장 완료! 모든 변경사항이 반영됐습니다.' : '⚠️ 일부 항목은 이 기기에만 저장됐어요.');
    setTimeout(() => {
      if (st) st.hidden = true;
      $('admin')?.close();
    }, 750);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '✅ 저장 완료'; }
  }
});

/** 영상을 한 칸 앞(–1)/뒤(+1)으로 옮기고 화면·서버에 반영 */
function moveFilm(id, dir) {
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return;
  const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
  refreshAll();
  saveVideoOrder().then((res) => setOrderState($('orderState'), res, '영상'));
}

/** 영상 순서 서버 저장(adminReorder) + 이 기기 순서 저장 */
async function saveVideoOrder() {
  saveOrderIds(ORDER_KEY, [...order]);
  const ids = order.map((id) => videos.get(id)).filter((f) => f && (f.driveId || f.remote))
    .map((f) => f.driveId || String(f.id).replace(/^drive:/, ''));
  const url = scriptUrl();
  if (!url || !ids.length) return { ok: true, local: true };
  try {
    const res = await fetchJson(url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'adminReorder', pin: ADMIN_PIN, kind: 'video', ids }),
    });
    if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '순서를 저장하지 못했어요.');
    return { ok: true };
  } catch (e) {
    return { ok: false, message: e && e.message ? e.message : '오류' };
  }
}

/** 사진을 한 칸 앞(–1)/뒤(+1)으로 옮기고 갤러리·서버에 반영 */
function movePhoto(id, dir) {
  const i = photos.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= photos.length) return;
  const tmp = photos[i]; photos[i] = photos[j]; photos[j] = tmp;
  syncGallery();   // 3D 갤러리 액자 순서 + 관리자 목록 갱신
  savePhotoOrder().then((res) => setOrderState($('photoOrderState'), res, '사진'));
}

/** 사진 순서 서버 저장(adminReorder kind:'photo') + 이 기기 순서 저장 */
async function savePhotoOrder() {
  saveOrderIds(PHOTO_ORDER_KEY, photos.map((p) => p.id));
  const ids = photos.filter((p) => p.driveId).map((p) => p.driveId);
  const url = scriptUrl();
  if (!url || !ids.length) return { ok: true, local: true };
  try {
    const res = await fetchJson(url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'adminReorder', pin: ADMIN_PIN, kind: 'photo', ids }),
    });
    if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '순서를 저장하지 못했어요.');
    return { ok: true };
  } catch (e) {
    return { ok: false, message: e && e.message ? e.message : '오류' };
  }
}

/* 숨겼던 기본 영상을 원래 순서로 되살린다 */
function restoreHiddenBase() {
  if (hiddenBase.size === 0) return;
  const rest = order.filter((id) => !BASE_VIDEOS.some((b) => b.id === id));
  order.length = 0;
  for (const b of BASE_VIDEOS) {
    if (!videos.has(b.id)) videos.set(b.id, baseFilm(b));
    order.push(b.id);
  }
  for (const id of rest) order.push(id);
  hiddenBase.clear();
  persistHiddenBase();
  refreshAll();
}

function dropFilm(id) {
  const f = videos.get(id);
  if (!f) return;
  if (f.local && f.src && f.src.startsWith('blob:')) { try { URL.revokeObjectURL(f.src); } catch (e) { /* ignore */ } }
  videos.delete(id);
  const i = order.indexOf(id);
  if (i >= 0) order.splice(i, 1);
  if (watched[id]) { delete watched[id]; persistWatched(); }
  if (nearFilm === id) nearFilm = null;
  refreshAll();
  updateNearHint();
}

async function removeFilm(id) {
  const f = videos.get(id);
  if (!f) return;
  if (f.base) {
    // 기본 내장 영상: 서버·파일은 건드리지 않고 이 기기 화면에서만 숨긴다
    if (!confirm('「' + f.title + '」 포스터를 복도에서 숨길까요?\n(관리자 화면에서 다시 보이게 할 수 있어요.)')) return;
    hiddenBase.add(id);
    persistHiddenBase();
    dropFilm(id);
    return;
  }
  if (!confirm('「' + f.title + '」 포스터를 삭제할까요?')) return;
  if (f.remote) {
    const url = scriptUrl();
    if (!url) { alert('서버 주소가 없어 Drive 영상을 삭제하지 못했어요.'); return; }
    try {
      const res = await fetchJson(url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'adminDelete', pin: ADMIN_PIN, id: f.driveId || id }),
      });
      if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '삭제하지 못했어요.');
    } catch (e) {
      alert('Drive 영상을 삭제하지 못했어요: ' + (e && e.message ? e.message : '오류'));
      return;
    }
  } else {
    try { await tx('readwrite', (s) => s.delete(id)); } catch (e) { /* ignore */ }
  }
  dropFilm(id);
}

$('mediaFile').addEventListener('change', () => {
  const f = $('mediaFile').files[0];
  if (f) {
    $('mediaTitle').value = cleanTitleFromFile(f.name).slice(0, 42);
    if (!$('mediaTag').value.trim()) $('mediaTag').value = '추가 교육영상';
  }
});

$('uploadForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = $('mediaFile').files[0];
  const title = $('mediaTitle').value.trim();
  const tag = $('mediaTag').value.trim() || '추가 교육영상';
  const campaignId = ($('mediaCampaign') && $('mediaCampaign').value) || '';
  const st = $('uploadStatus');
  const button = $('submitMedia');
  if (!file || !title) { st.textContent = '영상 파일과 포스터 제목을 모두 입력해 주세요.'; return; }
  if (order.length >= MAX_FILMS) { st.textContent = `영상은 모두 ${MAX_FILMS}편까지 전시할 수 있어요.`; return; }
  if (!/\.(mp4|webm)$/i.test(file.name)) { st.textContent = 'MP4 또는 WebM 영상을 선택해 주세요.'; return; }
  if (file.size > 25 * 1024 * 1024) { st.textContent = '영상이 ' + (file.size / 1048576).toFixed(1) + 'MB예요. 25MB 이하로 줄여 올려 주세요.'; return; }
  button.disabled = true;
  const url = scriptUrl();
  try {
    st.textContent = '영상 화면을 뽑는 중이에요…';
    const [poster, length] = await thumbnail(file);
    if (url) {
      st.textContent = "Google Drive 'mancheonedu' 폴더로 올리는 중이에요… (영상이 크면 1분 정도 걸려요)";
      const base64 = await fileToBase64(file);
      const res = await fetchJson(url, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'adminUpload', pin: ADMIN_PIN, title, category: tag, durationLabel: length,
          mimeType: file.type || 'video/mp4', fileName: file.name, posterDataUrl: poster, videoBase64: base64, campaignId,
        }),
      });
      if (!res || res.ok !== true) throw new Error(res && res.message ? res.message : '업로드하지 못했어요.');
      const v = res.video || { id: res.id, driveFileId: res.driveFileId, title, category: tag, durationLabel: length, posterDataUrl: poster, fileName: file.name, campaignId };
      const r = addRemoteVideo(v);
      if (r === 'added' || r === 'exists') {
        st.textContent = "Google Drive 'mancheonedu' 폴더에 올리고 복도에 포스터를 걸었어요. 모든 교직원 화면에도 표시됩니다.";
      } else {
        st.textContent = 'Google Drive에는 올라갔지만 이미 같은 영상이 전시 중이라 새로 추가하지 않았어요.';
      }
      refreshAll();
    } else {
      const row = { id: 'local:' + crypto.randomUUID(), title, tag, length, poster, data: file, fileName: file.name, campaignId };
      await tx('readwrite', (s) => s.add(row));
      addAndRefreshLocal(row);
      st.textContent = '이 기기(브라우저)에만 저장했어요. Apps Script URL을 연결하면 Google Drive ‘mancheonedu’ 폴더에 올라가 모든 교직원 화면에 보입니다.';
    }
    $('uploadForm').reset();
    $('mediaTag').value = '추가 교육영상';
    fillCampaignSelect($('mediaCampaign'), '');
  } catch (err) {
    st.textContent = err && err.message && err.message.includes('영상에서') ? err.message : '올리지 못했어요: ' + (err && err.message ? err.message : '오류');
  } finally {
    button.disabled = false;
    if (adminUnlocked) { updateUploadHelp(); }
  }
});

/* ───────────── 초기화 ───────────── */
updateUserUI();
if (state.profile.name) {
  entered = true;
  $('entryOverlay').hidden = true;
} else {
  openEntry(false);
}
restoreListCache();
bootScene();
renderChips();
updateBadge();
initJukebox();
loadLocalVideos();
loadLocalPhotos();
loadServerList(true);
loadEduCampaigns(true);

window.__academyApp = {
  getState: () => ({
    profile: { ...state.profile }, entered, nearFilm, order: [...order],
    watched: { ...watched }, scriptUrl: scriptUrl(), serverVideoCount,
    photos: photos.map((p) => ({ id: p.id, title: p.title, driveId: p.driveId || '', hasSrc: !!p.src })),
  }),
  openFilm,
  openArt,
  youtubeIdFrom: (s) => youtubeIdFrom(s),
  resetWatched: (id) => resetWatched(id),
  resetAllWatched: (silent) => resetAllWatched(silent),
  jukebox: {
    open: openJukebox,
    playIndex: (i) => jbPlayIndex(i),
    toggle: jbToggle,
    pause: jbPause,
    next: () => jbNext(false),
    prev: jbPrev,
    getState: () => ({
      index: jb.index, title: (JUKEBOX_TRACKS[jb.index] || {}).title || '',
      playing: jb.playing, loading: jb.loading, shuffle: jb.shuffle, loop: jb.loop,
      volume: jb.volume, loadedId: jb.loadedId, error: jb.error,
      tracks: JUKEBOX_TRACKS.length, cached: jbCache.size,
      readyState: jukeboxAudio.readyState, currentTime: jukeboxAudio.currentTime,
      duration: jukeboxAudio.duration, paused: jukeboxAudio.paused,
      blobSrc: /^blob:/.test(jukeboxAudio.src), dialogOpen: jukeboxDialog.open,
      server: { url: jbServer.url, version: jbServer.version, supportsAudio: jbServer.supportsAudio, loaded: jbServer.loaded, media: jbMediaServer() },
    }),
    get tracks() { return JUKEBOX_TRACKS.map((t) => ({ id: t.id, title: t.title, artist: t.artist, dur: t.dur, remote: !!t.remote, playable: t.playable !== false })); },
    get server() { return { url: jbServer.url, version: jbServer.version, supportsAudio: jbServer.supportsAudio, loaded: jbServer.loaded, count: jbServer.audios.length, media: jbMediaServer() }; },
    adoptAudios: (audios) => jbApplyServerAudios(audios),
    reload: () => loadServerList(true),
    remove: (id) => removeAudioTrack(id),
  },
};
