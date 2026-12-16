# 🏛️ 만천초 영상 교육원

Three.js(`three@0.160.0`) 기반 **진짜 3D(WebGL) 가상 교육원 복도**를 걸으며 교육영상을 보고, 시청을 마치면 **만천초 회람서명**(`https://hong3256.github.io/mancheon-edu/`)으로 이름을 넘겨 이동하는 웹앱입니다.

- 주소(배포 후): https://hong3256.github.io/mancheon-academy/
- 이동: PC는 방향키 · WASD · 바닥/포스터 클릭, 모바일은 화면 왼쪽 아래 ▲◀▶▼ 방향 버튼. 아래 `포스터 바로 보기` 칩으로도 바로 열 수 있습니다.
- 시점: 화면을 좌우로 끌거나 `Q`/`E` 키, 오른쪽 아래 `🖼️ 사진 갤러리` 버튼으로 카메라가 돌아 반대편 벽의 사진 액자를 정면으로 봅니다.
- 입장: **이름(필수, 실명)** 을 입력해 입장하며, 직군 · 성별(아바타 스타일)은 선택입니다. 입력한 이름·선택은 `localStorage`에 기억되고 상단 `이름 바꾸기`로 바꿀 수 있습니다.
- 포스터에 **다가가 멈추거나 포스터를 클릭**(액자 아래 제목 명판을 클릭해도 됨)하면 영상이 열립니다. (다른 영상을 보기 위해 그 포스터를 떠났다가 다시 다가오면 다시 열립니다.)
- 3D 아바타: 사용자가 보낸 남·여 직원 일러스트 4방향(앞·뒤·왼쪽·오른쪽) 투명 PNG(`char_boy_*.png` · `char_girl_*.png`)를 카메라를 향하는 빌보드 평면에 올리고, 몸이 바라보는 방향과 카메라 시선의 상대 각도에 따라 네 방향 텍스처를 자동 전환합니다. 서 있을 때는 복도 안쪽(+X)을 바라보는 뒷모습, 걸을 때는 실제 이동 방향을 부드럽게 바라보고(앞으로 가면 뒷모습, 돌아오면 앞모습), 액자 앞 관람 위치에서는 액자 쪽으로 몸을 틀어 옆모습으로 감상합니다. 걸을 때 상하 바운스·좌우 스웨이, 머리 위 이름 배지, 바닥 타원 그림자가 따라옵니다.
- 포스터 면·제목 판·아래 명판은 조명에 날아가지 않는 `MeshBasicMaterial`(toneMapped: false) + 최대 anisotropy 텍스처라 비스듬한 각도에서도 글씨가 또렷합니다. 각 액자 아래에는 짙은 남색 바탕에 큰 제목·분류·재생 시간을 적은 명판이 붙어 있습니다.

## 교육영상 (기본 내장 3편)

| 포스터 | 분류 | 길이 | 파일 |
| --- | --- | --- | --- |
| 겨울철 안전보건 | 안전보건 | 1분 25초 | `winter.mp4` / `winter.jpg` |
| 산업안전보건위원회 결과 | 안전보건 | 1분 29초 | `committee.mp4` / `committee.jpg` |
| 학교회계 예산 편성 및 집행 유의사항 | 학교회계 | 1분 55초 | `budget.mp4` / `budget.jpg` |

영상을 **건너뛰지 않고 95% 이상 끝까지 시청(`ended`)** 하면(또는 이미 시청 완료한 영상이면) 시청 완료로 기록됩니다.

### 영상별 회람 연결 (`만천초 회람서명` 연동)

- 관리자(`🔐`)에서 영상마다 **연결할 회람**을 고릅니다. 목록은 회람서명 서버의 `?action=state` 가 주는 `campaigns`(진행 중인 회람)에서 읽어 옵니다.
  - **기본값**: `산업안전보건위원회 결과`(`committee`) → `2026-safety-01`, 나머지 내장 2편 → 연결 안 함. 관리자가 바꾼 선택값은 `localStorage`(`mancheon-academy-campaigns-v1`)에 저장되어 기본값보다 우선합니다.
  - **Drive 영상**: `campaignId` 가 Drive 파일 설명(`file.setDescription(JSON.stringify({ campaignId }))`)에 저장되어 `?action=list` 응답에 함께 내려오며, 관리자 목록에서 바꾸면 `adminSetCampaign` 으로 바로 저장됩니다.
  - **이 기기 저장 영상(IndexedDB)**: 행에 `campaignId` 를 함께 저장합니다.
- **연결된 영상**: 시청 완료 시 `시청 완료! … 회람서명 화면으로 이동합니다…` 안내와 **`✍️ <회람> 회람서명 하러 가기`** 버튼이 나타나고 1.5초 뒤 `https://hong3256.github.io/mancheon-edu/?c=${campaignId}&name=${이름}` 으로 이동합니다. (Drive `/preview` 대체 플레이어도 같은 주소로 연결됩니다.)
- **연결 안 함(단순 시청)**: 시청 완료 시 `시청 완료!` 표시만 하고 회람서명으로 넘어가지 않습니다.
- 시청 화면(`#watch`)은 PC에서 `width: min(94vw, 960px)` 로 크게 띄우며, 1280×720 원본 MP4를 재인코딩 없이 그대로 재생합니다.

## 🔐 관리자 (비밀번호 `0629`)

- 구글 로그인 없이 상단 `🔐 관리자` → 비밀번호 `0629` 로 열립니다.
- **Google Drive 연동 (`Apps Script URL`)**: 연결하면 구글 드라이브 **`mancheonedu`** 폴더(폴더 ID `1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k`) 안의 모든 동영상이 3D 복도에 자동으로 추가 전시됩니다.
  - 기본 내장 3편과 **파일명 또는 제목이 같은 영상은 중복 제거**되어, 새로 추가된 4번째 이후 영상만 전시됩니다.
  - Drive 영상은 `<video>`로 먼저 재생을 시도하고, Drive 스트리밍이 막히면 자동으로 Google Drive `/preview` 플레이어로 전환합니다. 이때 버튼은 **`✍️ 시청 완료 · <회람> 회람서명 하러 가기`**(연결 안 함이면 `✅ 시청 완료로 표시`)입니다.
- **새 교육영상 포스터 추가**: 영상 파일(MP4·WebM, 25MB 이하)을 올리면 첫 화면을 포스터로 만들어 복도에 겁니다.
  - 업로드 폼에서 **연결할 회람**을 고르면 그 연결이 함께 저장됩니다.
  - Apps Script URL이 연결되어 있으면 드라이브 `mancheonedu` 폴더에 업로드되어 모든 교직원 화면에 표시됩니다.
  - 연결되지 않았으면 **현재 기기(브라우저 IndexedDB)에만 저장**되며, 관리자 화면에 그 상태를 그대로 표시합니다.
- **전시 중인 영상** 목록의 각 항목에서도 `연결할 회람` 을 바꿀 수 있습니다. (드롭다운 옵션: `연결 안 함 (단순 시청)` + 진행 중인 회람)
- `✍️ 만천초 회람서명 바로가기` 링크를 제공합니다.

## Apps Script (`apps-script/Code.gs`) 배포

- GitHub: https://github.com/hong3256/mancheon-academy/blob/main/apps-script/Code.gs
- Raw: https://raw.githubusercontent.com/hong3256/mancheon-academy/main/apps-script/Code.gs

1. https://script.google.com → 새 프로젝트 → `apps-script/Code.gs` 내용을 붙여 넣습니다.
2. (권장) 프로젝트 설정 → 스크립트 속성: `ADMIN_PIN = 0629` (없으면 기본값 `0629`), 기본 폴더 ID는 코드의 `FOLDER_ID = '1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k'` 입니다. ID로 열지 못하면 이름 `mancheonedu` → `macheonedu` 순서로 찾고, 없으면 `mancheonedu` 폴더를 만듭니다.
3. 배포 → 새 배포 → 유형 `웹 앱` / 다음 사용자로 실행 `나` / 액세스 권한 `모든 사용자` → 나온 `/exec` 주소를
   `🔐 관리자 → Google Drive 연동 → Apps Script URL` 에 저장합니다. (또는 `app.js`의 `SCRIPT_URL` 상수에 넣습니다.)
4. 지원 동작 (v1.2.0)
   - `GET ?action=ping` → `{ ok: true, version: "1.2.0", folder: {...} }`
   - `GET ?action=list` → 폴더 안 모든 동영상 파일 목록(각 항목에 `campaignId` 포함) + `photos: [...]` 사진 목록(각 항목에 `driveFileId`·`url` 썸네일). 아직 공개가 아니면 `ANYONE_WITH_LINK / VIEW` 로 자동 공유 설정.
   - `POST { action:'adminCheck', pin }`, `{ action:'adminUpload', pin, ..., campaignId }` (폴더에 직접 업로드 + 설명에 `{ campaignId }` JSON 저장), `{ action:'adminUploadPhoto', pin, title, fileName, mimeType, imageBase64 }` (사진 업로드 → `photos` 목록), `{ action:'adminSetCampaign', pin, id, campaignId }` (기존 영상의 회람 연결 변경), `{ action:'adminDelete', pin, id }` (영상·사진 모두 휴지통으로 이동)

> 이미 배포한 Apps Script가 있으면 `Code.gs`(v1.2.0)를 붙여 넣고 **[배포 → 배포 관리 → 편집(연필) → 버전: 새 버전 → 배포]** 로 올리면 `/exec` 주소는 그대로이고 `campaignId`·`photos` 가 목록에 내려옵니다.

## 3D 복도 구성

- **복도 끝 신조어 LED 전광판 (`+X` 끝 벽, 창문 바로 위)** — 검은 알루미늄 베젤과 어두운 LED 도트 매트릭스 위로 요즘 신조어와 뜻이 주황·연두·노랑 글씨로 오른쪽 → 왼쪽으로 연속 흐릅니다(`scene3d.js`). 목록은 저장소 루트의 `slang.json`을 `fetch('./slang.json?t=…')`로 읽어 오며, 파일만 바꿔 푸시하면 코드 수정 없이 다음 접속(또는 앱을 켜 둔 채 최대 30분 뒤)부터 새 목록이 흐릅니다. `slang.json`을 못 불러올 때만 `scene3d.js`의 내장 기본 목록(`SLANG_FALLBACK`)을 씁니다. 전광판을 누르면 지금 흐르는 신조어 목록과 뜻을 한눈에 보는 창(`#slangView`)이 열립니다.
  - `slang.json` 형식: `{ "updatedAt": "YYYY-MM-DD", "items": [{ "word": "럭키비키", "meaning": "무슨 일이든 좋게 생각하는 초긍정 마인드" }, …] }` (word·meaning 모두 있는 항목만 쓰이며 최대 60개, 15개 안팎이 한 바퀴 돌기에 적당합니다)

- **교육영상 벽(`-Z`)** — 액자 포스터. 가까이 가면 영상이 열리고 회람서명으로 이어집니다.
- **반대편 사진 갤러리 벽(`+Z`, `z ≈ 3.1`)** — 교육영상 벽과 마주 보는 벽에 나무 액자 + 금색 테 + 마트지로 사진을 걸고, 액자마다 작은 황동 화상 조명과 제목 명판을 달았습니다. 액자 뒤에는 창문 사이로 이어지는 은은한 갤러리 밴드(금장 테)를 둘렀습니다. 기본 4점(만천초 사계절: 봄 벚꽃 교정 / 여름 푸른 운동장 / 가을 단풍 숲길 / 겨울 눈 내린 교정)은 `scene3d.js`의 Canvas 2D 그림이고, 관리자에서 올린 사진이 이어 붙으며, 장수 제한 없이 12점까지는 한 줄, 13점부터는 위·아래 2단, 25점부터는 3단으로 이어 걸립니다(가로 자리가 모자라면 열을 늘리고, 더 많으면 단을 더합니다). 사진은 원본 비율을 지켜 액자 안에 맞춰지고, 액자를 클릭하면 큰 사진 감상 창이 열립니다(회람서명 연결 없음).
- **시점 회전(360°)** — 화면을 좌우로 끌거나(마우스 드래그·터치 스와이프), `Q`/`E` 키, 오른쪽 아래 `⟲` `🖼️ 사진 갤러리` `⟳` 버튼으로 카메라가 캐릭터 둘레를 부드럽게 돌아 반대편 사진 액자 벽을 정면으로 봅니다. 기본 시작 화면은 기존과 같은 구도(영상 벽 + 오른쪽 갤러리)이며, 캐릭터도 시점에 맞춰 사진 벽 쪽으로 몸을 틀어 감상하는 자세가 됩니다. 사진 벽을 볼 때는 다가간 포스터가 저절로 열리지 않습니다.
- **캐릭터 걷기** — `char_{boy,girl}_{front,back,left,right}.png`(차렷) + `_w1`/`_w2`(발을 떼는 자세). 걷는 동안 상하 바운스와 같은 위상으로 `w1 → 차렷 → w2 → 차렷` 프레임이 바뀝니다.
- **홈 버튼** — 상단 `🏠 홈`은 다른 사이트로 가지 않고, 교육원 복도 처음(입구)으로 캐릭터·카메라·시점을 되돌립니다.

> 참고: 사용자가 채팅으로 말한 `macheonedu` 는 오타이고 실제 폴더 이름은 `mancheonedu` 입니다. 코드는 두 이름 모두 대비합니다.

## 로컬 실행

```bash
python3 -m http.server 8000 --bind 127.0.0.1   # 이 폴더에서 실행 후 http://127.0.0.1:8000
```

## 파일 구성

- `index.html` · `style.css` · `app.js` — UI, 영상 시청/진행률, 관리자, Drive 연동
- `scene3d.js` — Three.js 3D 복도(원목 마루·LED 매입등·스포트라이트·웨인스코팅·창문·화분·벤치·러너)와 3D 아바타, 복도 끝 신조어 LED 전광판
- `slang.json` — LED 전광판에 흐르는 요즘 신조어 목록(매일 갱신 가능)
- `winter.*` `committee.*` `budget.*` `logo.png` — 교육영상 3편과 포스터 썸네일·로고 (`winter.jpg`·`committee.jpg` 는 영상에서 뽑은 1280×720 고해상 포스터)
- `char_boy_front/back/left/right.png` · `char_girl_front/back/left/right.png` — 3D 아바타용 4방향 캐릭터(흰 배경 제거·512×1260 투명 PNG)
- `apps-script/Code.gs` — Google Drive `mancheonedu` 폴더 연동 백엔드
