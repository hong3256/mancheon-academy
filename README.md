# 🏛️ 만천초 영상 교육원

Three.js(`three@0.160.0`) 기반 **진짜 3D(WebGL) 가상 교육원 복도**를 걸으며 교육영상을 보고, 시청을 마치면 **만천초 회람서명**(`https://hong3256.github.io/mancheon-edu/`)으로 이름을 넘겨 이동하는 웹앱입니다.

- 주소(배포 후): https://hong3256.github.io/mancheon-academy/
- 이동: PC는 방향키 · WASD · 바닥/포스터 클릭, 모바일은 화면 왼쪽 아래 ▲◀▶▼ 방향 버튼. 이동은 **화면(카메라 시점) 기준 2축 자유 보행**이라 ▲는 늘 화면 안쪽으로, ▶는 화면 오른쪽으로 걷습니다(복도 정면을 보면 카펫 가운데를 따라 정면으로 직진, 영상 벽을 보면 그 벽을 따라 걷기). 좌우 이동은 벽·벤치에 닿지 않게 `z = -1.95 ~ 1.95`로 제한되고, 바닥을 누르면 그 자리로 걸어갑니다. 아래 `포스터 바로 보기` 칩으로도 바로 열 수 있습니다.
- 시점: 화면을 좌우로 끌거나 `Q`/`E` 키, `⟲` `⟳` 버튼(한 번에 90°)으로 카메라가 캐릭터 둘레를 **360° 연속으로** 돕니다. 네 방향 구도는 ① 영상 포스터 벽(θ=0) ② 복도 정면·신조어 LED(θ=π/2) ③ 반대편 사진 액자 벽(θ=π) ④ **뒤돌아 입구(θ=3π/2)** 이고, ④에서는 복도 끝 신조어 LED 쪽에서 뒤돌아 **입구(-X)의 유리 이중문까지 바라보며 온 길을 걸어 돌아올 수 있습니다**. 사진 벽은 오른쪽 아래 `🖼️ 사진 갤러리` 버튼으로도 바로 봅니다.
- 시점과 함께 이동 축도 360°를 따라 돕니다(45° 경계 4사분면): 영상 벽을 보면 ▲=-Z, 복도 정면을 보면 ▲=+X, 사진 벽을 보면 ▲=+Z, **뒤돌아 입구를 보면 ▲=-X** 로 화면 안쪽으로 똑바로 걷습니다.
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
- **▶️ 유튜브 영상 추가 (v1.3.0)**: `제목` + `유튜브 주소`(+분류·연결할 회람)만 넣으면 복도 액자에 걸립니다. `youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`, `youtube.com/embed/`, `m.youtube.com` 등에서 11자리 영상 ID를 뽑고, 액자 썬네일은 `https://i.ytimg.com/vi/<id>/hqdefault.jpg`(못 받아 오면 캔버스 기본 포스터)를 씁니다. Apps Script 가 `mancheonedu` 폴더에 메타 JSON(`kind:'youtube'`) 파일을 만들어 모든 교직원 화면에 똑같이 보입니다.
- **🎵 주크박스 음악 관리 (v1.3.0)**: 곡 제목·가수·음악 파일(3.5MB 이하)로 `hongpage_music` 폴더에 올리고, 목록에서 `🗑️ 삭제`(드라이브 휴지통)할 수 있습니다. `🔄 목록 새로고침`으로 서버 목록을 다시 읽습니다.
- **🎬 시청 기록 관리**: 영상 모달의 `🔄 시청 초기화`, 상단 `🔄 시청 초기화`, 관리자 `🔄 전체 시청 기록 초기화` 로 이 브라우저의 시청 완료 기록을 지워 처음부터 다시 볼 수 있습니다(3D 액자의 ✓ 리본·상단 배지·포스터 칩도 즉시 되돌아갑니다).
- `✍️ 만천초 회람서명 바로가기` 링크를 제공합니다.

## Apps Script (`apps-script/Code.gs`) 배포

- GitHub: https://github.com/hong3256/mancheon-academy/blob/main/apps-script/Code.gs
- Raw: https://raw.githubusercontent.com/hong3256/mancheon-academy/main/apps-script/Code.gs

1. https://script.google.com → 새 프로젝트 → `apps-script/Code.gs` 내용을 붙여 넣습니다.
2. (권장) 프로젝트 설정 → 스크립트 속성: `ADMIN_PIN = 0629` (없으면 기본값 `0629`), 기본 폴더 ID는 코드의 `FOLDER_ID = '1FWaaYzI4hnHStMMnjDdHkP-5ZtaELm6k'` 입니다. ID로 열지 못하면 이름 `mancheonedu` → `macheonedu` 순서로 찾고, 없으면 `mancheonedu` 폴더를 만듭니다.
3. 배포 → 새 배포 → 유형 `웹 앱` / 다음 사용자로 실행 `나` / 액세스 권한 `모든 사용자` → 나온 `/exec` 주소를
   `🔐 관리자 → Google Drive 연동 → Apps Script URL` 에 저장합니다. (또는 `app.js`의 `SCRIPT_URL` 상수에 넣습니다.)
4. 지원 동작 (v1.3.0)
   - `GET ?action=ping` → `{ ok: true, version: "1.3.0", folder: {...}, audioFolder: {...} }`
   - `GET ?action=list` → 폴더 안 모든 동영상 파일 목록(각 항목에 `campaignId` 포함) + `photos: [...]` 사진 목록 + `audios: [...]` 주크박스 음악 목록(`id`·`title`·`artist`·`size`·`playable`). 유튜브 메타 파일(`kind:'youtube'`)도 영상으로 함께 내려옵니다.
   - `GET ?action=media&id=<파일id>[&callback=<jsonp>]` → `{ ok:true, data:{ id, name, mimeType, size, base64 } }` — `hongpage_music` 폴더의 3.5MB 이하 오디오를 base64 로 중계(JSONP 지원).
   - `POST { action:'adminCheck', pin }`, `{ action:'adminUpload', pin, ..., campaignId }` (폴더에 직접 업로드 + 설명에 `{ campaignId }` JSON 저장), `{ action:'adminUploadPhoto', pin, title, fileName, mimeType, imageBase64 }` (사진 업로드 → `photos` 목록), `{ action:'adminUploadAudio', pin, title, artist, fileName, mimeType, audioBase64 }` (음악 업로드 → `audios` 목록), `{ action:'adminAddYoutube', pin, title, youtubeUrl, youtubeId, category, campaignId }` (유튜브 메타 JSON 파일 생성 → `videos` 목록), `{ action:'adminSetCampaign', pin, id, campaignId }`, `{ action:'adminDelete', pin, id }` (영상·사진·음악·유튜브 모두 휴지통으로 이동)

> 이미 배포한 Apps Script가 있으면 `Code.gs`(v1.3.0)를 붙여 넣고 **[배포 → 배포 관리 → 편집(연필) → 버전: 새 버전 → 배포]** 로 올리면 `/exec` 주소는 그대로이고 `audios`·`action=media`·`adminUploadAudio`·`adminAddYoutube` 가 켜집니다. 배포 전에도 기존 주크박스 12곡은 hongpage 서버 경유로 그대로 재생됩니다.

## 3D 복도 구성

- **복도 끝 대형 신조어 LED 전광판 (`+X` 끝 벽 가운데, 눈높이)** — 창문을 없앤 깔끔한 벽면에 **4.8m × 1.35m** 크기의 검은 알루미늄 베젤 전광판을 달고, 베젤 위에 **`신조어 LED` 간판**(왼쪽에 학교 교표)을 붙였습니다. 화면은 `1536×432` 해상도에 도트 격자·스캔라인 마스크 없이 글씨만 매끄럽게 흘려보냅니다(예전의 검은 가로·세로 줄 제거). 멀리서도 또렷하게 읽히도록 단어와 뜻이 한 덩어리로 움직입니다(`scene3d.js`). 목록은 저장소 루트의 `slang.json`을 `fetch('./slang.json?t=…')`로 읽어 오며, 파일만 바꿔 푸시하면 코드 수정 없이 다음 접속(또는 앱을 켜 둔 채 최대 30분 뒤)부터 새 목록이 흐릅니다. `slang.json`을 못 불러올 때만 `scene3d.js`의 내장 기본 목록(`SLANG_FALLBACK`)을 씁니다. 전광판(베젤·화면·간판 어디든)을 누르면 지금 흐르는 신조어 목록과 뜻을 한눈에 보는 창(`#slangView`)이 열립니다.
  - `slang.json` 형식: `{ "updatedAt": "YYYY-MM-DD", "items": [{ "word": "럭키비키", "meaning": "무슨 일이든 좋게 생각하는 초긍정 마인드" }, …] }` (word·meaning 모두 있는 항목만 쓰이며 최대 60개, 15개 안팎이 한 바퀴 돌기에 적당합니다)

- **교육영상 벽(`-Z`)** — 액자 포스터. 가까이 가면 영상이 열리고 회람서명으로 이어집니다. 8편까지는 큰 액자를 넓게 1줄로 걸고, 9편부터는 액자·명판을 줄여 위아래 **2·3·4단**으로 겹치지 않게 늘어놓습니다(한 줄 12열까지, 48편까지 전시). 다단에서도 액자 클릭·근접 안내·빨간 `회람영상` 배지·스포트라이트가 그 행 높이에 맞춰 동작합니다.
- **만천초 교표** — `assets/mancheon-logo.png`(바깥 흰 여백만 투명 처리, 안쪽 파랑·연두·`만천` 글자 원본 유지)를 상단 제목·입장 카드·파비콘에 쓰고, 3D 복도에서는 복도 끝 `신조어 LED` 간판 왼쪽과 입구 벽면 현판 왼쪽에 엠블럼으로 그려 넣었습니다.
- **반대편 사진 갤러리 벽(`+Z`, `z ≈ 3.1`)** — 교육영상 벽과 마주 보는 벽에 나무 액자 + 금색 테 + 마트지로 사진을 걸고, 액자마다 작은 황동 화상 조명과 제목 명판을 달았습니다. 액자 뒤에는 창문 사이로 이어지는 은은한 갤러리 밴드(금장 테)를 둘렀습니다. 기본 4점(만천초 사계절: 봄 벚꽃 교정 / 여름 푸른 운동장 / 가을 단풍 숲길 / 겨울 눈 내린 교정)은 `scene3d.js`의 Canvas 2D 그림이고, 관리자에서 올린 사진이 이어 붙으며, 장수 제한 없이 12점까지는 한 줄, 13점부터는 위·아래 2단, 25점부터는 3단으로 이어 걸립니다(가로 자리가 모자라면 열을 늘리고, 더 많으면 단을 더합니다). 사진은 원본 비율을 지켜 액자 안에 맞춰지고, 액자를 클릭하면 큰 사진 감상 창이 열립니다(회람서명 연결 없음).
- **시점 회전(360°)** — 화면을 좌우로 끌거나(마우스 드래그·터치 스와이프), `Q`/`E` 키, 오른쪽 아래 `⟲` `🖼️ 사진 갤러리` `⟳` 버튼으로 카메라가 캐릭터 둘레를 부드럽게 돌아 반대편 사진 액자 벽을 정면으로 봅니다. 기본 시작 화면은 기존과 같은 구도(영상 벽 + 오른쪽 갤러리)이며, 캐릭터도 시점에 맞춰 사진 벽 쪽으로 몸을 틀어 감상하는 자세가 됩니다. 사진 벽을 볼 때는 다가간 포스터가 저절로 열리지 않습니다.
- **캐릭터 걷기** — `char_{boy,girl}_{front,back,left,right}.png`(차렷) + `_w1`/`_w2`(발을 떼는 자세). 걷는 동안 상하 바운스와 같은 위상으로 `w1 → 차렷 → w2 → 차렷` 프레임이 바뀝니다.
- **홈 버튼** — 상단 `🏠 홈`은 다른 사이트로 가지 않고, 교육원 복도 처음(입구)으로 캐릭터·카메라·시점을 되돌립니다.

> 참고: 사용자가 채팅으로 말한 `macheonedu` 는 오타이고 실제 폴더 이름은 `mancheonedu` 입니다. 코드는 두 이름 모두 대비합니다.

## 🎵 주크박스 (Google Drive `hongpage_music`)

- 입구 쪽 갤러리 벽(`-Z`, x ≈ -14.55, z ≈ -2.74) 빈 자리에 **클래식 아치형 3D 주크박스**를 세웠습니다. 우드 바디 · 네온 아치 테두리(핑크/골드) · 스피커 그릴 · 유리창 안 레코드판/톤암/떠다니는 음표 · 하단 명판 `🎵 JUKEBOX`.
- **3D 주크박스를 클릭(터치)** 하거나 상단 HUD의 **`🎵 주크박스` 칩**(재생 중에는 곡 제목과 이퀄라이저로 표시)을 누르면 주크박스 모달이 열립니다.
- 모달: 12곡 트랙 목록, 재생/일시정지, 이전곡/다음곡, 셔플, 연속 재생(기본 켜짐), 볼륨 조절, 진행 막대(클릭 이동). 재생 상태·볼륨·셔플·연속 재생은 `localStorage`(`mancheon-academy-jukebox-v1`)에 기억됩니다. 모달을 닫아도 음악은 계속 재생되며, **교육영상 모달이 열리면 주크박스 음악은 자동으로 일시정지**됩니다(소리 겹침 방지).
- 음악이 재생 중이면 3D 주크박스의 네온 아치가 리듬처럼 반짝이고 레코드판이 돌며 음표가 떠오릅니다. **야간 스포트라이트 모드(`💡 조명 끄기`)** 에서는 주크박스 전용 불빛·네온 번짐이 더 도드라집니다.
- 재생 경로: 구글 드라이브 내려받기 주소는 다른 사이트(GitHub Pages)의 `<audio>`에서 브라우저가 막기 때문에(`cross-origin-resource-policy: same-site`), 서버의 `action=media` JSONP 중계로 `hongpage_music` 폴더의 3.5MB 이하 오디오를 base64로 받아 blob URL로 재생합니다. 최근 4곡은 메모리에 캐시하고, 연속 재생이 켜져 있으면 다음 곡을 미리 받아 둡니다.
  - Apps Script(`Code.gs` v1.3.0)가 배포되기 전에는 **hongpage 서버**(`HONG_MUSIC_SERVER`)로, 배포되면 **SCRIPT_URL** 로 `action=media` 를 요청합니다(기존 12곡 재생은 배포 전에도 그대로 유지).
- **곡 추가·삭제 (v1.3.0)**: 관리자 `🎵 주크박스 음악 관리` 에서 제목·가수의 3.5MB 이하 음악을 `hongpage_music` 폴더로 올리고, 목록의 `🗑️ 삭제` 로 드라이브 휴지통으로 보냅니다(삭제 즉시 주크박스 목록 갱신).
- **🔄 목록 새로고침**: 주크박스 모달의 버튼이 서버 `?action=list` 에서 최신 곡 목록을 다시 받아 옵니다. 지금 재생 중인 곡이 목록에 남아 있으면 그대로 이어지고, 목록에서 사라진 곡일 때만 안전하게 멈춥니다. 관리자 패널의 `🔄 목록 새로고침` 과 같은 목록을 씁니다.
- 곡 목록은 서버 `audios` 가 내려오면 그 목록을(기본 12곡은 파일 ID로 제목·가수·길이를 합쳐서) 쓰고, 오디오 목록이 없으면 내장 기본 12곡을 그대로 씁니다.

### 수록곡 (hongpage_music 폴더, Google Drive 파일 ID)

| # | 곡 | 길이 | Drive 파일 ID |
| --- | --- | --- | --- |
| 01 | Jingle Bell Rock — aespa | 2:11 | `1YJ740A8l_XiKzD5rtw6NQtxwj4YFKWYV` |
| 02 | All I Want for Christmas Is You — Mariah Carey | 4:02 | `1B5b0Bzn7b-R_4IgdMVcKCKk7W9a35AMv` |
| 03 | 연수합창 | 1:33 | `15WpuN3Q9ZHELd85yOTAsKrwFQCnF2IOn` |
| 04 | 너에게 못했던 내 마지막 말은 — 다비치 | 4:28 | `1VPv73Z6wlYFKqChVaiEAbeTJKAV_hJo_` |
| 05 | 081 | 4:06 | `1nzlgPurs40wkcM2YanS4xTDCVBYssQSW` |
| 06 | 057 | 4:25 | `1W45bLR4HnU83GnN4svSmkbLvWFm0nl0p` |
| 07 | 064 | 4:17 | `1ju_fiqzbQZ1-Tans15dSfme_5o5O-rim` |
| 08 | 075 | 3:58 | `13LDxmWwgzuNAUzL0WQVGEJNp0ETc25GU` |
| 09 | 079 | 3:37 | `19hUC7WsMCx8EY_KVp-YvbxurhaVPZZDJ` |
| 10 | 123 | 3:00 | `1jHqQDPMqjy5lIBZjLvAkOXk91OtbV5z7` |
| 11 | 456 | 3:00 | `13FaXtoktQijtO91xJAK5Xb1R5oNcSssl` |
| 12 | 시든 꽃에 물을 주듯 — HYNN | 3:19 | `1yFTH42HWcX0nf0rFsDfHfxI9dVqYOwVy` |

> 폴더에 있는 12개 파일을 그대로 수록했습니다. 10번(`123`)과 11번(`456`)은 같은 파일의 중복 업로드입니다.

## 로컬 실행

```bash
python3 -m http.server 8000 --bind 127.0.0.1   # 이 폴더에서 실행 후 http://127.0.0.1:8000
```

## 파일 구성

- `index.html` · `style.css` · `app.js` — UI, 영상 시청/진행률, 관리자, Drive 연동, 🎵 주크박스 모달·재생·목록 새로고침, 시청 기록 초기화
- `scene3d.js` — Three.js 3D 복도(원목 마루·LED 매입등·스포트라이트·웨인스코팅·창문·화분·벤치·러너)·3D 아바타·입구 유리문·복도 끝 대형 신조어 LED 전광판·입구 쪽 아치형 주크박스·영상 액자 다단 배치
- `assets/mancheon-logo.png` — 만천초 교표(바깥 흰 여백 투명), `assets/mancheon-logo-favicon.png` — 파비콘용
- `slang.json` — LED 전광판에 흐르는 요즘 신조어 목록(매일 갱신 가능)
- `winter.*` `committee.*` `budget.*` `logo.png` — 교육영상 3편과 포스터 썸네일·로고 (`winter.jpg`·`committee.jpg` 는 영상에서 뽑은 1280×720 고해상 포스터)
- `char_boy_front/back/left/right.png` · `char_girl_front/back/left/right.png` — 3D 아바타용 4방향 캐릭터(흰 배경 제거·512×1260 투명 PNG)
- `apps-script/Code.gs` — Google Drive `mancheonedu` 폴더 연동 백엔드
