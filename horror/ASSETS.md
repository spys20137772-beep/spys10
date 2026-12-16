# 공포 탈출 — 에셋 출처와 교체 방법

## 지금 들어 있는 것 (전부 이 프로젝트에서 직접 만든 것)

| 항목 | 만든 방법 | 라이선스 |
|---|---|---|
| 괴물 `assets/models/monster_temp_high.glb` / `_low.glb` | `tools/make_monster2.py` — 몸은 하나의 표면으로 조각(마칭 큐브), 얼굴은 고해상도로 따로 조각. 갈비뼈·척추·관절·턱·이빨·눈, Mixamo식 뼈대 + 턱 + 머리카락 체인 12개(실행 중 물리), Idle/Walk/Run/Lunge/Scream | 이 프로젝트 소유 (자유 사용) |
| 벽·바닥·천장·문·금속 PBR 텍스처 | `js/textures.js` — 실행할 때 색/노멀/거칠기 맵을 절차적으로 생성 | 이 프로젝트 소유 |
| 비명·괴물 소리·겁먹은 숨소리·헉 소리·뼈 부러짐·핏방울·악마 웃음·철문·지옥 앰비언스 (`assets/audio/*.mp3` 38개) | **Horror Sound Effects Library — Little Robot Sound Factory** (www.littlerobotsoundfactory.com), https://opengameart.org/content/horror-sound-effects-library — 무음 앞부분 자르기·음량 정규화·MP3 변환 | **CC BY 3.0 (출처 표기 필수)** |
| 발소리(나무 마루), 괴물 맨발(젖은 발소리 피치 다운), 문·사물함, 유리·병, 깡통, 노크, 쿵, 스위치, 바람 | OpenGameArt CC0: rubberduck "100 CC0 SFX #2", "100 CC0 metal and wood SFX", "75 breaking/falling/hit"; Kenney "50 RPG sound effects"; "Various Sound Effects"(삐걱이는 바닥, 서랍=미닫이문) | CC0 |
| 심장 박동 | bart "Heartbeat sounds" (OpenGameArt) — 한 박씩 잘라 씀 | CC0 |
| 폰 진동 | themightyglider "Electric Buzz" (OpenGameArt) — 저역 통과 후 두 번 반복 | CC0 |
| 타이틀·추격 배경음악 | `js/audio.js`의 `MUSIC` — 직접 작곡 | 이 프로젝트 소유 |
| 배경음악 (타이틀: 망가진 오르골 자장가, 추격: 140BPM 고동 + 현 트레몰로) | `js/audio.js`의 `MUSIC` — 직접 작곡해 실행 중 생성 | 이 프로젝트 소유 (저작권 없음) |
| 3D 엔진 | three.js r170 (CDN: cdn.jsdelivr.net) | MIT |
| 글꼴 | Nanum Myeongjo, Noto Sans KR (Google Fonts) | SIL OFL 1.1 |

작업 환경에서 외부 사이트 다운로드가 막혀 있어서, 실제 스캔 에셋은 아래 링크에서 받아 넣어야 합니다.

## 받을 것과 넣을 폴더

### 1. 괴물 모델 (가장 중요) — Mixamo, 무료(Adobe 계정 필요)
- https://www.mixamo.com
- 캐릭터: 마른 인간형 좀비/변이체 계열 (예: 검색어 `zombie`, `parasite`, `mutant`)
- 애니메이션 4개 (검색어): `Zombie Idle`, `Zombie Walk`, `Mutant Run`(또는 `Zombie Running`), `Zombie Scream`(또는 `Zombie Attack`)
  - Walk/Run은 **In Place** 체크
  - 포맷 FBX Binary, 첫 번째만 With Skin, 나머지 Without Skin
- Blender(무료)로 합쳐서 GLB로 내보내기 → 액션 이름을 `Idle`, `Walk`, `Run`, `Lunge`로
- 넣을 곳: `assets/models/monster.glb`
- `assets/manifest.json`에서 `"monster": "assets/models/monster.glb"`
- 라이선스: Mixamo 캐릭터/애니메이션은 게임 안에서 상업·비상업 사용 가능, 원본 파일 재배포 불가

대안 — Sketchfab: https://sketchfab.com/search?type=models&q=creature+rigged+animated (필터에서 Downloadable + 라이선스 CC BY 또는 CC0만)
CC BY면 이 표에 작성자·모델 이름·링크를 적어야 합니다.

### 2. PBR 텍스처 — Poly Haven (CC0) / ambientCG (CC0)
각 폴더에 `color.jpg`, `normal.jpg`(OpenGL 노멀, Poly Haven은 `nor_gl`), `rough.jpg` 세 파일. 1K 또는 2K 권장.

| 폴더 | 용도 | 찾을 곳 (검색어) |
|---|---|---|
| `assets/textures/wood/` | 복도 나무 마루 | https://polyhaven.com/textures/wood (worn wood floor) |
| `assets/textures/plaster/` | 위쪽 벽 회벽 | https://polyhaven.com/textures/plaster-concrete (plaster wall) |
| `assets/textures/paint/` | 아래쪽 초록 페인트 벽 | https://ambientcg.com/list?q=painted+plaster (Paint/PaintedPlaster) |
| `assets/textures/ceiling/` | 천장 텍스 | https://ambientcg.com/list?q=ceiling |
| `assets/textures/door/` | 교실 미닫이문 | https://polyhaven.com/textures/wood (painted wood planks) |
| `assets/textures/metal/` | 사물함, 신발장 | https://ambientcg.com/list?q=painted+metal |
| `assets/textures/concrete/` | 계단, 바깥 | https://polyhaven.com/textures/concrete |
| `assets/textures/plywood/` | 책상 상판 | https://ambientcg.com/list?q=plywood |

넣은 뒤 `assets/manifest.json`의 `"textures"`에 폴더 이름을 추가: `["wood","plaster",...]`

### 3. 배경음악 교체 (선택) — Kevin MacLeod / incompetech.com (CC BY 4.0)
- 추천: 타이틀 `Ghost Story`, 추격 `Bent and Broken` (또는 `Night of Chaos`)
- 받는 곳: https://incompetech.com (Royalty Free Music에서 곡 이름 검색)
- 넣을 곳: `assets/audio/music/title.mp3`, `assets/audio/music/chase.mp3`
- `assets/manifest.json`에 추가:
  ```json
  "music": { "title": "assets/audio/music/title.mp3", "chase": "assets/audio/music/chase.mp3" },
  "credits": "음악: \"Ghost Story\", \"Bent and Broken\" — Kevin MacLeod (incompetech.com), CC BY 4.0"
  ```
- CC BY 4.0이라 출처 표기가 필수 — `credits`에 적으면 시작 화면 아래에 표시됩니다.

### 4. 효과음 (선택) — Freesound (CC0 필터)
https://freesound.org/search/?f=license:%22Creative+Commons+0%22
`assets/audio/<이름>.mp3`로 넣고 manifest의 `"audio"`에 이름 추가. 이름: `step0`~`step5`, `mstep0`~`mstep3`, `creak0`~`creak3`, `slam`, `sting`, `scream`, `heart`, `mbreath0`, `whisper`, `room`, `wind` 등 (`js/audio.js`의 jobs 목록).

## 실행 방법
- 웹 링크(아티팩트): 그대로 실행됨. 단 .glb 파일은 그 서버가 직접 제공하지 않아서, 받은 파일을 채팅에 보내 주면 제가 넣어 드립니다.
- 내 PC에서: 이 폴더에서 `python -m http.server 8000` → http://localhost:8000 (파일을 더블클릭해서 열면 모듈이 안 읽힘)
