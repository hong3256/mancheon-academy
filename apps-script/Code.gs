/**
 * 만천초 영상 교육원 — Google Apps Script 빌드 (v1.2.0)
 * ------------------------------------------------------------------
 * Google Drive의 'mancheonedu' 폴더에 교직원이 올려 둔 영상 파일을
 * 그대로 목록(?action=list)으로 읽어 와 3D 복도에 자동으로 전시합니다.
 * v1.2.0 부터는 같은 폴더의 사진 파일(image/*)도 함께 내려 복도 반대편
 * 사진 갤러리 스탠드에 전시합니다.
 *
 * 기본 폴더: FOLDER_ID = 1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k
 *  - 폴더 ID로 열지 못하면 이름 'mancheonedu' → 'macheonedu'(자칭 오타) 순서로
 *    폴더를 찾고, 그래도 없으면 'mancheonedu' 폴더를 새로 만듭니다.
 *
 * 지원 동작
 *  GET  ?action=ping   → { ok:true, version:'1.2.0', ... }
 *  GET  ?action=list   → { ok:true, version:'1.2.0', videos:[ {..., campaignId} ], photos:[ {...} ] }
 *  POST { action:'adminCheck',  pin }
 *  POST { action:'adminUpload', pin, title, category, durationLabel, mimeType,
 *         fileName, posterDataUrl, videoBase64, campaignId }
 *  POST { action:'adminUploadPhoto', pin, title, fileName, mimeType, imageBase64 }
 *       → 사진을 'mancheonedu' 폴더에 올리고 ?action=list 의 photos 에 넣습니다
 *  POST { action:'adminSetCampaign', pin, id, campaignId }  → 영상에 연결할 회람 변경
 *  POST { action:'adminDelete', pin, id }   → (영상·사진 모두) 휴지통으로 이동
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

var VERSION = '1.2.1';

/* 사용자 드라이브의 'mancheonedu' 폴더 (기본 폴더) */
var FOLDER_ID = '1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k';
var FOLDER_NAMES = ['mancheonedu', 'macheonedu'];

var ADMIN_PIN_FALLBACK = '0629';
var ADMIN_PIN_PROP = 'ADMIN_PIN';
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

/* ============================================================
 * 진입점
 * ============================================================ */
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = String(p.action || 'ping').trim();
    if (action === 'ping') {
      return ok_({ version: VERSION, folder: folderInfo_() });
    }
    if (action === 'list') {
      return ok_({ version: VERSION, videos: listVideos_(), photos: listPhotos_() });
    }
    return fail_('UNKNOWN_ACTION', '알 수 없는 요청입니다: ' + action);
  } catch (err) {
    return fail_('SERVER_ERROR', errText_(err));
  }
}

function doPost(e) {
  try {
    var body = parseBody_(e);
    var action = String(body.action || '').trim();
    if (!action) return fail_('BAD_REQUEST', 'action 값이 없습니다.');

    if (action === 'ping') return ok_({ version: VERSION, folder: folderInfo_() });
    if (action === 'list') return ok_({ version: VERSION, videos: listVideos_(), photos: listPhotos_() });
    if (action === 'adminCheck') return adminCheck_(body);
    if (action === 'adminUpload') return adminUpload_(body);
    if (action === 'adminUploadPhoto') return adminUploadPhoto_(body);
    if (action === 'adminSetCampaign') return adminSetCampaign_(body);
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
  return {
    id: id,
    title: cleanTitle_(name),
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

/** 파일 설명에 연결할 회람 id를 JSON으로 저장합니다. */
function setCampaignIdOnFile_(file, campaignId) {
  var cid = String(campaignId || '').trim();
  file.setDescription(JSON.stringify({ campaignId: cid }));
  return cid;
}

function listVideos_() {
  var folder = folder_();
  var files = [];
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed()) continue;
      if (!isVideoFile_(f)) continue;
      ensurePublic_(f);
      files.push(f);
    } catch (e) { /* 개별 파일 오류는 건너뜀 */ }
  }
  files.sort(function (a, b) { return a.getDateCreated().getTime() - b.getDateCreated().getTime(); });
  var out = [];
  for (var i = 0; i < files.length; i++) out.push(publicRow_(files[i]));
  return out;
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
  return out;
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

function ok_(data) {
  var payload = { ok: true, version: VERSION };
  for (var k in data) payload[k] = data[k];
  return out_(payload);
}

function fail_(code, message) {
  return out_({ ok: false, code: code, message: message, version: VERSION });
}

function out_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
