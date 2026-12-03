import type {
  Activity,
  ActivityInput,
  ActivityQuery,
  ActivityStatus,
  AiSection,
  ApplicationDate,
  ApplicationView,
  CsrReport,
  ExternalParticipationInput,
  RecordReviewInput,
  Faq,
  Notice,
  OrgDashboard,
  Organization,
  Page,
  Participation,
  ParticipationInput,
  ParticipationStatus,
  PlatformStats,
  ReportSnapshot,
  ReportTheme,
  ReportSections,
  ResumeDoc,
  Session,
  User,
  VerifyResult,
  OrgApplicant,
  OrgMember,
  PayMethod,
  WeightFlags,
  AdminOverview,
  AdminYouthRow,
  AdminYouthDetail,
  AdminMemberRow,
  AdminOrgRow,
  AdminOrgDetail,
  AdminOrgInput,
} from '../data/types';

/** 관리자 — 공지사항 · FAQ 입력 */
export type NoticeInput = Omit<Notice, 'id'>;
export type FaqInput = Omit<Faq, 'id'>;
/** 관리자 — 회원 정보 수정 (newPassword 를 채우면 비밀번호도 바꿈) */
export interface AdminYouthInput {
  name: string;
  email: string;
  school: string;
  residenceRegion: string;
  residenceCity: string;
  newPassword?: string;
}
export interface AdminMemberInput {
  name: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  role: 'OWNER' | 'MANAGER';
  newPassword?: string;
}

/**
 * 화면이 사용하는 API 계약.
 * - mock 구현: src/api/mock (브라우저 localStorage, 서버 권한 검사를 흉내)
 * - http 구현: src/api/http (FastAPI /api/v1, 경로는 endpoints.ts)
 * 화면은 반드시 이 인터페이스만 사용합니다. 저장소(localStorage)를 직접 건드리지 않습니다.
 */

/* 가입 입력은 저장될 테이블 단위로 나눠 보냅니다 (backend/app/schemas.py 와 같은 모양) */

/** user_profiles */
export interface UserProfileInput {
  school: string;
  residenceRegion: string; // 현재 거주 시·도 (가입 때 필수)
  residenceCity: string; // 현재 거주 시·군·구 (가입 때 필수)
  marketingConsent: boolean;
}

/** 청년 가입 → users + user_profiles (user_id · account_status · 일시는 서버가 정함) */
export interface YouthSignupInput {
  email: string;
  password: string; // 서버가 argon2 해시로 password_hash 에 저장
  name: string;
  profile: UserProfileInput;
}

/**
 * 기관 직원 가입 → users + org_members. 기관 정보는 관리자가 미리 등록하고 기관 코드 키를 발급합니다.
 * 키 1개 = 기관 1곳, 같은 기관 직원 여러 명이 같은 키로 가입 (첫 가입자 OWNER, 이후 MANAGER)
 */
export interface OrgSignupInput {
  orgKey: string;
  manager: { name: string; email: string; password: string; phone: string; department: string; position: string };
  /** 기관 소개 — 기관에 소개가 없을 때(첫 직원)만 필수 */
  intro?: string;
}

/** 기관이 직접 고칠 수 있는 기관 정보 (보낸 것만) — 기관명·유형·사업자번호는 관리자만 */
export interface OrgProfileInput {
  intro?: string;
  address?: string;
  contactEmail?: string;
}

export interface OrgMemberInput {
  name: string;
  phone: string;
  department: string;
  position: string;
}

/** 기관이 신청자의 활동을 직접 확인 — 기록 생성과 동시에 승인 또는 반려(사유 필수) */
export interface OrgRecordInput {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string;
  approve: boolean;
  reason?: string;
  /** 임의 처리 — 아직 오지 않은 날짜도 승인·반려 (활동 기간 안) */
  force?: boolean;
}

export interface ResumeIssueInput {
  featured?: string[];
  /** 결제 1번(3,000원) = 발급 + 재발급 3번 무료. 무료 재발급이 남아 있으면 비움 */
  paymentMethod?: PayMethod;
}

export interface MeUpdateInput {
  name?: string;
  profile?: UserProfileInput;
}

export interface ActivityDetail extends Activity {
  /** 로그인한 청년의 신청 여부 */
  applied: boolean;
  /** 로그인한 청년이 신청한 날짜 */
  appliedDates: ApplicationDate[];
  /** 그중 기관이 이미 확인(승인·반려)한 날짜 — 빼거나 바꿀 수 없음 */
  recordedDates: string[];
}

/** 1365 확인서 다시 제출 — 확인서를 비우면 이전 확인서를 그대로 씀 */
export type ExternalResubmitInput = Omit<ExternalParticipationInput, 'certificates'> & { certificates: File[] };

export interface Api {
  mode: 'mock' | 'http';

  auth: {
    loginYouth(email: string, password: string): Promise<Session>;
    loginOrg(email: string, password: string): Promise<Session>;
    loginAdmin(loginId: string, password: string): Promise<Session>;
    signupYouth(input: YouthSignupInput): Promise<Session>;
    signupOrg(input: OrgSignupInput): Promise<Session>;
    /** 가입 전 기관 코드 키 확인 — 키를 가진 기관 이름 (없는 키 404 · 이용 중지 403) */
    checkOrgKey(orgKey: string): Promise<{ orgName: string; needsIntro: boolean }>;
    /** 새로고침 시 세션 복구 (http: refresh 쿠키로 access 토큰 재발급) */
    restore(): Promise<Session | null>;
    logout(): Promise<void>;
    /** 모든 회원 — 현재 비밀번호 확인 후 변경 */
    changePassword(currentPassword: string, newPassword: string): Promise<void>;
    /** 청년·기관 직원 — 비밀번호 확인 후 탈퇴 (계정 익명화) */
    withdraw(password: string): Promise<void>;
  };

  /** 관심 활동 (청년 계정별) */
  saved: {
    list(): Promise<Activity[]>;
    add(activityId: string): Promise<void>;
    remove(activityId: string): Promise<void>;
  };

  activities: {
    list(q: ActivityQuery): Promise<Page<Activity>>;
    get(id: string): Promise<ActivityDetail>;
  };

  applications: {
    mine(): Promise<ApplicationView[]>;
    /** 신청 또는 신청 날짜 변경 — 활동 기간 안 참여 날짜 여러 개 (같은 날 시간이 겹치는 다른 신청이 있으면 409) */
    apply(activityId: string, dates: string[]): Promise<void>;
    cancel(activityId: string): Promise<void>;
  };

  participations: {
    mine(): Promise<Participation[]>;
    submit(input: ParticipationInput): Promise<Participation>;
    submitExternal(input: ExternalParticipationInput): Promise<Participation>;
    /** 반려된 1365 확인서 기록을 고쳐 다시 제출 → 같은 기록이 검증 대기로 */
    resubmitExternal(id: string, input: ExternalResubmitInput): Promise<Participation>;
  };

  resume: {
    latest(): Promise<ResumeDoc | null>;
    /** featured: 03 수행 업무에 넣을 대표 활동 키(최대 3개, lib/resume.ts resumeActivityKey) */
    issue(input: ResumeIssueInput): Promise<ResumeDoc>;
    /** 무료 재발급 남은 횟수 (0이면 다음 발급은 결제) */
    quota(): Promise<{ freeLeft: number; price: number }>;
  };

  me: {
    update(input: MeUpdateInput): Promise<User>;
  };

  org: {
    me(): Promise<Organization>;
    /** 기관 소개(새 ESG 경영 보고서의 기관 소개로 쓰임) · 주소 · 공식 이메일 수정 */
    updateProfile(input: OrgProfileInput): Promise<Organization>;
    /** 기관 직원 본인 정보 수정 */
    updateMember(input: OrgMemberInput): Promise<OrgMember>;
    dashboard(): Promise<OrgDashboard>;
    activities(): Promise<Activity[]>;
    activity(id: string): Promise<Activity>;
    createActivity(input: ActivityInput): Promise<Activity>;
    updateActivity(id: string, input: ActivityInput): Promise<Activity>;
    setActivityStatus(id: string, status: ActivityStatus): Promise<Activity>;
    deleteActivity(id: string): Promise<void>;
    participations(status?: ParticipationStatus): Promise<Participation[]>;
    approve(id: string): Promise<Participation>;
    reject(id: string, reason: string): Promise<Participation>;
    /** 신청자 활동 확인 목록 (자기 기관 GreenStep 공고의 유효한 신청) */
    applicants(): Promise<OrgApplicant[]>;
    /** 신청자의 활동을 기관이 직접 기록 → 바로 승인(봉사 이력서·집계 반영) 또는 반려 */
    recordForApplicant(applicationId: string, input: OrgRecordInput): Promise<Participation>;
  };

  reports: {
    summary(year: number): Promise<ReportSnapshot>;
    list(): Promise<CsrReport[]>;
    create(year: number): Promise<CsrReport>;
    update(id: string, patch: { theme?: ReportTheme; sections?: Partial<ReportSections> }): Promise<CsrReport>;
    /** 10,000원 목업 결제 (실결제 없음) */
    markPaid(id: string, method: PayMethod): Promise<CsrReport>;
    /** 발행: 집계 스냅샷 고정 + 확인번호 발급. 발행 후 수정은 새 버전 */
    publish(id: string): Promise<CsrReport>;
    /** 새 버전 — 무료 수정 3번까지는 결제 완료 상태, 넘으면 작성 중(다시 결제) */
    newVersion(id: string): Promise<CsrReport>;
    /** AI 초안 (인사말·기관 소개만, 섹션당 3회). 숫자는 자리 표시로 받고 서버가 채움 */
    aiDraft(id: string, section: AiSection, memo: string): Promise<{ text: string; report: CsrReport }>;
  };

  verify: {
    lookup(confirmNo: string): Promise<VerifyResult>;
  };

  support: {
    notices(): Promise<Notice[]>;
    faqs(): Promise<Faq[]>;
  };

  stats: {
    platform(): Promise<PlatformStats>;
  };

  /** 관리자 전용 */
  admin: {
    overview(): Promise<AdminOverview>;
    youths(): Promise<AdminYouthRow[]>;
    youth(userId: string): Promise<AdminYouthDetail>;
    setUserStatus(userId: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void>;
    updateYouth(userId: string, input: AdminYouthInput): Promise<User>;
    updateMember(memberId: string, input: AdminMemberInput): Promise<OrgMember>;
    /** 계정 삭제 — 회원 탈퇴와 같은 처리(익명화) */
    deleteUser(userId: string): Promise<void>;
    resume(confirmNo: string): Promise<ResumeDoc>;
    orgs(): Promise<AdminOrgRow[]>;
    org(orgId: string): Promise<AdminOrgDetail>;
    createOrg(input: AdminOrgInput): Promise<AdminOrgDetail>;
    updateOrg(orgId: string, input: AdminOrgInput): Promise<AdminOrgDetail>;
    reissueKey(orgId: string): Promise<AdminOrgDetail>;
    removeMember(memberId: string): Promise<void>;
    /** 전체 기관 직원 목록 (탈퇴·삭제 계정 제외) — 개인정보 보기 · 수정 · 삭제 */
    members(): Promise<AdminMemberRow[]>;
    orgSummary(orgId: string, year: number): Promise<ReportSnapshot>;
    report(reportId: string): Promise<CsrReport>;
    orgApplicants(orgId: string): Promise<OrgApplicant[]>;
    recordForApplicant(applicationId: string, input: OrgRecordInput): Promise<Participation>;
    activities(status?: ActivityStatus | ''): Promise<Activity[]>;
    reviewActivity(id: string, input: { approve: boolean; flags: WeightFlags; reason?: string }): Promise<Activity>;
    externalRecords(status?: 'PENDING' | 'APPROVED' | 'REJECTED' | ''): Promise<Participation[]>;
    /** 1365 확인서 검증 — 승인 때 청년 제출 정보(봉사 제목 · 활동 분야 · 수요처 · 활동일 · 시간)를 고치고 활동 장소(place) · 확인 기관(org)을 직접 적음 */
    reviewRecord(id: string, input: RecordReviewInput): Promise<Participation>;
    /** 첨부한 1365 확인서 파일 한 장 — fileId 없으면 첫 장 (mock 은 파일이 없어 null) */
    certificate(id: string, fileId?: string): Promise<Blob | null>;
    createNotice(input: NoticeInput): Promise<Notice>;
    updateNotice(id: string, input: NoticeInput): Promise<Notice>;
    deleteNotice(id: string): Promise<void>;
    createFaq(input: FaqInput): Promise<Faq>;
    updateFaq(id: string, input: FaqInput): Promise<Faq>;
    deleteFaq(id: string): Promise<void>;
  };
}
