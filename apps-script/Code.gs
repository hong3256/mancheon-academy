/**
 * 만천초 영상 교육원 — Google Apps Script 빌드 (v1.4.0)
 * ------------------------------------------------------------------
 * Google Drive의 'mancheonedu' 폴더에 교직원이 올려 둔 영상 파일을
 * 그대로 목록(?action=list)으로 읽어 와 3D 복도에 자동으로 전시합니다.
 * v1.2.0 부터는 같은 폴더의 사진 파일(image/*)도 함께 내려 복도 반대편
 * 사진 갤러리 스탠드에 전시합니다.
 * v1.3.0 부터는 주크박스 음악 폴더(hongpage_music)의 오디오 파일을
 * ?action=list 의 audios 로 함께 내려 주고, ?action=media 로 파일을
 * base64 로 돌려주며(JSONP callback 지원), 관리자 화면에서 음악을
 * 올리고(adminUploadAudio) 지울(adminDelete) 수 있습니다.
 * v1.4.0 부터는 전시 중인 영상의 제목을 관리자 화면에서 바꿀 수 있습니다
 * (adminRenameVideo). 제목은 Drive 파일 설명(description)의 JSON 중
 * title 에 저장하고, 파일 이름은 건드리지 않습니다. ?action=list 는
 * 설명의 title 을 파일 이름보다 먼저 읽어 내려 줍니다.
 *
 * 기본 폴더: FOLDER_ID = 1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k
 *  - 폴더 ID로 열지 못하면 이름 'mancheonedu' → 'macheonedu'(자칭 오타) 순서로
 *    폴더를 찾고, 그래도 없으면 'mancheonedu' 폴더를 새로 만듭니다.
 *
 * 지원 동작
 *  GET  ?action=ping   → { ok:true, version:'1.4.0', ... }
 *  GET  ?action=list   → { ok:true, version:'1.4.0', videos:[ {..., campaignId} ], photos:[ {...} ], audios:[ {...} ] }
 *  GET  ?action=media&id=<파일id>[&callback=<jsonp>]
 *       → { ok:true, data:{ id, name, mimeType, size, base64 } }  (3.5MB 이하 오디오만)
 *  POST { action:'adminCheck',  pin }
 *  POST { action:'adminUpload', pin, title, category, durationLabel, mimeType,
 *         fileName, posterDataUrl, videoBase64, campaignId }
 *  POST { action:'adminUploadPhoto', pin, title, fileName, mimeType, imageBase64 }
 *       → 사진을 'mancheonedu' 폴더에 올리고 ?action=list 의 photos 에 넣습니다
 *  POST { action:'adminUploadAudio', pin, title, artist, fileName, mimeType, audioBase64 }
 *       → 음악을 'hongpage_music' 폴더에 올리고 ?action=list 의 audios 에 넣습니다
 *       설명에는 { kind:'audio', title, artist } 를 JSON 으로 저장합니다
 *  POST { action:'adminAddYoutube', pin, title, youtubeUrl, youtubeId, category, campaignId }
 *       → 'mancheonedu' 폴더에 유튜브 메타 JSON(text/plain) 파일을 만들고
 *         ?action=list 의 videos 에 youtubeId 로 함께 내려보냅니다
 *  POST { action:'adminSetCampaign', pin, id, campaignId }  → 영상에 연결할 회람 변경
 *  POST { action:'adminRenameVideo', pin, id, title }
 *       → 전시 중인 영상의 제목만 바꿉니다. Drive 설명 JSON 의 title 을 고치고
 *         (유튜브 메타 파일은 본문 JSON 의 title 도 함께) 파일 이름은 그대로 둡니다.
 *         → { ok:true, id, title }
 *  POST { action:'adminReorder', pin, kind, ids }
 *       → 전시 순서 바꾸기. kind 는 'video' | 'photo', ids 는 화면에 보이는 순서의 id 배열.
 *         스크립트 속성 VIDEO_ORDER / PHOTO_ORDER 에 JSON 으로 저장하고
 *         ?action=list 가 그 순서대로 내려 줍니다. → { ok:true, kind, count }
 *  POST { action:'adminDelete', pin, id }   → (영상·사진·음악·유튜브 모두) 휴지통으로 이동
 *
 * 영상에 연결할 회람(campaignId)은 Drive 파일 설명에 JSON으로 저장합니다:
 *   file.setDescription(JSON.stringify({ campaignId: '2026-safety-01' }))
 * (예전 버전은 설명에 제목만 글자로 저장했는데, 그런 파일은 campaignId 없음으로 읽습니다.)
 *
 * 배포 방법
 *  1) https://script.google.com → 새 프로젝트 → 이 파일 내용을 붙여 넣습니다.
 *  2) (권장) 프로젝트 설정 → 스크립트 속성
 *       ADMIN_PIN  = 0629            (없으면 기본값 0629 사용)
 *       FOLDER_ID  = 1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k  (없으면 아래 기본값 사용)
 *  3) 배포 → 새 배포 → 유형 '웹 앱'
 *       - 다음 사용자로 실행: 나
 *       - 액세스 권한: 모든 사용자
 *  4) 나온 /exec 주소를 '만천초 영상 교육원' 페이지의
 *     🔐 관리자 → Apps Script URL 칸에 넣습니다. (또는 app.js의 SCRIPT_URL 상수)
 *  5) 이미 배포한 적이 있으면 [배포 → 배포 관리 → 편집(연필) → 버전: 새 버전 → 배포]로
 *     올리면 /exec 주소는 그대로이고 새 기능이 적용됩니다.
 */

var VERSION = '1.4.0';

/* 사용자 드라이브의 'mancheonedu' 폴더 (기본 폴더) */
var FOLDER_ID = '1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k';
var FOLDER_NAMES = ['mancheonedu', 'macheonedu'];

/* 주크박스 음악 폴더(hongpage_music) — hongpage 서버와 같은 폴더를 씁니다. */
var MUSIC_FOLDER_ID = '1y0-0RS9H_TuyoOcZGECBH2ycdR8ebe0t';
var MUSIC_FOLDER_NAMES = ['hongpage_music'];
/* 재생(media)은 3.5MB 이하 파일만 — JSONP 로 base64 를 받아야 해서 그 이상은 너무 큽니다. */
var MAX_AUDIO_BYTES = 3670016;      // 3.5MB
var MAX_AUDIO_UPLOAD_BYTES = MAX_AUDIO_BYTES;

var ADMIN_PIN_FALLBACK = '0629';
var ADMIN_PIN_PROP = 'ADMIN_PIN';
/* 관리자가 정한 전시 순서(파일 id 배열 JSON) — adminReorder 가 저장 */
var VIDEO_ORDER_PROP = 'VIDEO_ORDER';
var PHOTO_ORDER_PROP = 'PHOTO_ORDER';
var TZ = 'Asia/Seoul';

var VIDEO_MIMES = {
  'video/mp4': true,
  'video/webm': true,
  'video/quicktime': true,
  'video/x-m4v': true,
  'video/3gpp': true,
  'video/x-matroska': true
};

var IMAGE_MIMES = {
  'image/jpeg': true,
  'image/jpg': true,
  'image/png': true,
  'image/webp': true,
  'image/gif': true,
  'image/heic': true,
  'image/heif': true
};

var AUDIO_MIMES = {
  'audio/mpeg': true,
  'audio/mp3': true,
  'audio/mp4': true,
  'audio/x-m4a': true,
  'audio/m4a': true,
  'audio/aac': true,
  'audio/wav': true,
  'audio/x-wav': true,
  'audio/wave': true,
  'audio/ogg': true,
  'audio/oga': true,
  'audio/flac': true,
  'audio/x-flac': true,
  'audio/opus': true,
  'audio/webm': true
};

/* ============================================================
 * 진입점
 * ============================================================ */
function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = jsonpCallback_(p.callback);
  try {
    var action = String(p.action || 'ping').trim();
    if (action === 'ping') {
      return ok_({ version: VERSION, folder: folderInfo_(), audioFolder: musicFolderInfo_() }, cb);
    }
    if (action === 'list') {
      return ok_({ version: VERSION, videos: listVideos_(), photos: listPhotos_(), audios: listAudios_() }, cb);
    }
    if (action === 'media') {
      return out_(mediaPayload_(p), cb);
    }
    return fail_('UNKNOWN_ACTION', '알 수 없는 요청입니다: ' + action, cb);
  } catch (err) {
    return fail_('SERVER_ERROR', errText_(err), cb);
  }
}

function doPost(e) {
  try {
    var body = parseBody_(e);
    var action = String(body.action || '').trim();
    if (!action) return fail_('BAD_REQUEST', 'action 값이 없습니다.');

    if (action === 'ping') return ok_({ version: VERSION, folder: folderInfo_(), audioFolder: musicFolderInfo_() });
    if (action === 'list') return ok_({ version: VERSION, videos: listVideos_(), photos: listPhotos_(), audios: listAudios_() });
    if (action === 'adminCheck') return adminCheck_(body);
    if (action === 'adminUpload') return adminUpload_(body);
    if (action === 'adminUploadPhoto') return adminUploadPhoto_(body);
    if (action === 'adminUploadAudio') return adminUploadAudio_(body);
    if (action === 'adminAddYoutube') return adminAddYoutube_(body);
    if (action === 'adminSetCampaign') return adminSetCampaign_(body);
    if (action === 'adminRenameVideo') return adminRenameVideo_(body);
    if (action === 'adminReorder') return adminReorder_(body);
    if (action === 'adminDelete') return adminDelete_(body);

    return fail_('UNKNOWN_ACTION', '알 수 없는 요청입니다: ' + action);
  } catch (err) {
    return fail_('SERVER_ERROR', errText_(err));
  }
}

/* ============================================================
 * 설정 / 폴더
 * ============================================================ */
function prop_(name) {
  try { return PropertiesService.getScriptProperties().getProperty(name); } catch (e) { return null; }
}
function adminPin_() {
  var p = String(prop_(ADMIN_PIN_PROP) || '').trim();
  return p || ADMIN_PIN_FALLBACK;
}
function folderId_() {
  return String(prop_('FOLDER_ID') || FOLDER_ID || '').trim();
}

/** 기본 폴더(ID) → 이름 'mancheonedu' → 'macheonedu' → 새로 생성 */
function folder_() {
  var id = folderId_();
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* ID 접근 실패 시 이름으로 탐색 */ }
  }
  for (var i = 0; i < FOLDER_NAMES.length; i++) {
    var it = DriveApp.getFoldersByName(FOLDER_NAMES[i]);
    if (it.hasNext()) return it.next();
  }
  return DriveApp.createFolder(FOLDER_NAMES[0]);
}
function folderInfo_() {
  try {
    var f = folder_();
    return { id: f.getId(), name: f.getName(), url: f.getUrl() };
  } catch (e) {
    return { id: folderId_(), name: FOLDER_NAMES[0] };
  }
}

/* ============================================================
 * 영상 목록 — 폴더 안의 모든 동영상 파일
 * ============================================================ */
function isVideoFile_(file) {
  var mime = String(file.getMimeType() || '').toLowerCase();
  if (VIDEO_MIMES[mime]) return true;
  var name = String(file.getName() || '').toLowerCase();
  return /\.(mp4|webm|mov|m4v|3gp|mkv)$/.test(name);
}

function ensurePublic_(file) {
  try {
    var access = file.getSharingAccess();
    if (access !== DriveApp.Access.ANYONE_WITH_LINK && access !== DriveApp.Access.ANYONE) {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
  } catch (e) {
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {
      /* 공유 설정이 막힌 조직도 있어 목록 자체는 반환합니다. */
    }
  }
}

/** 파일 이름 → 보기 좋은 제목 (확장자 제거, 밑줄 → 공백) */
function cleanTitle_(fileName) {
  var s = String(fileName || '').replace(/\.[A-Za-z0-9]+$/, '');
  s = s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s || '교육영상';
}

function publicRow_(file) {
  var id = file.getId();
  var name = file.getName();
  var meta = parseMeta_(file);
  return {
    id: id,
    title: metaTitle_(meta) || cleanTitle_(name),
    category: 'Google Drive',
    durationLabel: '',
    driveFileId: id,
    fileName: name,
    mimeType: file.getMimeType(),
    posterDataUrl: '',
    campaignId: campaignIdOf_(file),
    createdAt: Utilities.formatDate(file.getDateCreated(), TZ, 'yyyy-MM-dd HH:mm:ss'),
    url: 'https://drive.google.com/file/d/' + id + '/view'
  };
}

/* ============================================================
 * 전시 순서 — adminReorder 가 저장한 id 배열
 * ============================================================ */
function orderPropName_(kind) {
  return kind === 'photo' ? PHOTO_ORDER_PROP : VIDEO_ORDER_PROP;
}

/** 저장된 순서(파일 id 배열). 없으면 [] */
function savedOrder_(kind) {
  var raw = String(prop_(orderPropName_(kind)) || '').trim();
  if (!raw) return [];
  try {
    var j = JSON.parse(raw);
    return Array.isArray(j) ? j.map(function (x) { return String(x || '').trim(); }) : [];
  } catch (e) { return []; }
}

/** 'photo:' · 'yt:' · 'drive:' 같은 접두사를 떼어 비교 가능한 키로 */
function orderKey_(id) {
  return String(id || '').trim().replace(/^(photo:|yt:|drive:|audio:)/, '');
}

/** rows: [{key, row}] → 저장된 순서대로. 배열에 없는 새 항목은 기존 순서 그대로 뒤에 붙인다. */
function sortBySavedOrder_(rows, kind) {
  var order = savedOrder_(kind);
  if (!rows || !rows.length) return [];
  if (!order.length) return rows.map(function (r) { return r.row; });

  var idx = {};
  for (var i = 0; i < order.length; i++) {
    var k = orderKey_(order[i]);
    if (k && !Object.prototype.hasOwnProperty.call(idx, k)) idx[k] = i;
  }
  var known = [], rest = [];
  for (var j = 0; j < rows.length; j++) {
    var key = orderKey_(rows[j].key);
    if (Object.prototype.hasOwnProperty.call(idx, key)) known.push({ i: idx[key], row: rows[j].row });
    else rest.push(rows[j].row);
  }
  known.sort(function (a, b) { return a.i - b.i; });
  var out = [];
  for (var a = 0; a < known.length; a++) out.push(known[a].row);
  for (var b = 0; b < rest.length; b++) out.push(rest[b]);
  return out;
}

/** 'drive:' · 'yt:' 접두사가 붙은 번호도 받아 Drive 파일을 연다 */
function fileById_(id) {
  var key = String(id || '').trim();
  if (!key) return null;
  var tries = [key];
  var alt = key.replace(/^(drive:|yt:)/, '');
  if (alt !== key) tries.push(alt);
  for (var i = 0; i < tries.length; i++) {
    try { return DriveApp.getFileById(tries[i]); } catch (e) { /* 다음 후보 */ }
  }
  return null;
}

/** 작은 JSON/텍스트 파일의 본문을 JSON 으로 읽는다. 아니면 null */
function readJsonBody_(file) {
  try {
    if (Number(file.getSize()) > 16384) return null;
    var txt = String(file.getBlob().getDataAsString() || '').trim();
    if (!txt) return null;
    var j = JSON.parse(txt);
    return (j && typeof j === 'object') ? j : null;
  } catch (e) { return null; }
}

/** Drive 파일 설명(description)의 JSON 을 읽는다. JSON 이 아니거나 없으면 null.
    (예전 버전은 설명에 제목을 글자로만 저장했는데, 그런 파일은 null 로 읽힙니다.) */
function parseMeta_(file) {
  var raw = '';
  try { raw = String(file.getDescription() || '').trim(); } catch (e) { raw = ''; }
  if (!raw) return null;
  var j = null;
  try { j = JSON.parse(raw); } catch (e) { return null; }
  return (j && typeof j === 'object') ? j : null;
}

/** 설명 JSON 의 제목(관리자가 바꾼 제목) — 없으면 '' */
function metaTitle_(meta) {
  if (!meta) return '';
  return String(meta.title || '').replace(/\s+/g, ' ').trim();
}

/** Drive 파일 설명에서 연결된 회람 id를 읽습니다. { "campaignId": "..." } */
function campaignIdOf_(file) {
  try {
    var raw = String(file.getDescription() || '').trim();
    if (!raw) return '';
    try {
      var j = JSON.parse(raw);
      if (j && typeof j === 'object') return String(j.campaignId || '').trim();
    } catch (e) {
      /* 예전 버전은 설명에 제목을 글자그대로 저장했습니다. */
    }
  } catch (e) { /* 무시 */ }
  return '';
}

/** 파일 설명에 연결할 회람 id를 JSON으로 저장합니다.
    유튜브 메타 파일(kind:'youtube')은 종류·제목·영상 ID 를 잃지 않도록 합쳐서 저장합니다. */
function setCampaignIdOnFile_(file, campaignId) {
  var cid = String(campaignId || '').trim();
  var desc = null;
  try { desc = JSON.parse(String(file.getDescription() || '').trim()); } catch (e) { desc = null; }
  if (desc && typeof desc === 'object' && desc.kind === 'youtube') {
    desc.campaignId = cid;
    file.setDescription(JSON.stringify(desc));
    try { file.setContent(JSON.stringify(desc, null, 2)); } catch (e) { /* 본문 갱신 실패해도 설명으로 동작 */ }
    return cid;
  }
  file.setDescription(JSON.stringify({ campaignId: cid }));
  return cid;
}

function listVideos_() {
  var folder = folder_();
  var rows = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed()) continue;
      if (isVideoFile_(f)) {
        ensurePublic_(f);
        rows.push({ at: f.getDateCreated().getTime(), row: publicRow_(f) });
        continue;
      }
      /* 유튜브 메타 파일(kind:'youtube')도 영상으로 같이 내려준다 */
      var yt = youtubeMetaOf_(f);
      if (yt) {
        ensurePublic_(f);
        rows.push({ at: f.getDateCreated().getTime(), row: youtubeRow_(f, yt) });
      }
    } catch (e) { /* 개별 파일 오류는 건너뜀 */ }
  }
  rows.sort(function (a, b) { return a.at - b.at; });
  /* 관리자가 정한 순서(adminReorder)가 있으면 그 순서대로 */
  return sortBySavedOrder_(rows.map(function (r) { return { key: r.row.id, row: r.row }; }), 'video');
}

/* ============================================================
 * 유튜브 영상 — 'mancheonedu' 폴더의 메타 JSON 파일
 * ============================================================ */
/** 유튜브 주소 → 11자리 영상 ID */
function youtubeIdFrom_(text) {
  var s = String(text || '').trim();
  if (!s) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  var m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i.exec(s);
  return m ? m[1] : '';
}

/** 파일 설명(또는 본문)의 { kind:'youtube', ... } 를 읽는다. 아니면 null */
function youtubeMetaOf_(file) {
  var raw = '';
  try { raw = String(file.getDescription() || '').trim(); } catch (e) { raw = ''; }
  var j = null;
  if (raw) {
    try { j = JSON.parse(raw); } catch (e) { j = null; }
  }
  if (!j || typeof j !== 'object' || j.kind !== 'youtube') {
    /* 설명이 지워진 경우 본문에서 한 번 더 읽어 본다 */
    try {
      var name = String(file.getName() || '').toLowerCase();
      if (!/\.(json|txt)$/.test(name)) return null;
      if (Number(file.getSize()) > 8192) return null;
      var body = String(file.getBlob().getDataAsString() || '').trim();
      j = JSON.parse(body);
    } catch (e2) { return null; }
    if (!j || typeof j !== 'object' || j.kind !== 'youtube') return null;
  }
  var vid = String(j.youtubeId || youtubeIdFrom_(j.url || '')).trim();
  if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return null;
  return {
    title: String(j.title || '').trim(),
    category: String(j.category || '유튜브').trim(),
    campaignId: String(j.campaignId || '').trim(),
    youtubeId: vid,
    url: String(j.url || ('https://www.youtube.com/watch?v=' + vid)).trim()
  };
}

function youtubeRow_(file, meta) {
  var id = file.getId();
  return {
    id: 'yt:' + id,
    driveFileId: id,
    kind: 'youtube',
    youtubeId: meta.youtubeId,
    youtubeUrl: meta.url,
    title: meta.title || cleanTitle_(file.getName()),
    category: meta.category || '유튜브',
    durationLabel: '',
    driveFileId: id,
    fileName: file.getName(),
    mimeType: 'video/youtube',
    posterDataUrl: 'https://i.ytimg.com/vi/' + meta.youtubeId + '/hqdefault.jpg',
    campaignId: meta.campaignId || '',
    createdAt: Utilities.formatDate(file.getDateCreated(), TZ, 'yyyy-MM-dd HH:mm:ss'),
    url: meta.url
  };
}

/** 관리자: 유튜브 주소로 영상을 등록합니다(메타 JSON 파일 생성). */
function adminAddYoutube_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');

  var title = String(body.title || '').trim();
  var youtubeUrl = String(body.youtubeUrl || body.url || '').trim();
  var youtubeId = String(body.youtubeId || '').trim() || youtubeIdFrom_(youtubeUrl);
  var category = String(body.category || '유튜브').trim() || '유튜브';
  var campaignId = String(body.campaignId || '').trim();

  if (!title) return fail_('BAD_REQUEST', '영상 제목이 없습니다.');
  if (!/^[A-Za-z0-9_-]{11}$/.test(youtubeId)) {
    return fail_('BAD_YOUTUBE', '유튜브 주소에서 영상 ID를 찾지 못했습니다.');
  }

  var folder = folder_();
  var meta = {
    kind: 'youtube',
    title: title,
    category: category,
    youtubeId: youtubeId,
    url: youtubeUrl || ('https://www.youtube.com/watch?v=' + youtubeId),
    campaignId: campaignId,
    createdAt: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss')
  };
  var fileName = 'youtube-' + youtubeId + '-' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmmss') + '.json';
  var file;
  try {
    file = folder.createFile(Utilities.newBlob(JSON.stringify(meta, null, 2), MimeType.PLAIN_TEXT, fileName));
  } catch (e) {
    return fail_('UPLOAD_FAILED', '유튜브 영상 정보를 저장하지 못했습니다: ' + errText_(e));
  }
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* 무시 */ }
  /* 목록은 설명(description)의 JSON 을 먼저 읽고, 설명이 없으면 본문을 읽는다 */
  try { file.setDescription(JSON.stringify(meta)); } catch (e) { /* 무시 */ }

  return ok_({ video: youtubeRow_(file, meta), youtubeId: youtubeId, driveFileId: file.getId() });
}

/* ============================================================
 * 사진 갤러리 — 폴더 안의 이미지 파일
 * ============================================================ */
function isImageFile_(file) {
  var mime = String(file.getMimeType() || '').toLowerCase();
  if (IMAGE_MIMES[mime]) return true;
  var name = String(file.getName() || '').toLowerCase();
  return /\.(jpe?g|png|webp|gif|heic|heif)$/.test(name);
}

function photoTitleOf_(file) {
  try {
    var raw = String(file.getDescription() || '').trim();
    if (raw) {
      var j = JSON.parse(raw);
      if (j && typeof j === 'object' && j.title) return String(j.title).trim();
    }
  } catch (e) { /* 무시 */ }
  return cleanTitle_(file.getName());
}

function photoRow_(file) {
  var id = file.getId();
  var name = file.getName();
  return {
    id: 'photo:' + id,
    driveFileId: id,
    title: photoTitleOf_(file),
    fileName: name,
    mimeType: file.getMimeType(),
    createdAt: Utilities.formatDate(file.getDateCreated(), TZ, 'yyyy-MM-dd HH:mm:ss'),
    url: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1280',
    viewUrl: 'https://drive.google.com/file/d/' + id + '/view'
  };
}

function listPhotos_() {
  var folder = folder_();
  var files = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed()) continue;
      if (!isImageFile_(f)) continue;
      ensurePublic_(f);
      files.push(f);
    } catch (e) { /* 개별 파일 오류는 건너뜀 */ }
  }
  files.sort(function (a, b) { return a.getDateCreated().getTime() - b.getDateCreated().getTime(); });
  var out = [];
  for (var i = 0; i < files.length; i++) out.push(photoRow_(files[i]));
  /* 관리자가 정한 순서(adminReorder kind:'photo')가 있으면 그 순서대로 */
  return sortBySavedOrder_(out.map(function (r) { return { key: r.id, row: r }; }), 'photo');
}

/* ============================================================
 * 주크박스 음악 — hongpage_music 폴더의 오디오 파일
 * ============================================================ */
function musicFolder_(create) {
  var id = String(prop_('MUSIC_FOLDER_ID') || MUSIC_FOLDER_ID || '').trim();
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* ID 접근 실패 시 이름으로 탐색 */ }
  }
  for (var i = 0; i < MUSIC_FOLDER_NAMES.length; i++) {
    var it = DriveApp.getFoldersByName(MUSIC_FOLDER_NAMES[i]);
    if (it.hasNext()) return it.next();
  }
  if (!create) return null;
  var f = DriveApp.createFolder(MUSIC_FOLDER_NAMES[0]);
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* 무시 */ }
  return f;
}

function musicFolderInfo_() {
  try {
    var f = musicFolder_(false);
    if (!f) return { id: MUSIC_FOLDER_ID, name: MUSIC_FOLDER_NAMES[0], found: false };
    return { id: f.getId(), name: f.getName(), url: f.getUrl(), found: true };
  } catch (e) {
    return { id: MUSIC_FOLDER_ID, name: MUSIC_FOLDER_NAMES[0], found: false };
  }
}

function isAudioFile_(file) {
  var mime = String(file.getMimeType() || '').toLowerCase();
  if (AUDIO_MIMES[mime]) return true;
  var name = String(file.getName() || '').toLowerCase();
  return /\.(mp3|m4a|mp4|aac|wav|ogg|oga|flac|opus|weba|webm)$/.test(name);
}

/** 파일 설명 JSON { kind:'audio', title, artist } — 없으면 빈 값 */
function audioMetaOf_(file) {
  var out = { title: '', artist: '' };
  try {
    var raw = String(file.getDescription() || '').trim();
    if (!raw) return out;
    var j = JSON.parse(raw);
    if (j && typeof j === 'object') {
      out.title = String(j.title || '').trim();
      out.artist = String(j.artist || '').trim();
    }
  } catch (e) { /* 설명이 JSON 이 아니면 파일명 사용 */ }
  return out;
}

function audioRow_(file) {
  var id = file.getId();
  var name = file.getName();
  var meta = audioMetaOf_(file);
  var size = Number(file.getSize()) || 0;
  return {
    id: id,
    driveFileId: id,
    kind: 'audio',
    title: meta.title || cleanTitle_(name),
    artist: meta.artist || '',
    fileName: name,
    mimeType: file.getMimeType(),
    size: size,
    sizeLabel: (size >= 1048576 ? (Math.round(size / 104857.6) / 10) + 'MB' : Math.round(size / 1024) + 'KB'),
    playable: size <= MAX_AUDIO_BYTES,
    createdAt: Utilities.formatDate(file.getDateCreated(), TZ, 'yyyy-MM-dd HH:mm:ss'),
    url: 'https://drive.google.com/file/d/' + id + '/view'
  };
}

function listAudios_() {
  var folder = musicFolder_(false);
  if (!folder) return [];
  var files = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed()) continue;
      if (!isAudioFile_(f)) continue;
      ensurePublic_(f);
      files.push(f);
    } catch (e) { /* 개별 파일 오류는 건너뜀 */ }
  }
  files.sort(function (a, b) { return a.getDateCreated().getTime() - b.getDateCreated().getTime(); });
  var out = [];
  for (var i = 0; i < files.length; i++) out.push(audioRow_(files[i]));
  return out;
}

/** ?action=media — 주크박스가 부를 수 있게 오디오를 base64 로 돌려준다 (JSONP 호환).
    구글 드라이브의 내려받기 주소는 다른 사이트(GitHub Pages)에서 <audio> 로 열면 막히기 때문에
    서버가 대신 읽어서 내려 줍니다. */
function mediaPayload_(p) {
  var id = String((p && (p.id || p.fileId)) || '').replace(/^(drive:|audio:)/, '').trim();
  if (!/^[A-Za-z0-9_-]{5,}$/.test(id)) {
    return { ok: false, code: 'BAD_ID', message: '음악 파일 번호가 올바르지 않습니다.', error: '음악 파일 번호가 올바르지 않습니다.', version: VERSION };
  }
  var file = null;
  try { file = DriveApp.getFileById(id); } catch (e) { file = null; }
  if (!file) {
    return { ok: false, code: 'NOT_FOUND', message: '음악 파일을 찾지 못했습니다.', error: '음악 파일을 찾지 못했습니다.', version: VERSION };
  }
  if (!isAudioFile_(file)) {
    return { ok: false, code: 'NOT_AUDIO', message: '주크박스에 올린 음악만 들을 수 있습니다.', error: '주크박스에 올린 음악만 들을 수 있습니다.', version: VERSION };
  }
  var size = Number(file.getSize()) || 0;
  if (size > MAX_AUDIO_BYTES) {
    return { ok: false, code: 'FILE_TOO_LARGE', message: '이 곡은 3.5MB를 넘어 재생할 수 없습니다.', error: '이 곡은 3.5MB를 넘어 재생할 수 없습니다.', version: VERSION };
  }
  var blob = file.getBlob();
  return {
    ok: true,
    version: VERSION,
    data: {
      id: id,
      name: file.getName(),
      fileName: file.getName(),
      mimeType: blob.getContentType() || 'audio/mpeg',
      size: size,
      base64: Utilities.base64Encode(blob.getBytes())
    }
  };
}

/* ============================================================
 * 관리자
 * ============================================================ */
function adminCheck_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');
  return ok_({ admin: true, version: VERSION });
}

function pinOk_(body) {
  return String((body && body.pin) || '').trim() === adminPin_();
}

function adminUpload_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');

  var title = String(body.title || '').trim();
  var category = String(body.category || 'Google Drive').trim() || 'Google Drive';
  var durationLabel = String(body.durationLabel || '').trim();
  var mimeType = String(body.mimeType || 'video/mp4').trim();
  var fileName = String(body.fileName || (title + '.mp4')).trim();
  var posterDataUrl = String(body.posterDataUrl || '');
  var videoBase64 = String(body.videoBase64 || '');
  var campaignId = String(body.campaignId || '').trim();

  if (!title) return fail_('BAD_REQUEST', '영상 제목이 없습니다.');
  if (!videoBase64) return fail_('BAD_REQUEST', '영상 파일이 없습니다.');

  var data;
  try {
    data = Utilities.base64Decode(videoBase64);
  } catch (e) {
    return fail_('BAD_REQUEST', '영상 데이터를 읽지 못했습니다.');
  }
  /* Apps Script 요청 본문 한도(50MB)와 Drive 저장 여유를 함께 고려합니다. */
  if (data.length > 45 * 1024 * 1024) {
    return fail_('FILE_TOO_LARGE', '영상이 너무 큽니다. 25MB 이하로 줄여 올려 주세요.');
  }

  var folder = folder_();
  var blob = Utilities.newBlob(data, mimeType || 'video/mp4', fileName);
  var file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    /* 공유 설정이 막힌 조직도 있어 파일 생성은 유지합니다. */
  }
  /* 연결할 회람(campaignId)은 Drive 파일 설명에 JSON으로 저장 → ?action=list 응답에 그대로 내려갑니다. */
  try { setCampaignIdOnFile_(file, campaignId); } catch (e) { /* 설명 저장 실패해도 업로드는 유지 */ }

  var fileId = file.getId();
  var createdAt = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');

  return ok_({
    id: fileId,
    video: {
      id: fileId,
      title: title,
      category: category,
      durationLabel: durationLabel,
      driveFileId: fileId,
      fileName: fileName,
      posterDataUrl: posterDataUrl,
      campaignId: campaignId,
      createdAt: createdAt,
      url: 'https://drive.google.com/file/d/' + fileId + '/view'
    },
    campaignId: campaignId,
    driveFileId: fileId,
    driveUrl: 'https://drive.google.com/file/d/' + fileId + '/view'
  });
}

/** 관리자: 사진 파일을 'mancheonedu' 폴더에 올리고 photos 목록에 추가합니다. */
function adminUploadPhoto_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');

  var title = String(body.title || '').trim();
  var fileName = String(body.fileName || (title + '.jpg')).trim();
  var mimeType = String(body.mimeType || 'image/jpeg').trim();
  var imageBase64 = String(body.imageBase64 || body.dataUrl || '');
  if (!title) return fail_('BAD_REQUEST', '사진 제목이 없습니다.');
  if (!imageBase64) return fail_('BAD_REQUEST', '사진 데이터가 없습니다.');
  imageBase64 = imageBase64.replace(/^data:[^,]*,/, '');

  var data;
  try {
    data = Utilities.base64Decode(imageBase64);
  } catch (e) {
    return fail_('BAD_REQUEST', '사진 데이터를 읽지 못했습니다.');
  }
  if (data.length > 12 * 1024 * 1024) {
    return fail_('FILE_TOO_LARGE', '사진이 너무 큽니다. 12MB 이하로 줄여 주세요.');
  }

  var folder = folder_();
  var blob = Utilities.newBlob(data, mimeType || 'image/jpeg', fileName);
  var file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) { /* 공유 설정이 막힌 조직도 있어 파일 생성은 유지 */ }
  try { file.setDescription(JSON.stringify({ kind: 'photo', title: title })); } catch (e) { /* 무시 */ }

  var row = photoRow_(file);
  row.title = title;
  return ok_({ photo: row, driveFileId: file.getId() });
}

/** 관리자: 음악 파일을 'hongpage_music' 폴더에 올리고 audios 목록에 추가합니다. */
function adminUploadAudio_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');

  var title = String(body.title || '').trim();
  var artist = String(body.artist || '').trim();
  var fileName = String(body.fileName || '').trim();
  var mimeType = String(body.mimeType || 'audio/mpeg').trim().toLowerCase();
  var audioBase64 = String(body.audioBase64 || body.dataUrl || '');

  if (!title) return fail_('BAD_REQUEST', '곡 제목이 없습니다.');
  if (!audioBase64) return fail_('BAD_REQUEST', '음악 파일이 없습니다.');
  audioBase64 = audioBase64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '');

  if (!fileName) fileName = title + '.mp3';
  if (!AUDIO_MIMES[mimeType]) {
    if (!/\.(mp3|m4a|mp4|aac|wav|ogg|oga|flac|opus|weba|webm)$/i.test(fileName)) {
      return fail_('BAD_MIME', '오디오 파일(MP3 · M4A · WAV 등)만 올릴 수 있습니다.');
    }
  }

  var data;
  try {
    data = Utilities.base64Decode(audioBase64);
  } catch (e) {
    return fail_('BAD_REQUEST', '음악 데이터를 읽지 못했습니다.');
  }
  if (!data || !data.length) return fail_('BAD_REQUEST', '음악 데이터가 비어 있습니다.');
  if (data.length > MAX_AUDIO_UPLOAD_BYTES) {
    return fail_('FILE_TOO_LARGE', '음악이 너무 큽니다. 3.5MB 이하(mp3 기준 약 3분)로 줄여 올려 주세요.');
  }

  var folder = musicFolder_(true);
  if (!folder) return fail_('NO_FOLDER', 'hongpage_music 폴더를 열지 못했습니다.');

  var file;
  try {
    file = folder.createFile(Utilities.newBlob(data, mimeType || 'audio/mpeg', fileName));
  } catch (e) {
    return fail_('UPLOAD_FAILED', '음악을 저장하지 못했습니다: ' + errText_(e));
  }
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) { /* 공유 설정이 막힌 조직도 있어 파일 생성은 유지 */ }
  try { file.setDescription(JSON.stringify({ kind: 'audio', title: title, artist: artist })); } catch (e) { /* 무시 */ }

  var row = audioRow_(file);
  row.title = title;
  row.artist = artist;
  return ok_({ audio: row, audios: listAudios_() });
}

/** 관리자: 기존 영상에 연결할 회람을 바꿉니다. */
function adminSetCampaign_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');
  var id = String(body.id || '').trim();
  if (!id) return fail_('BAD_REQUEST', 'id 값이 없습니다.');

  var file = null;
  try { file = DriveApp.getFileById(id); } catch (e) { file = null; }
  if (!file) {
    var alt = id.replace(/^drive:/, '');
    if (alt !== id) { try { file = DriveApp.getFileById(alt); } catch (e) { file = null; } }
  }
  if (!file) return fail_('NOT_FOUND', '해당 영상을 찾지 못했습니다.');

  var campaignId = String(body.campaignId || '').trim();
  try {
    setCampaignIdOnFile_(file, campaignId);
  } catch (e) {
    return fail_('SAVE_FAILED', '회람 연결을 저장하지 못했습니다: ' + errText_(e));
  }
  return ok_({ id: file.getId(), campaignId: campaignId });
}

/** 관리자: 전시 중인 영상의 순서를 저장합니다(한 번에 전체 순서). */
function adminReorder_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');

  var kind = String(body.kind || '').trim().toLowerCase() === 'photo' ? 'photo' : 'video';
  var ids = body.ids;
  if (typeof ids === 'string') {
    try { ids = JSON.parse(ids); } catch (e) { ids = String(ids).split(','); }
  }
  if (!ids || !ids.length) return fail_('BAD_REQUEST', '순서로 저장할 id 가 없습니다.');

  var clean = [];
  for (var i = 0; i < ids.length && clean.length < 500; i++) {
    var v = String(ids[i] || '').trim();
    if (v) clean.push(v);
  }
  if (!clean.length) return fail_('BAD_REQUEST', '순서로 저장할 id 가 없습니다.');

  try {
    PropertiesService.getScriptProperties().setProperty(orderPropName_(kind), JSON.stringify(clean));
  } catch (e) {
    return fail_('SAVE_FAILED', '순서를 저장하지 못했습니다: ' + errText_(e));
  }
  return ok_({ kind: kind, count: clean.length });
}

/** 관리자: 전시 중인 영상의 제목만 바꿉니다.
    - Drive 파일 이름은 그대로 두고 설명(description) JSON 의 title 만 바꿈 → ?action=list 가 meta.title 을 우선 사용
    - 유튜브 메타 JSON 파일(kind:'youtube')은 본문 JSON 의 title 도 함ꔀ 바꿈
    - 회람 연결(campaignId)·분류·유튜브 ID 같은 다른 정보는 그대로 유지 */
function adminRenameVideo_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');

  var id = String(body.id || '').trim();
  var newTitle = String(body.title || '').replace(/\s+/g, ' ').trim();
  if (!id) return fail_('BAD_REQUEST', 'id 값이 없습니다.');
  if (!newTitle) return fail_('BAD_REQUEST', '영상 제목이 없습니다.');
  if (newTitle.length > 80) newTitle = newTitle.slice(0, 80);

  var file = fileById_(id);
  if (!file) return fail_('NOT_FOUND', '해당 영상을 찾지 못했습니다.');

  var meta = parseMeta_(file);
  var yt = (meta && meta.kind === 'youtube') ? meta : null;
  if (!yt) {
    /* 설명이 지워진 유튜브 메타 파일이면 본문에서 kind 를 확인한다 */
    var bodyJson = readJsonBody_(file);
    if (bodyJson && bodyJson.kind === 'youtube') { yt = bodyJson; meta = bodyJson; }
  }
  if (!yt && !isVideoFile_(file)) {
    return fail_('NOT_VIDEO', '영상 파일이 아니라 제목을 바꿀 수 없습니다.');
  }
  if (!meta) meta = {};
  if (yt) {
    /* 유튜브 정보(kind·youtubeId·url·category·campaignId)를 잃지 않도록 합쳐 저장 */
    for (var k in yt) { if (!(k in meta)) meta[k] = yt[k]; }
    meta.kind = 'youtube';
    if (!meta.youtubeId) meta.youtubeId = youtubeIdFrom_(meta.url || '');
  }
  meta.title = newTitle;

  try {
    file.setDescription(JSON.stringify(meta));
  } catch (e) {
    return fail_('SAVE_FAILED', '영상 제목을 저장하지 못했습니다: ' + errText_(e));
  }

  if (yt) {
    /* 본문 JSON 도 함께 맞춰 둔다(설명이 지워져도 제목이 유지되도록). */
    var content = readJsonBody_(file) || {};
    content.kind = 'youtube';
    content.title = newTitle;
    if (!content.youtubeId) content.youtubeId = meta.youtubeId || '';
    if (!content.url && meta.url) content.url = meta.url;
    try { file.setContent(JSON.stringify(content, null, 2)); } catch (e) { /* 설명만으로도 제목은 유지 */ }
  }

  return ok_({ id: file.getId(), title: newTitle });
}

function adminDelete_(body) {
  if (!pinOk_(body)) return fail_('BAD_PIN', '비밀번호가 맞지 않습니다.');
  var id = String(body.id || '').trim();
  if (!id) return fail_('BAD_REQUEST', 'id 값이 없습니다.');

  var file = null;
  try { file = DriveApp.getFileById(id); } catch (e) { file = null; }
  if (!file) {
    /* id가 'drive:...' 형태일 수도 있어 한 번 더 확인 */
    var alt = id.replace(/^drive:/, '');
    if (alt !== id) { try { file = DriveApp.getFileById(alt); } catch (e) { file = null; } }
  }
  if (!file) return fail_('NOT_FOUND', '해당 영상을 찾지 못했습니다.');

  try {
    file.setTrashed(true);
  } catch (e) {
    return fail_('DELETE_FAILED', '휴지통으로 이동하지 못했습니다: ' + errText_(e));
  }
  return ok_({ id: id, deleted: true });
}

/* ============================================================
 * 유틸
 * ============================================================ */
function parseBody_(e) {
  var out = {};
  var params = (e && e.parameter) || {};
  for (var k in params) out[k] = params[k];

  var raw = (e && e.postData && e.postData.contents) || '';
  if (raw) {
    try {
      var json = JSON.parse(raw);
      if (json && typeof json === 'object') {
        for (var j in json) out[j] = json[j];
      }
    } catch (err) {
      var parts = raw.split('&');
      for (var i = 0; i < parts.length; i++) {
        var kv = parts[i].split('=');
        if (kv.length === 2) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1].replace(/\+/g, ' '));
      }
    }
  }
  return out;
}

function errText_(err) {
  if (!err) return '알 수 없는 오류';
  return String(err.message ? err.message : err);
}

function ok_(data, cb) {
  var payload = { ok: true, version: VERSION };
  for (var k in data) payload[k] = data[k];
  return out_(payload, cb);
}

function fail_(code, message, cb) {
  /* error 는 주크박스 JSONP 클라이언트(jbJsonp)가 읽는 이름입니다. */
  return out_({ ok: false, code: code, message: message, error: message, version: VERSION }, cb);
}

/** JSONP callback 이름은 안전한 식별자만 받습니다. */
function jsonpCallback_(cb) {
  var s = String(cb || '').trim();
  return /^[A-Za-z_$][A-Za-z0-9_$.]{0,80}$/.test(s) ? s : '';
}

function out_(data, cb) {
  var json = JSON.stringify(data);
  var name = jsonpCallback_(cb);
  if (name) {
    return ContentService.createTextOutput(name + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}
