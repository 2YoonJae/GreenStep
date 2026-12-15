# GreenStep — 프로젝트 안내 (Claude용)

팀 아이스볼의 ESG 소프트웨어 창업 수업 프로젝트. 청년의 봉사활동을 SROI(사회적 가치, 원)로 환산해 청년에게는 **봉사 이력서**를, 기관에는 **ESG 경영 보고서**를 제공하는 플랫폼.

- GitHub: https://github.com/2YoonJae/GreenStep (public, 브랜치 `main`, **레포 최상위 = `src/` 폴더**)
- 사용자용 상세 문서: `src/README.md` (기능·아키텍처·실행법). 구조가 바뀌면 README도 함께 고친다.

## 기획 원본 (Notion, 공유 페이지)

명세가 애매하면 코드보다 먼저 Notion을 확인한다 (Notion MCP `notion-search` / `notion-fetch`).

- **「GreenStep - 사회적 가치 전환 플랫폼」** — 기획서 원본 (서비스 개요, 사용자, 화면, SROI 산정)
- **「GreenStep_기술_아키텍처」** — 하위 페이지. 1번 「회원·기관 DB」 표 + ERD 이미지가 DB의 기준. API 설계(FastAPI `/api/v1`), 인증 방식
- 노션의 옛 명칭(ESG 이력서, CSR 보고서)은 아래 "명칭"대로 바꿔 쓴다.

## 작업 규칙 (사용자 지시 — 반드시 지킬 것)

1. **작업은 `src/` 폴더 안에서만 한다.** (이 CLAUDE.md도 `src/CLAUDE.md`로 레포에 포함)
2. 백엔드·DB·워커 구현 **허용** (예전의 "백엔드 구현 금지" 규칙은 폐기됨). 단 프론트 `Api` 인터페이스 + mock 구현은 계속 유지한다.
3. **디자인은 원본 시안 그대로** — `src/GreenStep_mokup.html` (파랑 `#256ef4`, KRDS풍). 새 요소도 원본 CSS 클래스·토큰(`web/src/styles/original.css`)으로 만든다.
4. 요구사항 질문은 **AskUserQuestion 선택창** 형식으로 한다.
5. 커밋/푸시는 요청 있을 때만. 커밋 작성자는 레포 로컬 설정(`2YoonJae` + GitHub noreply `265695545+2YoonJae@users.noreply.github.com`)을 쓴다. 전역 git 설정은 개인 이메일이므로 커밋 전 `git config --local user.email`이 noreply인지 확인한다. 개인 이메일을 커밋에 넣지 않는다.
6. 이미 확정된 결정(아래)은 다시 묻지 않는다. 보류 항목만 새로 확인한다.
7. **비밀값은 절대 출력·커밋하지 않는다** — `src/api/.env`(1365 인증키). 공개 레포이므로 커밋 전 `git status`로 `.env`·덤프·개인정보 파일이 없는지 확인한다.
8. 디자인 참고 파일(`src/ESG_경영보고서_A/B/C안_*.pdf`, `청년 봉사 이력서.html`, `GreenStep_mokup.html`, `청년 보고서.html`, 레포 안 `mokup/` 폴더)은 `.git/info/exclude`로 **공개 레포에서 제외**했다. 연락처 등 개인정보가 들어 있을 수 있으므로 사용자 허락 없이 올리지 않는다.

## 명칭 (확정)

| 대상 | 쓰는 이름 | 쓰지 않는 이름 |
| --- | --- | --- |
| 청년 산출물 | **봉사 이력서** | ESG 이력서, 봉사 가치 이력서 |
| 기관 산출물 | **ESG 경영 보고서** | CSR 보고서 |
| 포털 | **Green청년** / **Green기관** / **관리자** | 기관 서비스 메뉴 |

## 폴더 구조

```
esg/
├─ doc/ · img/                 # 기획 자료, 로고 원본(img/GreenStep_Label.png) — 레포 밖
   (레포 안 src/doc/ · src/image.png 도 사용자 자료 — 허락 없이 커밋하지 않음. ERD 그림 doc/GreenStep_ERD.svg)
└─ src/                        # ← Git 레포
   ├─ CLAUDE.md
   ├─ README.md
   ├─ docker-compose.yml       # web · backend · db · worker
   ├─ .gitignore               # .env, 덤프(*backup*.sql), api/data/, node_modules, dist …
   ├─ nginx/nginx.conf         # SPA try_files + /api/ → backend:8000 (resolver 127.0.0.11)
   ├─ api/                     # 1365 수집 워커: greenstep_collector.py, .env(비밀), .env.example, Dockerfile
   │                           #   data/*.json 은 옛 파일 수집 방식의 잔재(미사용, git 제외)
   ├─ backend/                 # FastAPI + SQLAlchemy 2 + Alembic + psycopg3 + argon2 + PyJWT
   │  ├─ alembic/versions/     # 0001 스키마(.sql 원본+.py), 0002 수집 테이블, 0003 image_url 삭제, 0004 기관 코드 키, 0005 이력서 발급본, 0006 기록 확장, 0007 ESG 경영 보고서, 0008 1365 기록 정보, 0009 관리자·공고 심사·직원 정보·관심 활동·결제, 0010 공개 공고 가중치 상태 정리, 0011 공지·FAQ 테이블 + 1365 관리자 확인 정보, 0012 1365 활동 장소 + 확인서 원래 파일명(여러 장), 0013 이력서 무료 재발급 안내 문구(데이터만), 0014 청년 현재 거주 지역, 0015 공고 하루 활동 시간 + 신청 날짜(application_dates)
   │  └─ app/                  # main, config, db, models, schemas(camelCase), security, domain, deps, records(기록 공통 계산), seed
   │     └─ routers/           # auth(가입·로그인·비밀번호 변경·탈퇴), admin(관리자), org(공고·기록 승인·기관/직원 정보), reports(ESG 경영 보고서), youth(신청·기록 제출·이력서·관심 활동, /verify), public
   └─ web/                     # React 18.3 + TS 5.6 + Vite 6 + Tailwind 4.1 + react-router 6
      ├─ public/brand/         # greenstep-mark.png(로고), favicon.png, apple-touch-icon.png
      ├─ public/images/        # 배너 사진 hero/education/care.png (animals·digital·environment·food.jpg는 미사용)
      ├─ public/mockups/       # 문서 디자인 목업: resume.html, report-a/b/c.html + greenstep-data.js(DB 테이블 형태 예시 데이터)
      └─ src/
         ├─ api/               # types.ts(Api 인터페이스), endpoints.ts, http/, mock/, index.ts(모드 전환)
         ├─ data/              # types.ts(테이블 형태 타입), seed.ts(mock 전용)
         ├─ lib/               # sroi(가격·가산 항목), difficulty, aggregate, menu(포털·메뉴), auth, theme, csv, popup(openPopup·창 간 메시지), payment(결제 창), saved(관심 활동), info(약관·개인정보처리방침) …
         ├─ components/        # Layout(포털 탭·유틸바·메가메뉴), HeroBanner, SubPage, Guards, PopupShell(새 창 틀), AccountSecurity(비밀번호 변경·탈퇴), ui
         ├─ pages/             # Home, About(서비스 소개), Activities, ActivityDetail, Support, Verify, Login, Signup
         │  ├─ popup/          # 새 브라우저 창 화면: DocMockupWindow, InfoWindow(약관·개인정보), RejectWindow(기록 반려), ApplicantWindow(신청자 봉사 활동 확인, 관리자 겸용), PaymentWindow(결제 목업), AdminWindows(공고 검토·1365 검증·이력서/보고서 보기), FormWindows(회원정보 수정·탈퇴·관리자 청년/직원 수정·공지/FAQ 입력), RecordWindow(봉사 기록 + 공고 상세 + 반려 사유)
         │  ├─ youth/          # MyPage, Records, RecordNew, Resume
         │  ├─ org/            # Dashboard, OrgActivities, ActivityForm, Reports(ESG 경영 보고서), OrgMyPage
         │  └─ admin/          # AdminHome, AdminYouth(목록·상세·수정·삭제), AdminOrgs(목록·등록·수정·상세·직원 수정/삭제), AdminReview(공고 승인·1365 검증), AdminSupport(공지·FAQ 관리)
         └─ styles/            # index.css, original.css
```

## 실행

- Docker (기본): `cd src && docker compose up -d --build`
  - 웹 http://localhost:8080 (`WEB_PORT`), API 문서 http://localhost:8080/api/v1/docs
  - DB 호스트 포트 `127.0.0.1:5433` (`DB_PORT`). 이 PC에는 별도의 Windows PostgreSQL 19 서비스가 5432를 쓰고 있어 5433으로 피했다 (건드리지 않음).
  - 컨테이너 이름이 고정(`container_name: greenstep-*`)이라, 다른 폴더/프로젝트명으로 띄운 같은 이름 컨테이너가 남아 있으면 `Conflict. The container name "/greenstep-web" is already in use` 오류가 난다 → `docker rm -f greenstep-web` 후 다시 `up -d --build` (볼륨은 그대로)
  - `api/.env`가 없으면 compose 전체가 실패한다 (`env_file` 필수). 다른 PC에서는 `copy api\.env.example api\.env` 후 Decoding 키 입력. → `required: false`로 바꾸자는 제안이 미결정 상태.
- 웹만 개발: `cd src/web && npm install && npm run dev` (http://localhost:5173)
- API 모드 `VITE_API_MODE`: Docker 빌드 기본 **http**(DB 사용), `web/.env.example`·로컬 dev 기본 **mock**
  - mock: localStorage `greenstep-demo-v10`, 세션 `greenstep-session-v1`, 푸터 "데모 데이터 초기화"
  - http 모드: 전체 기능 구현(신청·1365 확인서 제출·관리자 검증·기관 승인/반려·봉사 이력서·ESG 경영 보고서·관리자·공지/FAQ·결제 목업). 없는 경로는 501
- DB 직접 보기: `docker exec -it greenstep-db psql -U greenstep` 또는 DB 도구 `localhost:5433` (user/pw/db 모두 `greenstep`)
- DB 초기화: `docker compose down -v` (데이터 전부 삭제 — 사용자 확인 필요)
- 데모 계정 (비밀번호 `demo1234`): 청년 `youth@demo.kr` → `/login`, 기관 `org@demo.kr`(성남) · `mapo@demo.kr`(마포) · `eco@demo.kr`(환경모임) → `/org/login`. http 모드는 `DEMO_MODE=true`일 때 사용자가 없으면 시드.
- **관리자 계정 `admin` / `admin1!`** (사용자 지정) → `/admin/login` (유틸바 「Green관리자」 탭 — 푸터 링크는 2026-12-01 제거). 서버는 관리자가 하나도 없으면 시작 시 `ADMIN_LOGIN_ID`/`ADMIN_PASSWORD`(기본값 위)로 생성(`DEMO_MODE` 무관, `seed.py _seed_admin`). 로그인 아이디는 `users.email`에 `admin` 그대로. mock `seedAdmins`
  - 김지원 지난 봉사 기록 시드(`seed.py` `_seed_demo_records`): 김지원 기록이 0건이면 시작 시 적재(기존 DB에도). 기관 3곳(성남 이웃돌봄복지관 + 마포 청년배움센터·우리동네 환경모임, CLOSED 공고 4개) · 승인 44 · 반려 1 · 대기 1 → 115시간 · 1,383,552원 (홈 목업 `greenstep-data.js`와 같은 수치). 가중치 1.2 공고는 운영자 확인(CONFIRMED) 가정

## DB (PostgreSQL 19, Docker `postgres:19`)

- 볼륨은 PG18+ 방식 `pgdata:/var/lib/postgresql` (볼륨명 `src_pgdata`).
- 노션 11개 테이블: users, organizations, org_members, activities, applications, participations, evidence_documents, verification_logs, record_attributions, valuation_rules, social_value_calculations
- 청년 프로필(2026-12-02): **희망 분야 제거**(`target_field` 컬럼만 남김, API·화면에서 뺌) → **현재 거주 지역** `user_profiles.residence_region`(시·도, REGION_CODE 키) · `residence_city`(시·군·구) — 가입 때 필수(서버 400), 회원정보 수정·관리자 청년 수정에서 변경(`components/ResidenceFields.tsx`). 김지원 = 경기 성남시(`seed.py _seed_demo_residence`)
- 확장 1:1 테이블 (사용자가 "확장 테이블로 분리" 선택): user_profiles, organization_profiles, activity_details, participation_details(0006: note, submitted_at, reviewed_at, reviewed_by, reject_reason — 시드 기록은 행 없음)
- 수집용: sync_runs, external_sync_state
- 0009: `admin_accounts`(user_id PK) · `saved_activities`(user_id, activity_id PK) · `payments`(kind RESUME/REPORT, target_id, amount_krw, method CARD/TRANSFER/EASY, status) · `org_members` phone·department·position · `activity_details` weight_note·review_reason·reviewed_at · `activities.status`에 PENDING·REJECTED 추가 · `esg_reports.revision`(0~3) · `organization_keys_used_ck` 제거
- 기관 코드 키: `organization_keys`(key_code PK, organization_id UNIQUE, issued_at, used_at=처음 가입 시각) + `organizations.business_api_key`(사본). **2026-12-01 사용자 지시로 변경: 기관이 먼저 연락 → 관리자가 기관 정보를 등록하며 임의 키 `GS-XXXX-XXXX` 발급(바로 APPROVED) → 직원이 키 + 개인정보(이름·이메일·비밀번호·연락처 필수, 부서·직책 선택)로 가입. 키 1개 = 기관 1곳, 직원 여러 명(첫 활성 직원 OWNER, 이후 MANAGER, 바로 ACTIVE)**. **2026-12-01 추가 지시: 가입 화면 「확인」으로 키가 확인돼야 가입 버튼이 열림(키를 고치면 다시 확인, 서버도 키 검사). 기관 소개는 관리자가 등록 때 넣지 않고(`AdminOrgIn.intro` 는 수정 때만) 첫 직원이 가입할 때 입력(필수) — key-check 응답 `needsIntro`(= `organization_profiles.intro` 비어 있음), 가입 `intro` 는 소개가 없을 때만 저장, 이미 있으면 무시(마이페이지에서 수정)**. 키 재발급 = 기존 행 삭제 후 새 행. 기관 이용 중지 = `verification_status` REJECTED(가입·공고·보고서 불가). 심사 대기(PENDING)·데모 심사 승인 버튼은 폐기. 데모 키 `GS-DEMO-0001~0003` = 성남·마포·환경모임에 연결(`seed.py _seed_org_keys`, mock `seedOrgKeys`)
- 노션과 다르게 정한 점 (ERD 기준): `business_no` 숫자 10자리 VARCHAR(10), `org_members.password_hash` 없음, `businiess_api_key`는 0004에서 `business_api_key`로 추가, DATETIME → TIMESTAMPTZ, 상태값은 영문 코드 + CHECK
- 기관 유형은 노션 예시 기준. 공고 상태: `DRAFT` / `PENDING`(관리자 승인 대기) / `REJECTED`(반려) / `RECRUITING` / `CLOSED` / `CANCELLED`. 출처 `source_type`: `GREENSTEP` / `1365`
- 봉사 이력서 발급본: `resume_documents`(0005) — confirm_no `GSR-연도-순번-코드` UNIQUE, total_minutes, total_value_krw, `snapshot` JSONB(= API `ResumeDoc` JSON 그대로, 발급 후 고정), issued_at. 재발급 = 새 행
- ESG 경영 보고서: `esg_reports`(0007) — organization_id, year, version(UNIQUE 셋), design `A|B|C`, status DRAFT/PAID/PUBLISHED, 본문 컬럼 headline·greeting·signer·intro·highlights·plan, ai_usage_greeting/intro(0~3), snapshot JSONB(= API ReportSnapshot), confirm_no `GS-연도-순번-코드` UNIQUE, paid_at·published_at. 발행본은 snapshot·confirm_no·published_at 필수(CHECK), 기관·연도당 발행 전 보고서 1개(부분 UNIQUE 인덱스)
- 1365 기록 정보: `participation_details`(0008) external_title·external_org_name·external_category(CHECK 4개 분야)·certificate_name. 파일은 `evidence_documents`
- 0011: `notices`(title, body, pinned, notice_date) · `faqs`(category 청년/기관/사회적 가치/기타, question, answer, sort_order) — 처음 공지 4개·FAQ 9개를 마이그레이션이 넣음(mock `seedNotices`/`seedFaqs` 같은 문구) · `participation_details` verified_work·verified_place·verified_org
- **0015 (2026-12-03)**: `activity_details.daily_start_time/daily_end_time`(기관이 정한 하루 활동 시간, hours_per_session = 이 시간 0.5h 내림, 1365 공고 NULL, 기존 GreenStep 공고는 10:00 + 회당 시간으로 채움) · `application_dates`(application_id+activity_date PK, start/end_time = 신청 시점 공고 시간 복사, ON DELETE CASCADE)
- 스키마 변경은 새 Alembic 마이그레이션으로 (기존 0001~0015 수정 금지). backend 컨테이너가 시작 시 `alembic upgrade head` 실행.

## 백엔드 · 인증

- 라우터: `/auth/*`(청년 가입·기관 직원 가입 `{orgKey, manager}`·청년/기관/관리자 로그인, refresh, logout), `PATCH /me`, `POST /me/password`·`/me/withdraw`, 청년 `POST|DELETE /activities/{id}/applications`·`GET /me/applications`·`GET|POST /me/participations`·`POST /me/participations/external`·`GET|POST /me/resume`·`GET /me/saved`·`PUT|DELETE /me/saved/{id}`, `/org/*`(me·`PATCH /org/me`·`PATCH /org/me/member`, dashboard, activities CRUD·상태, participations 목록·approve·reject, **applicants 목록·`POST /org/applications/{id}/records`(기관 직접 확인 → 승인/반려)**), `/admin/*`(아래), 공개(`/activities`, `/stats`, `/verify`, `/notices`, `/faqs`)
- 신청·기록 규칙(mock과 동일): 신청은 GreenStep 공고·모집 중·마감일 전·정원 이내(공고 행 `FOR UPDATE`), 재신청은 같은 행을 APPLIED로. **2026-12-03: 신청 = 활동 기간 안 날짜 여러 개 `POST {dates}`(오늘 이후, 빈 목록 400), 이미 신청했으면 같은 API로 날짜 변경(기관이 확인한 날짜·지난 날짜는 뺄 수 없음), 같은 날 시간이 겹치는 다른 공고 신청 409, 취소 = 기관이 확인한 날짜가 없을 때만(날짜도 삭제). 공고 수정 시 신청 날짜가 활동 기간 밖이 되면 400.** `youth.py apply` ↔ mock `applications.apply`. 기록 제출은 유효 신청(APPLIED/시드의 APPROVED) 필요, 활동 기간 안·오늘 이전, 0.5시간 단위 내림 0.5~12h, 같은 날짜 중복(반려 제외) 409 → PENDING + 제출 시점 계산 행. 승인 시 approved_minutes = 내림 시간, verification_logs·record_attributions 갱신, 처리 담당자 기록. 반려 사유 필수
- **신청자 확인 창 날짜별 처리 (2026-12-03)**: `OrgApplicant.days`(신청 날짜 + 그 날짜 기록 상태·실제 시간·반려 사유, 신청 날짜 외 기록도 포함 — `org.py _days` ↔ mock `applicantsOf`) + 요약(신청 날짜·승인 n회 n시간·반려·미확인, 활동한 날 목록). 날짜 행마다 시간 입력 + 승인/반려, 「다른 날짜 기록」(예전 신청). 아직 오지 않은 날짜가 남으면 창 왼쪽 아래 **「임의 승인 · 임의 반려」**(`OrgRecordIn.force` → `new_participation(allow_future)`, 메모 「(임의 처리)」) — `PopupShell leftActions`
- **GreenStep 공고 봉사 확인 = 기관이 직접 승인/반려** (사용자 지시, 2026-11-29): 청년은 신청만, 기록은 내지 않음. 기관 대시보드 「신청자 봉사 활동 확인」(2026-12-02: **공고별로 묶어 표시** + 활동 선택·청년 이름 검색 — `components/ApplicantGroups.tsx`, 관리자 기관 상세도 같음. 「우리 기관 공고에 신청한 청년 n명」 문구·「승인 대기 기록」 표 제거, KPI 4번째 = 게시 중인 활동)(자기 기관 GreenStep 공고의 유효한 신청 목록, `GET /org/applicants`) → 「활동 확인」 새 창(`/popup/org/applicant/:applicationId`)에서 활동일·시작·종료 시간 입력 후 **승인**(바로 APPROVED → 청년 기록·이력서 발급 대상·기관 집계 반영) 또는 **반려**(사유 필수, REJECTED). 서버 `POST /org/applications/{id}/records` = `records.py new_participation`(청년 제출과 같은 검사·스냅샷, 메모 "기관 담당자 확인 기록") + `org.py _decide`. 신청 행 `FOR UPDATE`. 한 신청에 여러 회차 승인 가능(같은 날짜 중복 409). mock 동일(`newParticipation`). (「승인 대기 기록」 표는 2026-12-02 삭제 — 서버 승인/반려 API 는 남음)
  - 2026-11-29 실제 화면으로 검증: 청년 신청 클릭 → 기관 「활동 확인」(실제 마우스 클릭 → 새 창) → 승인 → 창 닫힘·대시보드 갱신·토스트 → 청년 이력서 1건 반영·발급, DB 각 테이블 확인. 반려·중복·미래·기간 밖·12시간 초과·청년 토큰 거부 확인 후 테스트 데이터 삭제
  - 팝업 차단으로 현재 탭에서 열린 경우 `closePopup()`이 닫는 대신 이전 화면으로 돌아감
- **활동 기록 제출 화면은 1365 활동확인서 기록만** (사용자 지시, 2026-11-27): `RecordNew.tsx`에서 GreenStep 공고 기록 탭·폼과 메모 입력 제거, MyPage 신청 목록의 「기록 제출」 버튼 제거. 서버의 GreenStep 기록 제출 API(`POST /me/participations`)는 남아 있으나 화면에서 쓰지 않음
  - 첨부 버튼: 브라우저 기본 '파일 선택' 대신 원본 디자인 버튼 「활동확인서 첨부」 + 선택한 파일명·크기 + 「빼기」(실제 input은 `sr-only`)
  - 서버 `POST /me/participations/external` (multipart: activityTitle, orgName, **place(활동 장소, 필수)**, category, date, startTime, endTime, **certificates 여러 장(최대 5장)**, 예전 `certificate` 한 장도 받음): **JPG·PNG 사진만**(2026-12-01부터 PDF 제외), 한 장 5MB, **확장자 + 파일 앞부분 시그니처** 확인, 같은 날 같은 활동명 중복 409. activity_id NULL · record_source `1365` · PENDING(화면 EXTERNAL_PENDING) · verification_method `OFFICIAL_SITE` · 가중치 1.0. 파일은 `UPLOAD_DIR`(Docker 볼륨 `uploads` → `/data/uploads`)의 `evidence/{participation_id}/{임의hex}.{ext}` — 원래 파일명은 경로에 안 씀(`evidence_documents.original_name`에 표시용으로만), 웹으로 서비스 안 함. `.gitignore`에 `uploads/`
  - **2026-12-01 사용자 지시**: 확인서 **여러 장**(파일마다 `evidence_documents` 행, API `Participation.certificates[{id,name}]`, 관리자 `GET /admin/participations/{id}/certificates/{fileId}` — 예전 `/certificate`는 첫 장) · 청년이 **활동 장소**(`participation_details.external_place`, API `place`) 입력 → 관리자 검증 창의 활동 장소 기본값, 관리자가 고쳐 승인하면 external_place·verified_place 모두 갱신. 이력서 장소 = verified_place 없으면 external_place
  - 활동명·기관·분야는 `records.py record_title/record_org/record_category`로 (공고 없으면 participation_details 값)
  - **검증 주체 = GreenStep 관리자** (2026-12-01 확정): 관리자 「1365 확인서 검증」에서 첨부 사진(`GET /admin/participations/{id}/certificate`, 관리자만)을 보고 **활동 장소 · 확인 기관을 직접 적어(필수)** 승인(APPROVED → 이력서 반영, 기관 집계에는 없음, verifier MANUAL) / 반려(사유). mock 은 파일명만
  - **2026-12-01 사용자 지시 (검토 창 수정)**: 「봉사 종류」 입력 → **「봉사 제목」**(= 청년이 쓴 활동명 `external_title`) + 그 아래 **「활동 분야」**(select, `external_category`)로 바꿈. 청년 제출 정보(봉사 제목·활동 분야·수요처·활동일·시작/종료)를 **검증 대기 중에만** 관리자가 고칠 수 있고 **승인할 때 함께 저장**(`RecordReviewIn` title·category·orgName·date·startTime·endTime, `admin.py _apply_record_edits`: 미래 날짜·0.5~12h·같은 날 같은 제목 중복 409 검사, 분야나 시간이 바뀌면 `social_value_calculations` 새 행 — 분야 바뀌면 새 분야 단가, 아니면 제출 시점 단가, 가중치 1.0). 새 승인은 `verified_work` 를 비우고 이력서 [수행 내용] = 봉사 제목(`record_work` = verified_work 있으면 그것(예전 승인분), 없으면 external_title ↔ mock `lib/resume.ts`). mock 은 수요처를 따로 두지 않음
  - **반려 기록 재제출 (2026-12-03)**: `POST /me/participations/{id}/resubmit`(multipart, 같은 기록을 PENDING으로 — 반려 사유·검증 정보 비움, 새 계산 행, 확인서를 새로 올리면 이전 파일 교체·안 올리면 그대로) ↔ mock `resubmitExternal`. 화면 `RecordNew ?edit=<id>`(입력값 미리 채움 + 반려 사유 표시), 「나의 활동 기록」·봉사 기록 창의 「고쳐서 다시 제출」
  - **2026-12-01 사용자 지시**: 확인서는 **사진 형식만(JPG·PNG, 5MB 이하, 시그니처 확인 — PDF 제외)**. 제출 화면에서 가중치 표시 제거(내부 스냅샷은 1.0). 이력서 카드: 활동장소 = 관리자가 적은 장소, [수행 내용] = 봉사 제목(예전 승인분은 봉사 종류), 확인기관 = 관리자가 적은 기관 + 「GreenStep 확인 · 승인」, 아래 줄 「[GreenStep 확인 · 승인] 1365 활동확인서 확인」, 직무 난이도·가중치 칩 숨김 (`ResumeRecord.place/work/verifiedBy`, `ResumeActivity.verifiedBy`, 서버 `records.py record_place/record_work`, record_org 는 verified_org 우선)
- 보고서 라우터 `/org/reports/*`(summary·목록·작성·PATCH·pay·publish·versions·ai-draft), `PATCH /org/me {intro?, address?, contactEmail?}`(기관 정보 — 기관명·유형·사업자번호는 관리자만). 집계 `reports.py build_snapshot` ↔ mock `lib/aggregate.ts buildSnapshot` 동기 유지(활동일 한국 시간 연도, APPROVED만, pendingCount·weightedShare·byActivity.records/weight 포함). `/verify`는 GS-(보고서, 기관명·버전) · GSR-(이력서) 모두 공개 `/activities`, `/activities/{id}`, `/stats`, `/verify/{no}`(이력서만, 이름 마스킹), `/notices`, `/faqs`
- 일시는 한국 시간(UTC+9 고정)으로 날짜·시각 변환. 기록 단가·가중치·가치는 `social_value_calculations` 최신 행(제출 시점 스냅샷)
- access JWT는 응답 본문 → 웹은 메모리 보관, refresh JWT는 httpOnly 쿠키 `gs_refresh` (path `/api/v1/auth`)
- 역할 YOUTH / ORG / ADMIN(JWT role, `deps.require_admin` = admin_accounts 행). 기관은 `verification_status=APPROVED`여야 공고 등록.
- 비밀번호 변경 `POST /me/password`(모든 역할) · 회원 탈퇴 `POST /me/withdraw`(청년·기관 직원, 비밀번호 확인): WITHDRAWN + 이름 "탈퇴회원"·이메일 `withdrawn-…@deleted.invalid`·학교/연락처 삭제, 유효 신청 취소(인원 감소), 관심 활동 삭제, 발급 이력서 snapshot 의 이름·이메일 삭제, 기관 직원은 membership REMOVED. 기록·집계 수치는 유지
- 관리자 API `/admin/*` (routers/admin.py): overview, youth 목록·상세(신청·기록·이력서·결제)·정지/해제·**수정 `PATCH /admin/youth/{id}`(이름·이메일·학교·거주 지역·새 비밀번호)**, **직원 수정 `PATCH /admin/members/{id}`(+역할)**, **계정 삭제 `DELETE /admin/users/{id}` = 회원 탈퇴와 같은 익명화(`auth.py anonymize_user`)**, **공지·FAQ CRUD `/admin/notices`, `/admin/faqs`**, orgs 등록·수정·키 재발급·직원 해제·ESG 집계(`build_snapshot`)·보고서·신청자 확인(org.py `applicants_of`/`record_for` 재사용, verifier MANUAL), 공고 심사, 1365 검증
- **가중치 수정 (2026-12-03 사용자 지시)**: 모집 중 공고도 가산 항목 변경 가능(체크박스 잠금 해제 — 「선택 안 되는 버그」의 원인). 바뀌면 weight 1.0 + CANDIDATE(공고는 계속 게시), 그대로면 확정값 유지. 관리자 「승인 대기」 탭·overview 에 RECRUITING+CANDIDATE 포함(「가중치 재확인」) → 승인 = 확정 / 반려 = 가산 항목 해제·1.0·review_reason `[가중치 신청 반려] …`(기관 폼에 표시)
- **가중치 (2026-12-01 사용자 지시)**: 기관이 공고 등록 때 가산 항목(직무 난이도 +0.2 · 모집 부족 +0.2 · 취약 지역 +0.1)을 체크 + 신청 사유(필수) → `weight_status` CANDIDATE, weight 1.0 → **관리자가 공고 승인 때 항목 조정·확정** → weight = 1.0+합계(최대 1.5), CONFIRMED(합계 0이면 NONE). 승인된(모집 중) 공고는 가산 항목 변경 불가(임시저장으로 내리면 재심사). 난이도 키워드 자동 분류는 참고 표시만. `domain.py weight_of` ↔ `lib/sroi.ts weightOf/WEIGHT_RULES`, 난이도 키워드 `domain.py` ↔ `difficulty.ts` 동기 유지.
- **공고 심사**: 기관의 게시 요청(입력 status RECRUITING)은 승인 전 공고면 PENDING. 관리자 승인 → RECRUITING(마감일 지났으면 CLOSED) / 반려 → REJECTED + review_reason → 기관이 고쳐 재요청. 기관 상태 전환: DRAFT·REJECTED·PENDING ↔ DRAFT/PENDING, RECRUITING → DRAFT(신청자 없을 때)/CLOSED/CANCELLED. 게시 전 공고는 작성 기관·관리자만 조회, 삭제 가능
- `JWT_SECRET`, DB 비밀번호 기본값은 로컬 개발용.

## 1365 봉사 공고 수집 워커 (`src/api/`)

- 공공데이터포털 15157582 「행정안전부_봉사참여정보서비스_GW」 `https://apis.data.go.kr/1741000/volunteerPartcptnService` (getVltrAreaList, getVltrPartcptnItem)
- **2시간마다** (`INTERVAL_SECONDS=7200`) 수집 → `activities`(source_type='1365') + `activity_details`. 웹은 우리 DB만 읽는다.
- 지역 `REGIONS`: 안양시·서초구·대구 남구 × `REGION_LIMIT`. 상세조회 하루 `DETAIL_DAILY_BUDGET=900`, `DETAIL_REFRESH_HOURS=6`
- `progrmSttusSe` 1/2/3 → DRAFT/RECRUITING/CLOSED, 마감일 지나면 CLOSED. `ADULT_ONLY=true`(청소년 전용 제외)
- 담당자 이름·연락처 저장 안 함, 설명문 속 전화·메일 마스킹. 출처 표기 필수, 신청은 1365 원문 링크로.
- Encoding/Decoding 키 혼동 시 `SERVICE_KEY_IS_NOT_REGISTERED_ERROR` → Decoding 키 사용
- 한 번 수집: `docker compose run --rm -e RUN_MODE=once worker`. 실행 기록: `sync_runs`

## 도메인 규칙

- **SROI = 활동 시간 × 표준 단가 × 기관 가중치**
  - 단가: 2026 최저임금 10,320원, 돌봄·보육 11,120원
  - 가중치 1.0~1.5. 신규 활동은 난이도 가중치 **자동 후보만 표시, 운영자 확인 전엔 1.0**
  - 단가·가중치는 **기록 제출 시점 스냅샷**으로 고정
- 집계·이력서·보고서에는 **기관 승인(APPROVED) 기록만** 반영
- 1365 확인서 기록은 `EXTERNAL_PENDING`(검증 대기)
- **기관 ESG 등급은 매기지 않는다** (등급 표시 제거됨)
- **가격 (2026-12-01 확정)**: 봉사 이력서 **3,000원 — 결제 1번 = 발급 + 재발급 3번 무료, 그 뒤 다시 결제**(2026-12-01 사용자 지시. 남은 횟수 = 발급본을 순서대로 보며 결제한 발급본이면 3, 무료 발급본이면 −1 — `youth.py _resume_free_left` ↔ mock `resumeFreeLeft`, `GET /me/resume/quota`, 무료 없고 결제 수단 없으면 402, 사용자 행 `FOR UPDATE`. `RESUME_FREE_REISSUES` ↔ `lib/sroi.ts`), ESG 경영 보고서 **10,000원**. 결제는 **목업 결제 창**(새 창 `/popup/pay`, `lib/payment.ts requestPayment` → 결제 수단 반환, 팝업 차단 시 안내만) → 서버가 `payments` 행 기록. 이력서 `POST /me/resume {featured, paymentMethod?}`, 보고서 `POST /org/reports/{id}/pay {method}`. 가격 `domain.py RESUME_PRICE/REPORT_PRICE` ↔ `lib/sroi.ts PRICES`
- **ESG 경영 보고서 수정 제한**: 한 번 결제 = 발행 + 발행 후 수정(새 버전) **3번 무료**(`revision` 1~3, 결제 완료 상태로 복사), 4번째 새 버전은 DRAFT(revision 0)로 시작해 재결제. 버튼 "결제하기 (10,000원)", "수정하기 (무료 n회 남음)" / "수정하기 (재결제 필요)"
- **관심 활동**: 청년 계정별 DB(`saved_activities`, `GET /me/saved`, `PUT|DELETE /me/saved/{id}`), 비로그인·기관은 안내만(`lib/saved.ts`). 봉사활동 찾기 `?saved=1`(메뉴 「관심 활동」), 마이페이지 목록
- **공개 공고 목록 = 모집 중만** (2026-12-02 사용자 지시: 마감 공고는 목록에서 빼고 「마감된 활동」 메뉴 삭제, `status` 쿼리 폐기. DB 행은 그대로 — 기록·이력서·기관 활동 관리용, 상세 `/activities/{id}` 는 기록 창에서 열림·신청 불가)
- **가까운 순** (2026-12-02): `sort=nearest&nearRegion=&nearCity=`(화면이 로그인한 청년의 거주 지역을 보냄) → 같은 시·군·구(지역명에 시·군·구 포함) → 같은 시·도 → 시·도 중심 좌표 거리 → 지역명 · 마감일. `domain.py REGION_CENTER/near_rank` ↔ `data/types.ts REGION_CENTER/nearRank`. 거주 지역 없으면 추천순 + 안내 문구
- 봉사 이력서: A4, 확인번호, `/verify`에서 진위 조회
  - 디자인 원본 `청년 봉사 이력서.html`(레포 최상위, 공개 제외 대상) → `pages/youth/Resume.tsx` `ResumeSheets` + `styles/resume.css`(`.rs-` 접두사, 항상 라이트). 제1면 인적사항·SROI 요약·분야별 비중·수행 업무 3열, 제2면~ 「04. 기관 승인 봉사활동 기록」 = **승인 기록 한 건 = 카드 한 장**(`ResumeDoc.records`, 활동일순, 한 면 5장, 마지막 면은 최대 4장 + 합계 줄). 카드의 장소·기관 유형·업무는 `records[].activityId`로 `activities`(공고별 묶음)에서 가져옴. 마지막 면에 증명 문구 + 주홍 직인. 별도 전체 내역 표(05)는 두지 않음. `records` 도입 전 발급본은 공고별 묶음 카드(한 면 4장)로 표시(새로 발급하면 기록별). 「PDF 저장·인쇄」 버튼 있음(실제 발급 문서라 인쇄 허용)
  - 원본 대비 변경: 생년월일·연락처·담당자 이름·기관 전화 제외(DB에 없음), QR → 확인번호 + `/verify`, ESG 영역(S/E/G) → GreenStep 4개 분야, 제출 목적·증빙 필터·CSV 제외
  - 2026-11-29 사용자 지시: 오른쪽 위 「집계기준」 행·01 「희망 분야」 배지 제거, 문구의 "(APPROVED)" 제거, 마지막 면 외 모든 면 왼쪽 아래 = "GreenStep : 청년의 실천을, 사회적 가치로", 마지막 면 표준 단가 괄호(금액)·확인번호 안내 줄 제거, 직인 = **"홍길동인"** 고정(2×2), 화면 아래 PDF 저장 안내 문구 제거. 홈 목업 `resume.html`도 같게
  - **03 수행 업무 = 청년이 고른 대표 활동 3개**: 발급할 때만 선택(바꾸려면 새로 발급, 사용자 선택). `ResumeDoc.featured`(키 = 공고 id, 공고 없으면 "활동명|기관명", `resumeActivityKey` ↔ 서버 `_activity_key`), `POST /me/resume {featured}` → 없는 키 버림·최대 3. 비었으면 승인 시간 상위 3개(`resumeFeatured`). 기본 선택 = 직전 발급본 선택 → 없으면 상위 3개
  - 집계 규칙은 서버 `routers/youth.py _build_resume` ↔ mock `lib/resume.ts buildResumeDoc` 동기 유지. 요약 문구·분야 비중은 발급본에서 화면이 계산(`resumeSummary`, `resumeByCategory`)
- **홈 문서 목업**: 「함께한 시간은 얼마의 가치가 될까요?」의 봉사 이력서 / ESG 경영 보고서 버튼 → 새 브라우저 창(`/popup/mockup?kind=resume|report&v=a|b|c`, `pages/popup/DocMockupWindow.tsx`, iframe)으로 `public/mockups/` 목업 표시. 보고서는 A안(Ocean Corporate)·B안(Editorial Mono)·C안(Swiss Grid) 탭. 원본 디자인은 `mokup/`(이력서 HTML, 보고서 PDF). **보기 전용 — 인쇄·다운로드 기능 없음**(`@media print` 숨김). 수치는 `greenstep-data.js`의 DB 테이블 형태 예시 행에서 집계(김지원 이력서, 성남 이웃돌봄복지관 2026 보고서). ESG 등급·연락처는 넣지 않음
- **보고서 봉사 활동 내역 (2026-12-03)**: 스냅샷 `byDate`(활동·활동일별 인원·기록·시간·가치, 이름 없음 — `reports.py build_snapshot` ↔ `aggregate.ts byDate`). 보고서 화면 「청년 봉사 활동 내역」 표 + CSV, 문서 **4면~**(`ReportDocument LogPages`, 한 면 18줄, `.er-log-a/b/c`). 화면은 창 focus·`greenstep:recorded` 때 집계 다시 읽음. 발행본과 현재 승인 건수가 다르면 「수정하기로 새 버전」 안내. 예전 발행본(byDate 없음)은 4면 없음
- ESG 경영 보고서: 미리보기(워터마크) → "결제 완료"(데모) → 발행, 확인번호 `GS-YYYY-xxxx-XXXX` → `/verify`. 발행 후 수정 = 새 버전(본문·디자인 복사, PAID로 시작)
  - 디자인: 원본 PDF(레포 최상위 `ESG_경영보고서_A/B/C안_*.pdf`, 공개 제외) 3종을 `components/ReportDocument.tsx` + `styles/report.css`(접두사 `er-`/`ea-`/`eb-`/`ec-`)로 이식. 가로형 A4 3면(297×210mm, 인쇄 `@page er-landscape` 가로) — 1면 표지 · 2면 인사말+하이라이트 6지표 · 3면 월별·분야별·활동별·내년 계획. 기관이 보고서마다 A/B/C 선택(`theme`, 예전 teal/green/navy 대체 — mock 예전 저장분은 A로 보정). 시안 웹 글꼴은 보고서 화면에서만 CDN 주입
  - 본문 → 자리: 기관 소개(intro) → 표지 소개문, 인사말 제목·인사말·서명 → 2면, 주요 활동과 성과 → 3면 리드(비우면 승인 기록 수치로 자동 문장), 내년 계획 → 로드맵(줄마다 "시기 | 내용", 최대 4~6줄). 데이터 가공은 `lib/report.ts buildReportView`
  - 기관 소개는 기관이 직접 작성. 새 보고서는 기관 기본 소개(`organization_profiles.intro`)로 채워 시작, 편집기의 「기관 기본 소개로 저장」으로 기본값 갱신. 서명 기본값 "기관명 + 장"
  - 원본 대비 변경: 환경 지표·외부 ESG 평가 등급 → GreenStep 지표(등급 없음), 기관장 사진 자리 → 기관명 첫 글자(사진 기능 제거 결정), 예시 수치 → DB 집계
  - 편집 중인 본문은 입력하는 즉시 미리보기에 반영(`LiveEditor`), 저장은 입력칸을 벗어날 때
- AI 초안: 인사말·기관소개만, 섹션당 3회 (placeholder, 모델 미정)
- 기관 가입 = 관리자 기관 등록·키 발급 → 직원이 키로 가입 (위 "기관 코드 키"). 기관 소개는 첫 직원이 가입할 때 입력, 이후 기관 마이페이지(또는 관리자 기관 수정)에서 수정

## 확정된 UI 결정

- **포털 분리**: 유틸바 왼쪽에 1365자원봉사포털/기부포털 같은 탭 `Green청년` / `Green기관` (+ 관리자 로그인 중이거나 `/admin/*`일 때 `관리자`). 포털은 경로로 판정(`lib/menu.ts` `portalOfPath`), 공통 화면은 기관 세션일 때만 직전 포털 유지(sessionStorage `greenstep-portal`), 아니면 Green청년
  - Green청년 메뉴: 서비스 소개 · 봉사활동 찾기 · 봉사 이력서 · 고객지원
  - **서비스 소개** `/about` (README·노션 기획서 기준, 옛 명칭·채용 연계 제외): 서비스 개요 · 사회적 가치 산정(`?tab=sroi`) · 이용 가이드(`?tab=guide`). 고객지원의 이용 가이드는 여기로 옮김(옛 `/support?tab=guide` → 리다이렉트). 푸터 「서비스 소개」·홈 「이용 방법 보기」도 여기로. `/about`은 공통 화면(포털 판정 null), 메뉴는 Green청년에만
  - Green기관 메뉴: 기관 대시보드 · 활동 관리 · ESG 경영 보고서 · 고객지원
  - Green기관 탭: 로그인 안 했으면 `/org/login`, 기관 로그인 상태면 `/org`
  - **기관 포털 완전 분리**: Green기관 상단 메뉴는 **기관 회원 로그인 후에만** 보인다 (`Layout` `bare = portal==='ORG' && !기관세션`). 로그인 전 `/org/*` 기관 전용 화면은 `/org/login?next=`로 리다이렉트(`RequireRole`). 공통 화면(고객지원·확인번호 조회)은 기관 세션이 없으면 항상 Green청년으로 표시
- **로그인 페이지 분리**: 청년 `/login`, 기관 `/org/login` (전환 탭·서로 가는 링크 없음). 옛 주소 `/login?type=org`는 `/org/login`으로 리다이렉트
- **회원가입 페이지 분리**: 청년 `/signup`, 기관 `/org/signup` (전환 탭 없음). 옛 주소 `/signup?type=org`는 `/org/signup`으로 리다이렉트
- `/org/login`·`/org/signup`에서는 상단 메뉴·메가메뉴를 숨김 (`Layout` `bare`)
- **로고**: `public/brand/greenstep-mark.png` + "GreenStep", 클릭 시 홈(홈이면 맨 위로). 파비콘도 같은 라벨 이미지
  - 로고 아래 문구: 청년 포털 "청년의 실천을, 사회적 가치로", 기관 포털 **"기관의 실천을 ESG경영으로"**
- **유틸바 오른쪽**: 다크모드 스위치 · 로그인 · 회원가입. **고객지원은 다시 상단 메뉴(봉사 이력서 오른쪽, 기관은 ESG 경영 보고서 오른쪽)** — 2026-12-01 사용자 지시로 유틸바에서 되돌림.
- 홈(/)에서는 상단 메뉴 아무것도 선택하지 않음 (예전 "홈 = 봉사활동 찾기 선택" 규칙 폐기, 사용자 지시)
- 봉사활동 찾기 하위 메뉴: 전체 활동 · 마감 임박 · 관심 활동 (「마감된 활동」은 2026-12-02 삭제) (인기 활동·분야 4개 메뉴 삭제, 사용자 지시. 필터·URL 은 그대로 동작). 목록 화면의 「가산 조건 활동만」·「7일 안에 마감」 체크박스, 전체/모집 중/마감/관심 활동 버튼, 아래 「예상 가치는 활동 1회 기준…」 안내 문구 제거(2026-12-01, `?bonus`·`?closing` URL 은 동작)
- 고객지원 공지·FAQ = 서버 DB(`GET /notices` 고정 먼저·게시일순, `GET /faqs` sort_order 순). 관리자 「고객지원 관리」(`/admin/support`, `?tab=faq`)에서 추가·수정(새 창)·삭제
- 봉사 이력서 마지막 면의 "※ 승인 대기 n건과 반려 n건은 이력서에 반영하지 않았습니다" 문구 삭제(홈 목업 resume.html 도)
- 유틸바 로그인 후: `김지원님 · 마이페이지`(청년 → `/me`), `담당자명님 · 마이페이지`(기관 → **`/org/me`**, 대시보드와 분리), `관리자 · 관리자 홈`(관리자 → `/admin`)
- 마이페이지는 봉사 이력서 메뉴에서 제거, 유틸바에서만 진입. **청년 마이페이지는 별도 섹션 `youthMy`(portals [])** — 상단 「봉사 이력서」가 선택되지 않음(`sectionOf('resume')` = `/me/` 하위만). 청년 마이페이지: 회원정보 수정(새 창)·관심 활동·비밀번호 변경·탈퇴. 기관 마이페이지(`/org/me`, MENU `orgMy` portals []): 기관명 표시, 내 정보(이름·연락처·부서·직책)·기관 정보(주소·공식 이메일·소개) 수정, 비밀번호 변경, 탈퇴(기관명·유형·사업자번호는 관리자만)
- **관리자 회원 개인정보** (2026-12-02): 청년 회원 목록·「기관 직원 목록」(`/admin/members`, 메뉴 기관 관리 하위, `GET /admin/members`)·기관 상세 직원 표에서 **보기(새 창 `/popup/admin/person/youth/:id` · `/popup/admin/person/member/:orgId/:memberId`, `pages/popup/PersonWindow.tsx`, 보기 전용) · 수정(기존 수정 창) · 삭제(익명화)**. 관리자 홈의 바로가기 버튼 3개와 기관 목록의 「+ 기관 등록 · 코드 키 발급」 버튼 삭제 → 기관 등록은 메뉴 「기관 관리 > 기관 등록 · 코드 키 발급」으로만
- **관리자 포털**: 유틸바 **「Green관리자」 탭을 Green기관 오른쪽에 항상 표시**(2026-12-01 사용자 지시, 비로그인 → `/admin/login`, 관리자 로그인 → `/admin`). 푸터 「관리자」 링크 제거. 상단 메뉴 관리자 홈 · 청년 회원 · 기관 관리 · 심사(공고 승인 / 1365 확인서 검증) · 고객지원 관리(공지 / FAQ), 로고 아래 "GreenStep 관리자". 로그인 전 `/admin/*` → `/admin/login`(메뉴 없음). 관리자는 봉사 신청·이력서 발급 같은 개인 행동은 하지 않음(사용자 선택: 관리자 화면에서 조회·처리)
- **푸터 약관**: `lib/info.ts` 이용약관(11조: 가격·무료 수정 3회·환불·탈퇴 포함) · 개인정보처리방침(수집 항목·목적·보유 기간·제3자 제공·안전성·권리·책임자) — 새 창 760×760
- 메가메뉴: hover 시 하위 메뉴 열이 각 메뉴 바로 아래 정렬. 메가메뉴 안의 "청년/기관 회원 전용" 라벨 제거
- 메인 배너: **화면 너비 가득(와이드)**, 높이 480px, 글·버튼은 1200px 컨테이너 안. 3장 자동 전환, 검색 영역과 겹치지 않음 (2026-11-29 1200px 박스 → 와이드로 되돌림)
- **새 창 = 진짜 브라우저 창** (`lib/popup.ts openPopup`, `/popup/*` 경로는 Layout 없이 `PopupShell`): 홈 문서 목업, 푸터 이용약관·개인정보 안내, 기관 대시보드 기록 반려 사유, 결제 창(`fallback:false`), 관리자 공고 검토·1365 검증·이력서/보고서 보기·신청자 확인(`/popup/admin/applicant/:orgId/:id`). 처리 결과는 `postMessage`(`greenstep:paid`/`greenstep:reviewed` 등). 반려 창은 반려 후 `postMessage`로 대시보드에 알려 새로고침하고 닫힘. **2026-12-01 사용자 지시: 화면 위 모달(Dialog)은 모두 새 창으로** — `pages/popup/FormWindows.tsx`: 청년 회원정보 수정 `/popup/me/profile`, 회원 탈퇴 `/popup/me/withdraw`(청년·기관, 끝나면 `greenstep:withdrawn` → 연 창 로그아웃), 관리자 청년 수정 `/popup/admin/youth/:id/edit`, 직원 수정 `/popup/admin/member/:orgId/:memberId`, 공지 `/popup/admin/notice/:id|new`, FAQ `/popup/admin/faq/:id|new`. 저장하면 `greenstep:saved {target, message}` → 연 창이 목록/세션(`useAuth().refresh`) 새로고침. `Dialog` 컴포넌트 삭제. 브라우저 기본 `confirm()` 확인창은 그대로.
  - **봉사 기록 보기 창** (`pages/popup/RecordWindow.tsx`, 2026-12-01): 청년 「나의 활동 기록」·마이페이지 최근 기록·관리자 청년 상세에서 활동명 클릭 → `/popup/me/record/:id`(관리자 `/popup/admin/youth/:userId/record/:id`) = 기록 정보 + GreenStep 공고 상세(`api.activities.get`, 1365 기록은 제출 정보만). 상태 「반려 · 사유 보기」 버튼 → `?reason=1`로 열어 반려 사유(맨 위 빨간 안내)부터 표시. 목록의 인라인 반려 사유 문구는 뺌. mock DB는 다른 창 저장 시 `storage` 이벤트로 캐시 무효화
- 활동 상세: 「사회적 가치 산정 기준」 표 제거, 「1회 참여 시 예상 사회적 가치」 패널은 스크롤 따라오지 않음(sticky 제거). 「기관 가중치」 행(확정 항목). 오른쪽 「사회적 가치 계산기」(`Calculator fixed`)는 **활동 시간·활동 분야·가중치 모두 공고 값으로 고정, 변경 불가**(2026-12-15 사용자 지시, 라벨 「공고 기준」 — 입력칸·select 대신 읽기 전용 텍스트칸이라 숫자 스핀·드롭다운 화살표 없음): GreenStep 공고 = 기관이 정한 회당 시간·분야·확정 가중치, **1365 공고 = 원문 시간(없으면 수집 기본 2시간)·원문 분야 매핑(`category`) + 가중치 기본 1.0**(위 「1회 참여 시 예상 사회적 가치」 패널도 1.0). 홈 계산기는 가중치 1.0~1.5(0.1 단위) 선택, 값은 `toFixed(1)` 문자열(소수 오차로 선택 안 되던 버그 수정). 참여 날짜 버튼 「전체 선택」·**「선택 초기화」**(확인된 날짜만 남김)
- 서비스 소개 사회적 가치 산정: 모집 부족 +0.2 · 취약 지역 +0.1 표시 ("기준 확정 전" 문구 삭제, 사용자 지시)
- 푸터의 "시연용 웹입니다…" 문구 제거
- **사진 기능 전체 제거**: 공고 목록·상세·등록 폼에 사진 없음 (배너 사진만 유지)
- **채용정보 메뉴·기능 제거**, 채용 공고 ↔ 이력서 연동 없음 (채용 API 계획 폐기)
- 기관 공고 등록 폼 필드는 `activities` / `activity_details` 컬럼과 1:1
- 활동 목록에 `GreenStep 공고` / `1365 공고` 탭, 1365 상세는 출처 표기 + 원문 신청 링크
- 다크모드 `<html data-theme>`, localStorage `greenstep-theme`. 문서(이력서·보고서)는 항상 라이트
- 글자·화면 설정 기능 제거. 컨테이너 폭 1200px, 카드 제목 2줄

## 작업 이력 (커밋 단위 요약)

1. `bdf773c` 최초 구현 — 청년/기관 포털, 공고 목록·상세, 활동 기록, 봉사 이력서, ESG 경영 보고서(mock), FastAPI·DB·1365 워커
2. `ebbd0f7` CLAUDE.md 추가
3. 기관 가입·포털 분리·문서 목업 (2026-11-26)
   - 로그인 페이지 하단의 "기관/청년 담당자인 경우 로그인" 링크 제거
   - 회원가입 `/signup`(청년) · `/org/signup`(기관) 분리, 기관 가입에서 기관 소개 제거, `/org/signup` 상단 메뉴 숨김
   - 기관 코드 키: Alembic 0004 `organization_keys` + `organizations.business_api_key`, 가입 시 키 검증(`FOR UPDATE`, 대문자 정규화), mock도 동일 규칙
   - 기관 포털 완전 분리: 기관 메뉴는 기관 로그인 후에만, 비로그인 `/org/*` → `/org/login` 리다이렉트
   - 홈 문서 목업 보기 창(이력서 + 보고서 A·B·C안), 데이터는 `public/mockups/greenstep-data.js`
     - 이력서(김지원): 115시간 · 1,383,552원 · 3개 기관 · 승인률 97.8% · `GSR-2026-0001-K8TZ`
     - 보고서(성남 이웃돌봄복지관 2026.01~11): 청년 48명 · 1,617시간 · 19,587,888원 · 승인률 97.5% · `GS-2026-0001-7Q4M`
     - 원본 대비 변경: 생년월일·연락처·담당자명 제외(DB에 없음), "ESG 평가 A+" → 기관 승인률, QR → 확인번호 + `/verify`
     - 목업 글꼴은 CDN(Pretendard·Google Fonts) — 오프라인이면 기본 글꼴. B안 제목체는 Black Han Sans로 대체

4. 봉사 이력서 실제 발급 (2026-11-27)
   - Alembic 0005 `resume_documents`, 모델(participations·verification_logs·record_attributions·valuation_rules·social_value_calculations·resume_documents)
   - `routers/youth.py`: 내 신청·기록 조회, 이력서 발급(확인번호)·최근 발급본, `/verify/{no}`
   - 김지원 지난 봉사 기록 시드, 이력서 화면을 원본 디자인으로 교체, `ResumeDoc` 타입 확장(공고별 `activities` 등). mock 예전 형식 발급본은 미발급으로 취급

5. 신청 → 기록 제출 → 기관 승인/반려 서버 구현 (2026-11-27)
   - Alembic 0006 `participation_details`, `app/records.py`(공통 계산), youth: 신청·취소·기록 제출, org: 기록 목록·승인·반려
   - 테스트 계정으로 전체 흐름(신청 → 제출 → 승인/반려 → 이력서 발급) 검증 후 테스트 데이터 삭제

6. ESG 경영 보고서 서버 구현 + 원본 디자인 A·B·C (2026-11-27)
   - Alembic 0007 `esg_reports`, `routers/reports.py`, `PATCH /org/me`, `/verify` 보고서 조회
   - 보고서 화면을 원본 PDF 3종 디자인으로 교체, 편집기에 디자인 선택·인사말 제목·기관장 서명·기관 기본 소개 저장 추가
   - API 전체 흐름 검증 + 헤드리스 Edge로 A/B/C 화면 캡처 확인 후 테스트 데이터 삭제
   - 봉사 이력서 활동 요약·03 수행 업무 문구 자동 작성(템플릿) 개선은 **대기** (사용자 지시)

7. 활동 기록 제출 = 1365 활동확인서만 (2026-11-27)
   - 화면: GreenStep 기록 탭·메모 제거, 첨부 버튼 「활동확인서 첨부」. 서버: 0008, `POST /me/participations/external`, 볼륨 `uploads`, `python-multipart`
   - 정상·중복·형식 오류·위장 파일·5MB 초과·미래 날짜·파일 없음·비로그인 검증 후 테스트 기록·파일 삭제
8. 문서 최신화 + 커밋 (2026-11-29) — 위 4~7을 한 커밋으로 반영 (마이그레이션 0005~0008)
   - 공고 목록 기준: **인기** = 조회수(`activity_details.view_count`, 상세 열 때마다 +1), 모집 중 우선 / **마감 임박** 카드 배지 = 모집 마감일 3일 이내, 메뉴·홈 탭·체크박스 = 7일 이내(기준이 둘로 갈려 있음 — 통일 여부 미결정)
   - 테스트로 올라온 공고 "김미점 밥먹이기"는 사용자 요청으로 삭제

9. 웹 개선 요청 반영 (2026-11-29) — 서비스 소개 메뉴, 이력서 대표 업무 선택·문구 정리, 와이드 배너, 진짜 새 창, 활동 상세 산정 기준 제거
10. 기관 직접 봉사 확인 (2026-11-29) — 9·10을 한 커밋으로 반영 (마이그레이션 없음, 이력서 대표 활동은 snapshot JSONB `featured`)
   - 신청자 봉사 활동 확인 → 승인 시 바로 이력서 반영, 안내 문구(홈 STEP·배너·서비스 소개·공고 상세) "기록 제출" → "봉사 참여 · 기관 승인"

11. 관리자·결제·마이페이지 (2026-12-01) — 마이그레이션 0009·0010
   - admin 계정·관리자 페이지(회원·기관·ESG 데이터·보고서·이력서 조회, 기관 등록·코드 키 발급, 공고 승인, 1365 확인서 검증, 기관 대신 신청자 승인), 기관 직원 가입(키 + 개인정보), 공고 가산 항목 신청·관리자 확정, 가격·목업 결제 창, 보고서 무료 수정 3회, 기관 마이페이지 분리, 비밀번호 변경·회원 탈퇴, 관심 활동 DB, 마감 공고 보기, 약관·개인정보처리방침 본문
   - 검증: API 스모크(관리자 로그인·기관 등록·직원 2명 가입·공고 반려→재요청→승인 1.5·관리자 대리 승인·1365 확인서 파일 열람·승인·이력서 결제 발급·보고서 결제·무료 수정 3회 후 재결제·탈퇴 익명화), 헤드리스 Edge 실제 화면(http·mock 모두) 후 테스트 데이터·업로드 파일 삭제
   - mock DB 키 `greenstep-demo-v5`로 올림(이전 저장분은 새로 생성). mock 에 승인 대기 공고 `a12` 시드
12. 후속 수정 (2026-12-01) — 11·12를 한 커밋으로 반영 — 마이그레이션 0011. 홈 메뉴 선택 해제 · 고객지원 상단 메뉴 복귀 · 공지/FAQ DB+관리자 관리 · 청년 마이페이지 분리 · 1365 사진만+관리자 확인 정보 · 봉사활동 찾기 메뉴 정리 · 이력서 대기/반려 문구 삭제 · 관리자 회원 수정/삭제. mock DB 키 `greenstep-demo-v6`. 헤드리스 Edge 로 검증 후 테스트 계정·기록·파일 삭제
13. 추가 요청 (2026-12-01) — 마이그레이션 0012 (한 커밋으로 반영). Green관리자 탭 · 모달 → 새 창 전부 · 기관 가입 「확인」 버튼(`POST /auth/org/key-check {orgKey}` → `{orgName}` / 404 「코드가 잘못되었거나 없는 코드입니다.」 / 403 이용 중지, 초록·빨강 문구) · 데모 기관 3곳 직원 1명씩(`seed.py DEMO_MEMBERS _seed_demo_members`, 활성 직원 없는 데모 기관만 — org@demo.kr 한지민(성남) · mapo@demo.kr 이수빈(마포) · eco@demo.kr 정다은(환경모임), 비밀번호 demo1234, mock m1~m3) · 봉사 기록 보기 창 · 1365 확인서 여러 장 + 활동 장소. mock DB 키 `greenstep-demo-v7`. API 스모크 + 헤드리스 Edge(CDP) 화면 확인 후 테스트 기록·파일 삭제
14. 추가 요청 2 (2026-12-01) — 마이그레이션 0013(문구만). 봉사활동 찾기 체크박스·모집 상태 버튼·안내 문구 제거 · 청년 희망 분야 「ESG·CSR 기업」 → 「환경 정화」·「기타」 추가(`TARGET_FIELDS`) · 이력서 결제 1번 = 발급 + 재발급 3번 무료 · 공고 1:1 개별 지원 체크박스·표시 제거(직무 난이도 자동 분류 = 대상 + 직접 지원 업무만, `judge_difficulty(target, tasks)` ↔ `judgeDifficulty`. DB 컬럼 `activity_details.individual_support` 는 남김, API 에서 뺌) · 기관 소개 = 첫 직원 가입 때 입력 · 가입은 키 「확인」 후에만 · 푸터 「팀 아이스볼 · …」 줄 제거. mock DB 키 `greenstep-demo-v8`. API 스모크(기관 등록→소개 없이 가입 400→소개 넣어 가입→2번째 직원 needsIntro false·덮어쓰기 안 됨, 이력서 결제 없이 402→결제→무료 3번→402) + 헤드리스 Edge 화면 확인 후 테스트 기관·직원·발급본·결제 삭제

15. 추가 요청 3 (2026-12-02) — 14·15를 한 커밋으로 반영 — 마이그레이션 0014. 홈 「승인(APPROVED)」 → 「승인」 · 서비스 소개 「왜 GreenStep인가요?」 다시 작성(통계 수치 표 제거 → 「가치는 늘고 있지만 … GreenStep의 출발점입니다」 문구) · 사회적 가치 산정에 「1365 외부 봉사는 가중치를 더하지 않습니다.」 · 희망 분야 제거 → 현재 거주 지역 · 「가까운 순」 정렬 · 마감 공고 목록·메뉴 삭제 · 기관 대시보드 승인 대기 표·신청 인원 문구 제거 + 신청자 공고별 묶음 · 관리자 홈 버튼·기관 목록 등록 버튼 삭제 · 관리자 회원 개인정보 보기/수정/삭제(기관 직원 목록 신설). 사용자에게 질문 없이 권장안으로 결정(기관 등록 = 메뉴로만, 거주 지역 = 시·도 + 시·군·구, 마감 공고 = 목록에서만 숨김). mock DB 키 `greenstep-demo-v9`. API 스모크(가까운 순 순서·마감 제외·거주 지역 필수 400·잘못된 시·도 422·관리자 직원 목록/청년 수정/삭제) + 헤드리스 Edge 확인 후 테스트 계정 삭제

16. 복수 날짜 신청 · 날짜별 확인 · 보고서 내역 (2026-12-03) — 마이그레이션 0015 (한 커밋으로 반영). 공고 하루 활동 시간 · 기간 안 날짜 여러 개 신청(시간 겹침 409) · 신청자 확인 창 날짜별 승인/반려 + 요약 + 임의 승인/반려 · 모집 중 공고 가중치 수정(관리자 재확인) · 보고서 활동·날짜별 내역(화면·CSV·4면) + 자동 갱신 · 1365 반려 기록 고쳐서 재제출. 「전체 시나리오 구성」은 사용자가 패스. mock DB 키 `greenstep-demo-v10`. API 스모크 + 헤드리스 Edge(http·mock) 확인 후 테스트 신청·기록·파일 삭제

## 앞으로의 방향 (다음 단계 후보)

- 봉사 이력서 문구 템플릿 개선 (대기 중 — 활동 요약·03 수행 업무를 DB 값으로 자동 작성하는 문장 틀. AI 모델 없이 구현 가능)
- 실제 결제(PG) 연동, 결제 취소·환불 처리, 관리자 결제 내역 화면
- 관리자 비밀번호 변경 화면(현재 API `POST /me/password`만 — 관리자 마이페이지 없음), 관리자 계정 추가
- 「마감 임박」 기준 통일(3일/7일), 인기 산정에 신청자 수 반영 여부
- 1365 분야 분류 키워드 개선 (현재 대부분 "생활·환경"으로 쏠림)
- compose 워커 `env_file`을 `required: false`로 (`.env` 없어도 웹·DB 기동)
- 미사용 배너 사진 정리, 다크모드용 로고 변형

## 보류 항목 (결정 필요 시 사용자에게 확인)

- AI 초안 모델
- (확정됨 2026-12-01: 가중치 = 기관 신청 + 관리자 확정, 가격 이력서 3,000원·보고서 10,000원, 1365 확인서 검증 = 관리자)
