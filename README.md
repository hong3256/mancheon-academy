# 🏛️ 만천초 영상 교육원

Three.js(`three@0.160.0`) 기반 **진짜 3D(WebGL) 가상 교육원 복도**를 걸으며 교육영상을 보고, 시청을 마치면 **만천초 회람서명**(`https://hong3256.github.io/mancheon-edu/`)으로 이름을 넘겨 이동하는 웹앱입니다.

- 주소(배포 후): https://hong3256.github.io/mancheon-academy/
- 이동: PC는 방향키 · WASD · 바닥/포스터 클릭, 모바일은 화면 왼쪽 아래 ▲◀▶▼ 방향 버튼. 아래 `포스터 바로 보기` 칩으로도 바로 열 수 있습니다.
- 입장: **이름(필수, 실명)** 을 입력해 입장하며, 직군 · 성별(아바타 스타일)은 선택입니다. 입력한 이름·선택은 `localStorage`에 기억되고 상단 `이름 바꾸기`로 바꿀 수 있습니다.
- 포스터에 **다가가 멈추거나 포스터를 클릭**하면 영상이 열립니다. (다른 영상을 보기 위해 그 포스터를 떠났다가 다시 다가오면 다시 열립니다.)

## 교육영상 (기본 내장 3편)

| 포스터 | 분류 | 길이 | 파일 |
| --- | --- | --- | --- |
| 겨울철 안전보건 | 안전보건 | 1분 25초 | `winter.mp4` / `winter.jpg` |
| 산업안전보건위원회 결과 | 안전보건 | 1분 29초 | `committee.mp4` / `committee.jpg` |
| 학교회계 예산 편성 및 집행 유의사항 | 학교회계 | 1분 55초 | `budget.mp4` / `budget.jpg` |

영상을 **건너뛰지 않고 95% 이상 끝까지 시청(`ended`)** 하면(또는 이미 시청 완료한 영상이면)
`시청 완료! 만천초 회람서명 화면으로 이동합니다…` 안내와 함께 **`✍️ 만천초 회람서명 하러 가기`** 버튼이 나타나고,
**1.5초 뒤 자동으로** `https://hong3256.github.io/mancheon-edu/?name=${encodeURIComponent(이름)}` 으로 이동합니다.
(회람서명 화면 자체의 서명 기능은 이 앱에 넣지 않았습니다.)

## 🔐 관리자 (비밀번호 `0629`)

- 구글 로그인 없이 상단 `🔐 관리자` → 비밀번호 `0629` 로 열립니다.
- **Google Drive 연동 (`Apps Script URL`)**: 연결하면 구글 드라이브 **`mancheonedu`** 폴더(폴더 ID `1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k`) 안의 모든 동영상이 3D 복도에 자동으로 추가 전시됩니다.
  - 기본 내장 3편과 **파일명 또는 제목이 같은 영상은 중복 제거**되어, 새로 추가된 4번째 이후 영상만 전시됩니다.
  - Drive 영상은 `<video>`로 먼저 재생을 시도하고, Drive 스트리밍이 막히면 자동으로 Google Drive `/preview` 플레이어로 전환합니다. 이때 버튼은 **`✍️ 시청 완료 · 만천초 회람서명 하러 가기`** 이며 같은 `?name=...` 주소로 연결됩니다.
- **새 교육영상 포스터 추가**: 영상 파일(MP4·WebM, 25MB 이하)을 올리면 첫 화면을 포스터로 만들어 복도에 겁니다.
  - Apps Script URL이 연결되어 있으면 드라이브 `mancheonedu` 폴더에 업로드되어 모든 교직원 화면에 표시됩니다.
  - 연결되지 않았으면 **현재 기기(브라우저 IndexedDB)에만 저장**되며, 관리자 화면에 그 상태를 그대로 표시합니다.
- `✍️ 만천초 회람서명 바로가기` 링크를 제공합니다.

## Apps Script (`apps-script/Code.gs`) 배포

- GitHub: https://github.com/hong3256/mancheon-academy/blob/main/apps-script/Code.gs
- Raw: https://raw.githubusercontent.com/hong3256/mancheon-academy/main/apps-script/Code.gs

1. https://script.google.com → 새 프로젝트 → `apps-script/Code.gs` 내용을 붙여 넣습니다.
2. (권장) 프로젝트 설정 → 스크립트 속성: `ADMIN_PIN = 0629` (없으면 기본값 `0629`), 기본 폴더 ID는 코드의 `FOLDER_ID = '1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k'` 입니다. ID로 열지 못하면 이름 `mancheonedu` → `macheonedu` 순서로 찾고, 없으면 `mancheonedu` 폴더를 만듭니다.
3. 배포 → 새 배포 → 유형 `웹 앱` / 다음 사용자로 실행 `나` / 액세스 권한 `모든 사용자` → 나온 `/exec` 주소를
   `🔐 관리자 → Google Drive 연동 → Apps Script URL` 에 저장합니다. (또는 `app.js`의 `SCRIPT_URL` 상수에 넣습니다.)
4. 지원 동작
   - `GET ?action=ping` → `{ ok: true, version: "1.0.0", folder: {...} }`
   - `GET ?action=list` → 폴더 안 모든 동영상 파일 목록. 아직 공개가 아니면 `ANYONE_WITH_LINK / VIEW` 로 자동 공유 설정.
   - `POST { action:'adminCheck', pin }`, `{ action:'adminUpload', pin, ... }` (폴더에 직접 업로드), `{ action:'adminDelete', pin, id }` (휴지통으로 이동)

> 참고: 사용자가 채팅으로 말한 `macheonedu` 는 오타이고 실제 폴더 이름은 `mancheonedu` 입니다. 코드는 두 이름 모두 대비합니다.

## 로컬 실행

```bash
python3 -m http.server 8000 --bind 127.0.0.1   # 이 폴더에서 실행 후 http://127.0.0.1:8000
```

## 파일 구성

- `index.html` · `style.css` · `app.js` — UI, 영상 시청/진행률, 관리자, Drive 연동
- `scene3d.js` — Three.js 3D 복도(원목 마루·LED 매입등·스포트라이트·웨인스코팅·창문·화분·벤치·러너)와 3D 아바타
- `winter.*` `committee.*` `budget.*` `logo.png` — 교육영상 3편과 포스터 썸네일·로고
- `apps-script/Code.gs` — Google Drive `mancheonedu` 폴더 연동 백엔드
