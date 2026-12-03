<div align="center">

<img src="web/public/brand/greenstep-mark.png" alt="GreenStep" width="96" />

# GreenStep

**함께하는 시간, 남겨지는 가치.**

청년의 봉사활동을 **사회적 가치(원)** 로 환산해 **봉사 이력서**를 발급하고,<br />
기관에는 그 성과를 정리한 **ESG 경영 보고서**를 제공하는 사회적 가치 전환 플랫폼

![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-19-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?logo=docker&logoColor=white)

<sub>팀 아이스볼 · ESG 소프트웨어 창업 수업 프로젝트</sub>

</div>

---

## 목차

1. [서비스 소개](#-서비스-소개)
2. [주요 기능](#-주요-기능)
3. [사회적 가치(SROI) 산정](#-사회적-가치sroi-산정)
4. [기술 아키텍처](#-기술-아키텍처)
5. [데이터베이스](#-데이터베이스)
6. [API](#-api)
7. [1365 봉사 공고 수집 워커](#-1365-봉사-공고-수집-워커)
8. [폴더 구조](#-폴더-구조)
9. [실행 방법](#-실행-방법)
10. [구현 현황](#-구현-현황)

---

## 🌱 서비스 소개

> 청년이 쌓은 봉사 시간은 "몇 시간 했다"로만 남고, 기관이 만든 사회공헌 성과는 숫자로 보여 주기 어렵습니다.
> **GreenStep**은 같은 활동 기록을 양쪽 모두에게 쓸모 있는 증빙으로 바꿉니다.

| 사용자 | 겪는 문제 | GreenStep이 주는 것 |
| --- | --- | --- |
| 🧑‍🎓 **청년** | 봉사 경험을 이력서에 설득력 있게 담기 어려움 | 기관이 승인한 기록만 모은 **봉사 이력서** (A4, 확인번호로 진위 조회) |
| 🏢 **기관** | 봉사 프로그램 성과를 ESG 보고에 쓸 근거가 부족함 | 활동 등록·기록 승인·집계와 **ESG 경영 보고서** 발행 |

사이트는 1365 자원봉사포털처럼 맨 위 탭으로 두 포털을 나눕니다.

| 포털 | 대상 | 메뉴 |
| --- | --- | --- |
| **Green청년** | 개인(청년) 회원 | 서비스 소개 · 봉사활동 찾기 · 봉사 이력서 · 고객지원 |
| **Green기관** | 기관 담당자 | 기관 대시보드 · 활동 관리 · ESG 경영 보고서 · 고객지원 (기관 로그인 후에만 메뉴 표시) |

> [!NOTE]
> 수업 시연용 프로젝트입니다. 화면 속 기관과 공고(1365 수집분 제외)는 예시이며, 실제 모집·인증 서비스는 제공하지 않습니다.

---

## ✨ 주요 기능

### Green청년

- **서비스 소개** (`/about`) — 서비스 개요 · 사회적 가치 산정 · 이용 가이드 (기획서 기준. 푸터 「서비스 소개」도 이곳으로)
- **봉사활동 찾기** — 키워드·분야·지역·정렬(추천·인기·마감 임박·예상 가치·최신·**가까운 순**)·마감 임박 필터, `GreenStep 공고` / `1365 공고` 탭. **목록은 모집 중 공고만**(마감 공고는 목록·메뉴에서 뺌, 기록 창에서 상세는 열림). 가까운 순 = 청년 회원의 현재 거주 지역 기준(같은 시·군·구 → 같은 시·도 → 시·도 중심 거리)
- **관심 활동** — 카드·상세의 책갈피로 저장(청년 계정별 DB), 「봉사활동 찾기 → 관심 활동」(`/activities?saved=1`)·마이페이지에서 모아 보기
- **활동 상세** — 1회 참여 시 예상 사회적 가치와 계산기. 1365 공고는 출처를 표기하고 1365 원문 신청 링크로 안내
- **봉사 신청 · 참여 확인** — 우리 사이트 공고는 **활동 기간 안에서 참여할 날짜를 여러 개 골라 신청**(날짜마다 공고의 하루 활동 시간, 같은 날 시간이 겹치는 다른 신청은 불가 · 모집 중에는 날짜 변경 가능) → 기관이 날짜별로 실제 시간을 확인해 승인 → 바로 봉사 이력서에 반영. 1365 공고 활동은 「활동 기록 제출」에 활동 장소를 적고 확인서 **사진(JPG·PNG, 한 장 5MB 이하, 최대 5장)** 을 올리면 `검증 대기` → (반려되면 「고쳐서 다시 제출」 — 입력했던 내용·확인서를 그대로 불러와 고친 뒤 재제출) → 관리자가 확인서를 보고 제출 정보(봉사 제목·활동 분야·수요처·활동일·시간)를 고치고 활동 장소·확인 기관을 적어 승인하면 이력서에 「GreenStep 확인 · 승인」으로 표시
- **봉사 이력서** — 승인 기록만으로 A4 이력서 발급, 「03. 수행 업무」 대표 활동 3개는 발급할 때 청년이 선택. **3,000원 한 번 결제 = 발급 + 재발급 3번 무료**(그 뒤는 다시 결제) — 결제 창(목업, 새 창) → 확인번호 부여, `/verify`에서 진위 조회
- **마이페이지** — 오른쪽 위 `홍길동님 · 마이페이지`에서 신청 내역·누적 가치·관심 활동, 회원정보 수정·**비밀번호 변경·회원 탈퇴**
- **고객지원** — 상단 메뉴 봉사 이력서 오른쪽. 공지사항·자주 묻는 질문은 DB에 저장되고 관리자가 추가·수정·삭제

### 홈 문서 목업

- 「함께한 시간은 얼마의 가치가 될까요?」의 **봉사 이력서 / ESG 경영 보고서** 버튼 → **새 브라우저 창**(`/popup/mockup`)에서 디자인 목업 표시 (보고서는 A·B·C안 탭). 보기 전용(인쇄·다운로드 없음)
- 파일: `web/public/mockups/` — `resume.html`, `report-a.html`(Ocean Corporate), `report-b.html`(Editorial Mono), `report-c.html`(Swiss Grid)
- 수치: `greenstep-data.js` 가 DB 테이블과 같은 이름·컬럼의 예시 행(organizations, activities, activity_details, participations, social_value_calculations …)을 갖고, 기관 승인 기록만 집계

### Green기관

- **기관 회원가입** (`/org/signup`) — 기관이 GreenStep에 먼저 연락 → **관리자가 기관 정보를 등록하고 랜덤 기관 코드 키 발급** → 직원이 키를 넣고 「확인」(키를 가진 기관 이름이 초록색으로, 틀린 키는 빨간색 안내 — **확인된 키로만 가입 버튼이 열림**) → 기관 소개(**첫 직원만, 필수** — 관리자는 등록 때 입력하지 않음) · 본인 정보(이름·이메일·비밀번호·연락처·부서·직책)로 가입. 키 1개 = 기관 1곳, 같은 기관 직원 여러 명(첫 가입자 OWNER). 청년 회원가입(`/signup`)과 분리된 페이지, 상단 메뉴 없음
- **기관 전용 로그인** (`/org/login`) — 청년 로그인과 분리된 페이지, 상단 메뉴 없이 로그인만
- **청년 포털과 분리** — Green기관 상단 메뉴는 기관 로그인 후에만 보이고, 로그인 전 기관 화면(`/org/*`)은 기관 로그인 페이지로 이동
- **활동 관리** — DB 컬럼과 1:1로 맞춘 공고 작성 폼. **활동 기간 + 하루 활동 시간**(회당 시간 자동 계산), **가산 항목(직무 난이도 +0.2 · 모집 부족 +0.2 · 취약 지역 +0.1) 신청 + 사유** → 「승인 요청」 → 관리자 승인 후 게시(반려 시 사유 표시·재요청). 모집 중 공고도 가산 항목을 바꿀 수 있고, 바꾸면 관리자 「가중치 재확인」 전까지 1.0
- **기관 대시보드** — 「신청자 봉사 활동 확인」: **공고(활동)별로 묶어** 그 활동에 신청한 청년을 표시(활동 선택 · 청년 이름 검색), 청년이 신청한 **날짜별로** 실제 시간을 적고 승인/반려(사유) — 새 창. 위쪽에 신청 날짜·승인 횟수·시간·활동한 날 요약. 아직 오지 않은 날짜는 창 왼쪽 아래 **「임의 승인 · 임의 반려」**로 처리. 승인 대기 기록 표는 제거. 승인하면 바로 청년 봉사 이력서·기관 집계에 반영. KPI
- **ESG 경영 보고서** — 월별·활동별 집계 + **청년 봉사 활동 내역**(활동·날짜별 인원·시간·가치, 이름 없이 — 화면 표 · CSV · 문서 4면). 기관이 승인하면 바로 반영(다른 창에서 돌아오면 자동 갱신, 발행본은 새 버전에서 반영), 워터마크 미리보기 → **결제 10,000원**(목업 결제 창) → 발행(확인번호 `GS-YYYY-xxxx-XXXX`). 발행 후 수정(새 버전)은 **3번까지 무료**, 그 뒤는 다시 결제
- **마이페이지** (`/org/me`, 대시보드와 별개) — 내 정보(이름·연락처·부서·직책)·기관 정보(주소·공식 이메일·소개) 수정, 비밀번호 변경, 회원 탈퇴. 기관명·유형·사업자번호는 관리자만

### 관리자

- **관리자 로그인** (`/admin/login`, 맨 위 「Green관리자」 탭) — 아이디 `admin` / 비밀번호 `admin1!` (관리자가 없을 때 서버가 생성, `ADMIN_LOGIN_ID`·`ADMIN_PASSWORD`로 변경. 공개 서버에서는 반드시 바꾸고 로그인 후 비밀번호 변경)
- **관리자 홈** — 회원·기관 수, 공고 승인 대기, 1365 확인서 검증 대기, 누적 가치, 결제 합계 (바로가기 버튼은 제거 — 상단 메뉴 사용)
- **청년 회원** — 목록(줄마다 **보기(개인정보 새 창)·수정·삭제**)·상세(개인정보, 신청 내역, 봉사 활동 기록, 발급한 봉사 이력서 보기(새 창), 결제 내역), 이용 정지/해제, **정보 수정(비밀번호 포함)·계정 삭제(탈퇴와 같은 익명화)**
- **기관 관리** — 기관 등록(→ 기관 코드 키 발급, 메뉴 「기관 등록 · 코드 키 발급」)·수정·이용 중지, **기관 직원 목록(`/admin/members`, 전체 직원 보기·수정·삭제)**, 키 재발급, 직원 개인정보·정지·해제, 공고, **ESG 데이터**(연도별 집계), ESG 경영 보고서 보기(새 창), 신청자 봉사 활동 확인(기관 대신 승인/반려)
- **심사** — 공고 승인(가산 항목 확인 → 가중치 확정, 반려 사유) · 모집 중 공고의 **가중치 재확인** · **1365 활동확인서 검증**(첨부 사진 보기 → 봉사 제목·활동 분야 등 청년 제출 정보 수정 + 활동 장소·확인 기관 입력 후 승인 → 봉사 이력서 반영 / 반려)
- **고객지원 관리** (`/admin/support`) — 공지사항(상단 고정·게시일)·자주 묻는 질문(분류·순서) 추가·수정·삭제. 기관 직원도 정보 수정·계정 삭제 가능

> [!IMPORTANT]
> 집계·이력서·보고서에는 **승인(APPROVED)된 기록만** 반영합니다 (GreenStep 공고 = 기관 승인, 1365 확인서 = 관리자 검증. 1365 기록은 기관 집계에는 없음). 기관의 ESG 등급은 매기지 않습니다.

---

## 💰 사회적 가치(SROI) 산정

```text
사회적 가치(원) = 활동 시간 × 표준 단가 × 기관 가중치
```

| 항목 | 기준 |
| --- | --- |
| 표준 단가 | 2026년 최저임금 **10,320원** / 돌봄·보육 분야 **11,120원** |
| 기관 가중치 | 1.0 ~ 1.5. 기관이 공고 등록 때 가산 항목(직무 난이도 +0.2 · 모집 부족 +0.2 · 취약 지역 +0.1)을 신청 → **관리자가 공고 승인 때 확정**, 그 전에는 **1.0** |
| 스냅샷 | 단가·가중치는 기록 제출 시점 값으로 고정 (나중에 기준이 바뀌어도 과거 기록은 그대로) |

> 예) 돌봄 활동 4시간, 가중치 1.0 → `4 × 11,120 × 1.0 =` **44,480원**

---

## 🏗 기술 아키텍처

```mermaid
flowchart LR
    U["🌐 브라우저<br/>React SPA"] -->|":8080"| N["nginx<br/>정적 파일 + /api 프록시"]
    N -->|"/api/v1"| B["FastAPI<br/>backend :8000"]
    B --> D[("PostgreSQL 19<br/>db")]
    W["수집 워커<br/>worker (2시간 주기)"] --> D
    W -->|"서비스키는 워커에만"| P["공공데이터포털<br/>1365 봉사참여정보 API"]
```

> [!TIP]
> 외부 API 서비스키는 **서버(워커)에만** 둡니다. 브라우저는 우리 API만 호출하므로 키가 노출되지 않습니다.

### 기술 스택

| 영역 | 기술 |
| --- | --- |
| **프론트엔드** | React 18.3 · TypeScript 5.6 · Vite 6 · Tailwind CSS 4.1 · React Router 6 |
| **백엔드** | FastAPI · SQLAlchemy 2 · Alembic · Pydantic 2 · psycopg 3 |
| **인증** | argon2 비밀번호 해시 · JWT (access 토큰은 메모리, refresh 토큰은 httpOnly 쿠키) |
| **DB** | PostgreSQL 19 |
| **수집 워커** | Python 3.13 · requests · psycopg 3 |
| **인프라** | Docker Compose (web · backend · db · worker) · nginx |

### 컨테이너 구성

| 서비스 | 이미지 / 빌드 | 역할 | 포트 |
| --- | --- | --- | --- |
| `web` | `web/Dockerfile` (node 빌드 → nginx) | React 정적 파일 제공, `/api/` 를 backend로 프록시 | `8080` |
| `backend` | `backend/Dockerfile` | 시작 시 `alembic upgrade head` → 데모 시드 → uvicorn | 내부 `8000` |
| `db` | `postgres:19` | 데이터 저장 (볼륨 `pgdata`) | `127.0.0.1:5433` |
| `worker` | `api/Dockerfile` | 1365 봉사 공고를 2시간마다 수집해 DB에 저장 | — |

### 프론트엔드 API 모드

같은 `Api` 인터페이스를 두 가지로 구현해 두었습니다. `VITE_API_MODE` 로 고릅니다.

| 모드 | 동작 | 용도 |
| --- | --- | --- |
| `http` (Docker 기본) | FastAPI `/api/v1` 호출, 실제 DB 사용 | 실제 연동 |
| `mock` | 브라우저 localStorage 안에서 서버를 흉내 냄 (권한 검사 포함) | 백엔드 없이 전체 흐름 시연 |

---

## 🗄 데이터베이스

노션 「GreenStep_기술_아키텍처」의 **1. 회원·기관 DB** 표와 ERD를 기준으로 만들었습니다.
테이블 정의 원본은 [`backend/alembic/versions/0001_initial_schema.sql`](backend/alembic/versions/0001_initial_schema.sql) 입니다.

```mermaid
erDiagram
    users ||--o| user_profiles : "1:1"
    users ||--o{ org_members : ""
    organizations ||--o{ org_members : ""
    organizations ||--o| organization_profiles : "1:1"
    organizations ||--o{ activities : "등록"
    activities ||--o| activity_details : "1:1"
    activities ||--o{ applications : "신청"
    users ||--o{ applications : ""
    activities ||--o{ participations : "참여 기록"
    users ||--o{ participations : ""
    participations ||--o{ evidence_documents : "증빙"
    participations ||--o{ verification_logs : "승인 이력"
    participations ||--o{ record_attributions : "기관 귀속"
    organizations ||--o{ record_attributions : ""
    participations ||--o{ social_value_calculations : "가치 산정"
    valuation_rules ||--o{ social_value_calculations : "단가 기준"
```

| 구분 | 테이블 |
| --- | --- |
| **노션 기준 11개** | `users` · `organizations` · `org_members` · `activities` · `applications` · `participations` · `evidence_documents` · `verification_logs` · `record_attributions` · `valuation_rules` · `social_value_calculations` |
| **확장 3개 (1:1)** | `user_profiles` (학교·현재 거주 지역(0014)·마케팅 동의 — 희망 분야 컬럼은 남아 있으나 미사용) · `organization_profiles` (기관 소개) · `activity_details` (한 줄 소개·회당 시간·하루 활동 시간(0015)·대상·수행 업무·가중치·조회수) |
| **기관 코드 키 1개** | `organization_keys` (발급 키·기관·처음 가입일) — 관리자가 기관 등록 때 발급, 키 1개 = 기관 1곳, 직원 여러 명 |
| **고객지원 (0011)** | `notices` (공지사항) · `faqs` (자주 묻는 질문) — 관리자가 관리 |
| **관리자 · 관심 활동 · 결제 (0009)** | `admin_accounts` (관리자 users) · `saved_activities` (청년 관심 활동) · `payments` (목업 결제: 이력서 3,000원 · 보고서 10,000원) |
| **활동 기록 확장 1개 (1:1)** | `participation_details` (제출 메모·제출/처리 일시·처리 담당자·반려 사유) |
| **ESG 경영 보고서 1개** | `esg_reports` (연도·버전·디자인 A/B/C·상태·본문(인사말 제목·인사말·서명·기관 소개·성과·계획)·AI 사용 횟수·발행 스냅샷 JSONB·확인번호) |
| **이력서 발급본 1개** | `resume_documents` (확인번호·총 시간·총 가치·발급 시점 내용 `snapshot` JSONB) — 발급 후 고정, `/verify` 진위 조회 |
| **수집 워커용 2개** | `sync_runs` (수집 실행 기록) · `external_sync_state` (상세조회 시각) |

### 웹 입력 ↔ 테이블

| 화면 | 저장 위치 |
| --- | --- |
| 청년 회원가입 | `users` (email, password_hash, name) + `user_profiles` |
| 관리자 기관 등록 | `organizations` (APPROVED) + `organization_profiles` + `organization_keys` (임의 키 `GS-XXXX-XXXX`) |
| 기관 직원 가입 | `organization_keys` 로 기관 확인 → 직원 `users` + `org_members` (첫 직원 `OWNER`, 이후 `MANAGER`, phone·department·position) |
| 기관 공고 등록 | `activities` (승인 요청 → status `PENDING`) + `activity_details` (가산 항목 신청·weight_note) → 관리자 승인 `RECRUITING`(weight 확정) / 반려 `REJECTED`(review_reason) |
| 1365 공고 수집 | `activities` (source_type = `1365`) + `activity_details` |
| 활동 신청 · 날짜 변경 · 취소 | `applications` (APPLIED / CANCELLED) + `application_dates` (신청 날짜 + 시간대, 0015) + `activities.applicant_count` |
| 활동 기록 제출 (1365 확인서) | `participations` (activity_id NULL, record_source `1365`, PENDING) + `participation_details` (활동명·수요처·분야·활동 장소·첫 파일명) + `evidence_documents` (`1365_CERT`, 비공개 저장 경로 + 원래 파일명, 확인서 장수만큼) + `social_value_calculations` (분야 단가 × 1.0) |
| 기관 승인 · 반려 | `participations` (APPROVED·approved_minutes / REJECTED) + `participation_details` (처리 담당자·반려 사유) + `verification_logs` + `record_attributions` |
| 1365 확인서 검증 (관리자) | `participations` APPROVED / REJECTED + `participation_details` (처리자·사유) + `verification_logs` (MANUAL) |
| 봉사 이력서 발급 | `participations`(APPROVED) + `social_value_calculations`(스냅샷) 집계 → `resume_documents` + `payments` (RESUME) |
| 관심 활동 | `saved_activities` |
| 회원 탈퇴 | `users` WITHDRAWN + 이름·이메일·학교·연락처 익명화, 유효 신청 취소, 발급본 스냅샷의 이름·이메일 삭제 |
| ESG 경영 보고서 | 자기 기관 공고의 `participations`(APPROVED) 연간 집계 + 기관이 쓴 본문 → `esg_reports` (발행 시 집계 스냅샷 고정) |
| 기관 기본 소개 | `organization_profiles.intro` (보고서 편집기의 「기관 기본 소개로 저장」) |

<details>
<summary><b>노션 표와 다르게 정한 점 (ERD 기준)</b></summary>

- `business_no` 는 UUID가 아니라 숫자 10자리 `VARCHAR(10)`
- `org_members.password_hash` 는 ERD에 없어 만들지 않음
- `businiess_api_key` 는 0001 에서 뺐다가 `0004` 에서 `organizations.business_api_key VARCHAR(20)` (철자 수정)로 추가 — 기관 코드 키
- `DATETIME` → `TIMESTAMPTZ`
- 상태값은 영문 코드 + `CHECK` 제약 (`DRAFT` / `PENDING` / `REJECTED` / `RECRUITING` / `CLOSED` / `CANCELLED` 등)
- 마이그레이션 `0003` 에서 `activity_details.image_url` 삭제 (공고 사진 기능 제거)
- 마이그레이션 `0004` 에서 `organization_keys` 테이블 + `organizations.business_api_key` 추가
- 마이그레이션 `0005` 에서 `resume_documents` 테이블 추가 (봉사 이력서 발급본)
- 마이그레이션 `0006` 에서 `participation_details` 확장 테이블 추가 (노션 `participations` 표에 없는 메모·반려 사유 등)
- 마이그레이션 `0007` 에서 `esg_reports` 테이블 추가 (ESG 경영 보고서)
- 마이그레이션 `0008` 에서 `participation_details` 에 1365 기록 정보(활동명·수요처·분야·확인서 파일명) 추가. 확인서 파일은 `evidence_documents` + 비공개 볼륨 `uploads`
- 마이그레이션 `0009` 에서 관리자·공고 심사(`activities.status` PENDING·REJECTED, `activity_details` weight_note·review_reason·reviewed_at)·직원 정보(`org_members` phone·department·position)·`saved_activities`·`payments`·`esg_reports.revision`(무료 수정 회차) 추가, `organization_keys_used_ck` 제거
- 마이그레이션 `0010` 에서 게시된 공고의 예전 자동 후보(`CANDIDATE`) 가중치 상태를 `NONE` 으로 정리
- 마이그레이션 `0011` 에서 `notices` · `faqs` 테이블(처음 내용 포함) + `participation_details` 관리자 확인 정보(verified_work · verified_place · verified_org) 추가
- 마이그레이션 `0012` 에서 `participation_details.external_place`(청년이 적은 활동 장소) + `evidence_documents.original_name`(확인서 여러 장의 표시용 파일명) 추가
- 마이그레이션 `0015` 는 `activity_details.daily_start_time · daily_end_time`(하루 활동 시간) + `application_dates`(신청 날짜 여러 개) 추가
- 마이그레이션 `0014` 는 `user_profiles.residence_region`(시·도) · `residence_city`(시·군·구) 추가 (청년 가입 때 필수, 「가까운 순」 정렬 기준)
- 마이그레이션 `0013` 은 스키마 변경 없이 처음 공지·FAQ 의 이력서 요금 문구를 「결제 1번 = 발급 + 재발급 3번 무료」로 바꿈 (관리자가 고친 문구는 그대로)

</details>

---

## 🔌 API

모든 경로는 `/api/v1` 아래에 있습니다. 실행 중이면 **http://localhost:8080/api/v1/docs** 에서 Swagger 문서를 볼 수 있습니다.

| 구분 | 메서드 · 경로 | 설명 |
| --- | --- | --- |
| 인증 | `POST /auth/youth/signup` · `/auth/org/signup` | 청년 회원가입 / 기관 직원 가입 `{orgKey, manager, intro?}` (기관 소개가 없으면 intro 필수) |
| | `POST /auth/org/key-check` | 가입 전 기관 코드 키 확인 `{orgKey}` → `{orgName, needsIntro}` (없는 키 404 · 이용 중지 403). `needsIntro` = 기관 소개가 없어 가입할 때 입력해야 함 |
| | `POST /auth/youth/login` · `/auth/org/login` · `/auth/admin/login` | 청년 / 기관 / 관리자(`{loginId, password}`) 로그인 |
| | `POST /me/password` · `/me/withdraw` | 비밀번호 변경 · 회원 탈퇴 (비밀번호 확인) |
| | `POST /auth/refresh` · `/auth/logout` | 토큰 갱신 (refresh 쿠키) · 로그아웃 |
| | `PATCH /me` | 청년 프로필 수정 |
| 공개 | `GET /activities` | 공고 목록 (q · region · category · source · sort(recommended·popular·deadline·value·latest·nearest) · nearRegion · nearCity · bonus · closing · page) — 모집 중만 |
| | `GET /activities/{id}` | 공고 상세 |
| | `GET /stats` | 플랫폼 KPI |
| | `GET /verify/{확인번호}` | 진위 조회 — 봉사 이력서 `GSR-`(마스킹 이름) · ESG 경영 보고서 `GS-`(기관명·버전) |
| 청년 | `POST` `DELETE /activities/{id}/applications` | 활동 신청·날짜 변경 `{dates}` · 취소 (GreenStep 공고, 모집 중·정원 이내, 활동 기간 안·오늘 이후, 같은 날 시간 겹침 409 / 기관이 확인한 날짜가 없을 때만 취소) |
| | `POST /me/participations/{id}/resubmit` | 반려된 1365 확인서 기록 고쳐서 다시 제출 (multipart, 확인서 비우면 이전 확인서 그대로) |
| | `GET /me/applications` | 내 신청 목록 |
| | `GET` `POST /me/participations` | 내 활동 기록 · GreenStep 기록 제출 (API만 유지 — 웹 화면은 1365 확인서 제출만) |
| | `POST /me/participations/external` | 1365 활동확인서 기록 제출 (multipart, 활동 장소 필수, JPG·PNG 사진 최대 5장·한 장 5MB, 내용 시그니처 확인) → 검증 대기 |
| | `GET` `POST /me/resume` | 최근 발급 이력서 · 새로 발급 (`{featured, paymentMethod?}` — 무료 재발급이 남았으면 결제 없이, 없으면 3,000원 목업 결제 필수(없으면 402) + 확인번호 부여) |
| | `GET /me/resume/quota` | 무료 재발급 남은 횟수 `{freeLeft, price}` (결제한 발급 1번마다 3번) |
| | `GET /me/saved` · `PUT` `DELETE /me/saved/{id}` | 관심 활동 목록 · 저장 · 해제 |
| 기관 | `GET /org/me` · `GET /org/dashboard` | 기관 정보 · 대시보드 |
| | `PATCH /org/me` · `PATCH /org/me/member` | 기관 소개·주소·공식 이메일 수정 · 내 직원 정보 수정 |
| | `GET /org/reports/summary?year=` | 연간 실시간 집계 |
| | `GET` `POST /org/reports` · `PATCH /org/reports/{id}` | 보고서 목록 · 작성 시작 · 디자인/본문 수정 |
| | `POST /org/reports/{id}/pay` · `/publish` · `/versions` · `/ai-draft` | 결제 `{method}` 10,000원(목업) · 발행(스냅샷 고정·확인번호) · 새 버전(무료 3회, 이후 재결제) · AI 초안(문장 틀) |
| | `GET` `POST /org/activities` | 내 공고 목록 · 등록 |
| | `GET` `PUT` `DELETE /org/activities/{id}` | 공고 조회 · 수정 · 삭제 |
| | `PATCH /org/activities/{id}/status` | 승인 요청(RECRUITING → PENDING) · 요청 취소 · 마감 · 취소 |
| | `GET /org/participations?status=` | 내 기관 공고의 활동 기록 (승인 대기 등) |
| | `POST /org/participations/{id}/approve` · `/reject` | 기록 승인 · 반려 (반려 사유 필수) |
| | `GET /org/applicants` | 내 기관 공고에 신청한 청년 + 신청별 승인·반려 현황 |
| | `POST /org/applications/{id}/records` | 신청자 활동 날짜별 확인 `{date, startTime, endTime, approve, reason, force?}` → 기록 생성과 동시에 승인 / 반려 (`force` = 아직 오지 않은 날짜 임의 처리) |
| 관리자 | `GET /admin/overview` | 운영 현황 |
| | `GET /admin/youth` · `/admin/youth/{id}` · `PATCH /admin/users/{id}/status` | 청년 목록 · 상세 · 이용 정지/해제 |
| | `GET` `POST /admin/orgs` · `GET` `PATCH /admin/orgs/{id}` · `POST /admin/orgs/{id}/key` · `DELETE /admin/members/{id}` | 기관 목록 · 등록(키 발급) · 상세 · 수정 · 키 재발급 · 직원 해제 |
| | `GET /admin/orgs/{id}/summary?year=` · `/admin/reports/{id}` · `/admin/resumes/{no}` | ESG 데이터 · 보고서 · 이력서 발급본 |
| | `GET /admin/orgs/{id}/applicants` · `POST /admin/applications/{id}/records` | 신청자 확인 · 기관 대신 승인/반려 |
| | `GET /admin/activities?status=` · `POST /admin/activities/{id}/review` | 공고 심사 `{approve, flags, reason}` |
| | `GET /admin/external-records?status=` · `POST /admin/participations/{id}/review` · `GET …/certificates/{fileId}` | 1365 확인서 목록 · 검증 `{approve, title, category, orgName, date, startTime, endTime, place, org, reason}` · 첨부 사진 한 장 (`…/certificate` = 첫 장) |
| | `GET /admin/members` | 전체 기관 직원 목록 (`[{member, orgName}]`, 탈퇴 계정 제외) |
| | `PATCH /admin/youth/{id}` · `PATCH /admin/members/{id}` · `DELETE /admin/users/{id}` | 청년 · 기관 직원 정보 수정(새 비밀번호 포함) · 계정 삭제(익명화) |
| | `POST /admin/notices` · `PATCH` `DELETE /admin/notices/{id}` · 같은 형식 `/admin/faqs` | 공지사항 · 자주 묻는 질문 관리 |

> [!NOTE]
> **권한 규칙** — 역할(청년/기관/관리자) 확인, 자기 기관 데이터만 접근, 이용 중(`APPROVED`) 기관만 공고 등록, 게시 전(임시저장·승인 대기·반려) 공고는 작성 기관·관리자만, 가중치는 관리자가 확정합니다.

---

## 📡 1365 봉사 공고 수집 워커

> 공공데이터포털 「행정안전부_봉사참여정보서비스_GW」 (`apis.data.go.kr/1741000/volunteerPartcptnService`)

워커([`api/greenstep_collector.py`](api/greenstep_collector.py))가 **2시간마다** 지역별 최신 공고를 받아 `activities` 에 저장하고, 웹은 우리 DB만 읽습니다.

- **수집 범위** — `REGIONS` (현재 안양시·서초구·대구 남구) × 지역별 최신 `REGION_LIMIT`개
- **호출 한도** — 상세조회는 하루 `DETAIL_DAILY_BUDGET`회, 최근 `DETAIL_REFRESH_HOURS`시간 안에 본 공고는 다시 부르지 않음
- **상태 변환** — 모집 상태 1/2/3 → `DRAFT` / `RECRUITING` / `CLOSED`, 마감일이 지나면 자동 `CLOSED`
- **개인정보 보호** — 설명문 속 전화번호·이메일은 가리고, 담당자 이름·연락처는 저장하지 않음
- **대상 필터** — 성인 참여 불가(청소년 전용) 공고 제외 (`ADULT_ONLY=true`)
- **실행 기록** — `sync_runs` 테이블에 성공/실패·건수 기록

> [!WARNING]
> 인증키는 `api/.env` 에만 넣습니다. 이 파일은 `.gitignore` 로 제외되어 GitHub에 올라가지 않습니다.

---

## 📁 폴더 구조

```text
.
├─ docker-compose.yml        # web · backend · db · worker
├─ nginx/nginx.conf          # SPA 라우팅 + /api/ → backend:8000 프록시
├─ api/                      # 1365 봉사 공고 수집 워커
│  ├─ greenstep_collector.py
│  ├─ .env.example           # 설정 견본 (.env 로 복사해서 사용)
│  └─ Dockerfile
├─ backend/                  # FastAPI
│  ├─ alembic/versions/      # 0001 스키마(.sql 원본) · 0002 수집 · 0003 사진 삭제 · 0004 기관 코드 키 · 0005 이력서 · 0006 기록 확장 · 0007 보고서 · 0008 1365 기록 · 0009 관리자·심사·결제 · 0010 가중치 상태 정리 · 0011~0014 · 0015 하루 활동 시간·신청 날짜
│  └─ app/
│     ├─ main.py             # 라우터 등록 (/api/v1)
│     ├─ routers/            # auth · admin(관리자) · org(공고·기록 승인) · reports(ESG 경영 보고서) · youth(신청·기록 제출·이력서·관심 활동·확인번호 조회) · public
│     ├─ records.py          # 활동 기록 공통 계산 (한국 시간 · 0.5시간 단위 · 제출 시점 스냅샷)
│     ├─ models.py           # SQLAlchemy 모델
│     ├─ schemas.py          # Pydantic 스키마 (camelCase 응답)
│     ├─ security.py         # argon2 · JWT
│     ├─ domain.py           # 단가 · 지역 코드 · 난이도 판정
│     └─ seed.py             # 데모 데이터
└─ web/                      # React + TypeScript + Vite
   ├─ public/brand/          # 로고 · 파비콘
   └─ src/
      ├─ api/                # Api 인터페이스 · endpoints · http/ · mock/
      ├─ components/         # Layout(포털 탭·메가메뉴) · Guards · HeroBanner · PopupShell(새 창 틀) · ui
      ├─ lib/                # sroi · difficulty · aggregate · menu · auth · theme
      ├─ pages/              # 공개 화면(About = 서비스 소개) · youth/ · org/ · admin/ · popup/(새 창: 문서 목업 · 약관 · 결제 · 기록 반려 · 신청자 확인 · 관리자 심사·문서 보기 · 봉사 기록·공고 상세·반려 사유 · 회원정보 수정·탈퇴 · 관리자 회원/직원 수정 · 공지/FAQ 입력)
      └─ styles/             # 원본 시안 CSS + Tailwind
```

---

## 🚀 실행 방법

### 준비물

- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- 공공데이터포털 「행정안전부_봉사참여정보서비스_GW」 인증키 (Decoding 키) — 1365 공고 수집에만 필요

### 1. 저장소 받기

```bash
git clone https://github.com/2YoonJae/GreenStep.git
cd GreenStep
```

### 2. 인증키 설정

```powershell
copy api\.env.example api\.env
notepad api\.env      # SERVICE_KEY=YOUR_API_KEY 를 실제 Decoding 키로 바꾸고 저장
```

### 3. 실행

```bash
docker compose up -d --build
```

| 주소 | 내용 |
| --- | --- |
| http://localhost:8080 | 웹사이트 |
| http://localhost:8080/api/v1/docs | API 문서 (Swagger) |
| `localhost:5433` | DB 도구 접속 (사용자·비밀번호·DB 이름 모두 `greenstep`) |

> [!TIP]
> 8080 / 5433 포트를 다른 프로그램이 쓰고 있다면 번호를 바꿔 실행합니다.
> ```powershell
> $env:WEB_PORT=8081; $env:DB_PORT=5434; docker compose up -d --build
> ```

### 자주 쓰는 명령

```bash
docker compose logs -f backend                    # API 로그
docker compose logs -f worker                     # 수집 워커 로그
docker compose run --rm -e RUN_MODE=once worker   # 지금 한 번 수집
docker exec -it greenstep-db psql -U greenstep    # DB 직접 보기
docker compose down                               # 종료 (데이터 유지)
```

> [!CAUTION]
> `docker compose down -v` 는 DB 볼륨까지 지워 **저장된 데이터가 모두 사라집니다.**

### 백엔드 없이 화면만 보기 (mock 모드)

```bash
cd web
npm install
npm run dev     # http://localhost:5173 (VITE_API_MODE 기본값 mock)
```

### 데모 계정

| 구분 | 로그인 페이지 | 이메일 | 비밀번호 |
| --- | --- | --- | --- |
| 청년 | `/login` | `youth@demo.kr` | `demo1234` |
| 기관 | `/org/login` (Green기관 탭) | `org@demo.kr`(성남) · `mapo@demo.kr`(마포) · `eco@demo.kr`(환경모임) | `demo1234` |
| 관리자 | `/admin/login` (맨 위 「Green관리자」 탭) | 아이디 `admin` | `admin1!` |

청년 데모 계정(김지원)에는 지난 봉사 기록이 시드되어 있어 바로 **봉사 이력서**를 발급해 볼 수 있습니다 — 3개 기관 · 승인 44건 · 115시간 · 1,383,552원 (반려 1건·승인 대기 1건은 미반영).

기관 직원 가입용 데모 **기관 코드 키**: `GS-DEMO-0001`(성남 이웃돌봄복지관) · `GS-DEMO-0002`(마포 청년배움센터) · `GS-DEMO-0003`(우리동네 환경모임). 새 기관은 관리자 화면 「기관 등록」에서 키를 발급합니다.

> 데모 계정은 시연용입니다. `DEMO_MODE=true` 일 때만 시드되며(관리자 계정은 항상), 실제 운영에서는 `JWT_SECRET`·DB 비밀번호·`ADMIN_PASSWORD` 를 반드시 바꿔야 합니다. 결제는 목업이라 실제 청구가 없습니다.

---

## 📋 구현 현황

| 기능 | mock 모드 | http 모드 (DB) |
| --- | :---: | :---: |
| 회원가입 · 로그인 (청년 / 기관) | ✅ | ✅ |
| 관리자 (회원·기관 관리, 기관 코드 키 발급, 공고 승인, 1365 확인서 검증) | ✅ | ✅ |
| 기관 직원 가입 (기관 코드 키 + 개인정보) | ✅ | ✅ |
| 공고 등록(가산 항목 신청) · 관리자 승인 · 상태 변경 | ✅ | ✅ |
| 공고 목록(모집 중) · 상세 · 1365 공고 · 가까운 순 · 관심 활동 | ✅ | ✅ |
| 마이페이지 (정보 수정 · 비밀번호 변경 · 회원 탈퇴) | ✅ | ✅ |
| 결제 창 목업 (이력서 3,000원 · 무료 재발급 3회, 보고서 10,000원 · 무료 수정 3회) | ✅ | ✅ |
| 활동 신청 · 취소 | ✅ | ✅ |
| 기관 신청자 봉사 활동 확인 (승인 → 이력서 바로 반영 / 반려) | ✅ | ✅ (실제 화면으로 검증) |
| 1365 활동확인서 기록 제출 → 관리자 검증 | ✅ (파일은 이름만) | ✅ |
| 봉사 이력서 발급 (대표 수행 업무 3개 선택) · 확인번호 조회 | ✅ | ✅ |
| 서비스 소개 (개요 · 사회적 가치 산정 · 이용 가이드) | ✅ | ✅ |
| 새 브라우저 창 (문서 목업 · 약관 안내 · 신청자 확인 · 기록 반려) | ✅ | ✅ |
| ESG 경영 보고서 작성 · 발행 (디자인 A·B·C) | ✅ | ✅ |
| 공지사항 · FAQ (관리자 추가·수정·삭제) | ✅ | ✅ |

### 공고 목록 정렬 기준

- **인기순**: 공고 상세 조회수가 많은 순 (모집 중 공고 우선)
- **마감 임박**: 모집 마감일 기준. 카드 배지는 3일 이내, 메뉴·홈 탭은 7일 이내 (목록의 체크박스·모집 상태 버튼은 2026-12-01 제거 — 메뉴 「마감 임박」·「관심 활동」. 「마감된 활동」 메뉴와 마감 공고 목록은 2026-12-02 제거)

### 앞으로 정할 것

- 「마감 임박」 기준 통일 (3일 / 7일)
- AI 초안 모델
- 실제 결제(PG) 연동

---

<div align="center">

**GreenStep** · 팀 아이스볼<br />
<sub>1365 봉사 공고 출처: 행정안전부 1365 자원봉사포털 (공공데이터포털)</sub>

</div>
