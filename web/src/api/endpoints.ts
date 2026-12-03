/**
 * FastAPI 엔드포인트 목록 (/api/v1 기준). 백엔드 구현 시 이 경로를 그대로 맞춥니다.
 * 인증: Authorization: Bearer <access>, refresh 는 httpOnly 쿠키 (POST /auth/refresh)
 */
export const EP = {
  auth: {
    youthLogin: '/auth/youth/login', // POST {email,password} → Session
    orgLogin: '/auth/org/login', // POST {email,password} → Session
    adminLogin: '/auth/admin/login', // POST {loginId,password} → Session (role=ADMIN)
    youthSignup: '/auth/youth/signup', // POST YouthSignupInput → Session
    orgSignup: '/auth/org/signup', // POST OrgSignupInput {orgKey, manager} → Session (기관 직원 가입)
    orgKeyCheck: '/auth/org/key-check', // POST {orgKey} → {orgName} / 404 없는 키 / 403 이용 중지 기관
    refresh: '/auth/refresh', // POST (쿠키) → Session
    logout: '/auth/logout', // POST → 204 (refresh 쿠키 삭제)
  },
  activities: '/activities', // GET ?q&region&category&source&status&sort&bonus&closing&page&pageSize → Page<Activity>
  activity: (id: string) => `/activities/${id}`, // GET → ActivityDetail
  applications: (id: string) => `/activities/${id}/applications`, // POST {dates} 신청·날짜 변경 / DELETE 취소 (YOUTH)
  me: {
    profile: '/me', // PATCH (YOUTH)
    applications: '/me/applications', // GET → ApplicationView[]
    participations: '/me/participations', // GET / POST ParticipationInput
    external: '/me/participations/external', // POST multipart (activityTitle, orgName, place, category, date, startTime, endTime, certificates[] 최대 5장)
    resubmit: (id: string) => `/me/participations/${id}/resubmit`, // POST multipart (같은 항목, certificates 비우면 이전 확인서 그대로) — 반려된 1365 기록
    resume: '/me/resume', // GET 최근 발급본 / POST {featured, paymentMethod?} 발급 (결제 1번 = 발급 + 재발급 3번 무료)
    resumeQuota: '/me/resume/quota', // GET 무료 재발급 남은 횟수
    saved: '/me/saved', // GET → Activity[] (관심 활동)
    savedItem: (id: string) => `/me/saved/${id}`, // PUT 저장 / DELETE 해제
    password: '/me/password', // POST {currentPassword, newPassword} (모든 회원)
    withdraw: '/me/withdraw', // POST {password} (청년·기관 직원)
  },
  org: {
    me: '/org/me', // GET → Organization (토큰의 org_id 기준) / PATCH {intro?, address?, contactEmail?}
    member: '/org/me/member', // PATCH {name, phone, department, position} → OrgMember
    dashboard: '/org/dashboard',
    activities: '/org/activities', // GET / POST
    activity: (id: string) => `/org/activities/${id}`, // GET / PUT / DELETE (자기 기관만)
    activityStatus: (id: string) => `/org/activities/${id}/status`, // PATCH {status}
    participations: '/org/participations', // GET ?status
    approve: (id: string) => `/org/participations/${id}/approve`, // POST
    reject: (id: string) => `/org/participations/${id}/reject`, // POST {reason}
    applicants: '/org/applicants', // GET → OrgApplicant[]
    applicantRecord: (applicationId: string) => `/org/applications/${applicationId}/records`, // POST OrgRecordInput → 기록 생성 + 승인/반려
  },
  reports: {
    summary: '/org/reports/summary', // GET ?year → ReportSnapshot (실시간 집계)
    list: '/org/reports', // GET / POST {year}
    item: (id: string) => `/org/reports/${id}`, // PATCH {theme, sections}
    pay: (id: string) => `/org/reports/${id}/pay`, // POST {method} (10,000원 목업 결제)
    publish: (id: string) => `/org/reports/${id}/publish`, // POST → 스냅샷 고정 + 확인번호
    version: (id: string) => `/org/reports/${id}/versions`, // POST → 새 버전
    aiDraft: (id: string) => `/org/reports/${id}/ai-draft`, // POST {section, memo}
  },
  verify: (no: string) => `/verify/${encodeURIComponent(no)}`, // GET → VerifyResult (기관명·연도·총 가치·발행일만)
  notices: '/notices',
  faqs: '/faqs',
  stats: '/stats',
  admin: {
    overview: '/admin/overview',
    youth: '/admin/youth', // GET → AdminYouthRow[]
    youthItem: (id: string) => `/admin/youth/${id}`, // GET → AdminYouthDetail
    userStatus: (id: string) => `/admin/users/${id}/status`, // PATCH {status}
    resume: (no: string) => `/admin/resumes/${encodeURIComponent(no)}`,
    orgs: '/admin/orgs', // GET / POST AdminOrgInput (기관 등록 + 키 발급)
    org: (id: string) => `/admin/orgs/${id}`, // GET / PATCH
    orgKey: (id: string) => `/admin/orgs/${id}/key`, // POST 키 재발급
    members: '/admin/members', // GET → AdminMemberRow[] (전체 기관 직원)
    member: (id: string) => `/admin/members/${id}`, // PATCH 수정 / DELETE 직원 해제
    orgSummary: (id: string) => `/admin/orgs/${id}/summary`, // GET ?year
    orgApplicants: (id: string) => `/admin/orgs/${id}/applicants`,
    applicantRecord: (id: string) => `/admin/applications/${id}/records`, // POST OrgRecordInput
    report: (id: string) => `/admin/reports/${id}`,
    activities: '/admin/activities', // GET ?status
    activityReview: (id: string) => `/admin/activities/${id}/review`, // POST {approve, flags, reason}
    external: '/admin/external-records', // GET ?status
    recordReview: (id: string) => `/admin/participations/${id}/review`, // POST {approve, reason}
    certificate: (id: string) => `/admin/participations/${id}/certificate`, // GET 파일 (첫 장)
    certificateFile: (id: string, fileId: string) => `/admin/participations/${id}/certificates/${fileId}`, // GET 파일 한 장
    youthEdit: (id: string) => `/admin/youth/${id}`, // PATCH AdminYouthInput
    user: (id: string) => `/admin/users/${id}`, // DELETE 계정 삭제(익명화)
    notices: '/admin/notices', // POST
    notice: (id: string) => `/admin/notices/${id}`, // PATCH / DELETE
    faqs: '/admin/faqs', // POST
    faq: (id: string) => `/admin/faqs/${id}`, // PATCH / DELETE
  },
} as const;
