// API 스키마 기준 타입. 백엔드(FastAPI) 응답 JSON과 같은 모양을 유지합니다.
// 테이블은 노션 「GreenStep_기술_아키텍처」 1. 회원·기관 DB (backend/alembic/versions/0001_initial_schema.sql)
// 응답 타입 = 테이블 + 1:1 확장 테이블을 합친 한 행 (필드 이름은 컬럼 이름의 camelCase)

export type ID = string;
export type ISODate = string; // 2026-08-15
export type ISODateTime = string; // 2026-08-15T09:00:00.000Z

/* ───────── 회원 · 기관 (users / organizations / org_members) ───────── */

export type Role = 'YOUTH' | 'ORG' | 'ADMIN';

/** users.account_status — 활성 / 정지 / 탈퇴 */
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'WITHDRAWN';

export interface User {
  /* users */
  id: ID; // user_id
  email: string;
  name: string;
  accountStatus: AccountStatus;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  /* user_profiles (확장) */
  school: string;
  residenceRegion: string; // 현재 거주 시·도 (REGIONS 중 하나, 빈 값 = 미입력)
  residenceCity: string; // 현재 거주 시·군·구
  marketingConsent: boolean;
}

/** organizations.organization_type */
export type OrgType = 'WELFARE_CENTER' | 'WELFARE_FACILITY' | 'NONPROFIT' | 'PUBLIC' | 'COMPANY' | 'OTHER';
export const ORG_TYPE_LABEL: Record<OrgType, string> = {
  WELFARE_CENTER: '종합사회복지관',
  WELFARE_FACILITY: '복지시설',
  NONPROFIT: '비영리단체',
  PUBLIC: '공공기관',
  COMPANY: '기업',
  OTHER: '기타',
};

/** organizations.verification_status — 기관 등록 심사. APPROVED 가 되어야 활동 등록 가능 */
export type OrgVerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Organization {
  /* organizations */
  id: ID; // organization_id
  name: string;
  organizationType: OrgType;
  verificationStatus: OrgVerificationStatus;
  address: string;
  contactEmail: string; // 기관 공식 이메일
  createdAt: ISODateTime;
  businessNo: string; // 사업자등록번호 숫자 10자리
  /* organization_profiles (확장) */
  intro: string;
  /** SROI 가중치 플래그 — 운영자만 설정. 기관은 수정 불가 */
  shortage: boolean;
  difficulty: boolean;
  vulnerable: boolean;
}

/** organization_keys — 관리자가 기관을 등록하며 발급한 기관 코드 키. 키 1개 = 기관 1곳, 그 기관 직원 여러 명이 이 키로 가입 */
export interface OrgKey {
  keyCode: string; // key_code
  organizationId: ID | null; // 키의 기관
  issuedAt: ISODateTime;
  usedAt: ISODateTime | null; // 처음 가입에 쓰인 시각
}

/** org_members.role — 기관 관리자 / 담당자 */
export type OrgMemberRole = 'OWNER' | 'MANAGER';
/** org_members.membership_status — 승인 대기 / 활성 / 해제 */
export type MembershipStatus = 'PENDING' | 'ACTIVE' | 'REMOVED';

export interface OrgMember {
  /* org_members */
  id: ID; // member_id
  userId: ID;
  organizationId: ID;
  role: OrgMemberRole;
  membershipStatus: MembershipStatus;
  joinedAt: ISODateTime;
  /* users (담당자 계정) */
  email: string;
  name: string;
  /* 직원 개인정보 (org_members, 0009) */
  phone: string;
  department: string;
  position: string;
  accountStatus?: AccountStatus;
}

/** 관리자 계정 (admin_accounts) — 로그인 아이디는 이메일이 아닌 아이디(예: admin) */
export interface AdminAccount {
  id: ID;
  loginId: string;
  name: string;
}

/** 로그인 결과. http 모드에서 accessToken 은 메모리에만, refresh 는 httpOnly 쿠키 */
export interface Session {
  role: Role;
  accessToken: string;
  user?: User;
  member?: OrgMember;
  org?: Organization;
  admin?: AdminAccount;
}

/* ───────── 활동 (activities) ───────── */

/** 시·도 (17개 광역자치단체) */
export type Region =
  | '서울' | '부산' | '대구' | '인천' | '광주' | '대전' | '울산' | '세종'
  | '경기' | '강원' | '충북' | '충남' | '전북' | '전남' | '경북' | '경남' | '제주';
/** 시·도 → 행정구역 코드 (activities.region_code). 백엔드 app/domain.py 와 같은 값 */
export const REGION_CODE: Record<Region, string> = {
  서울: '11', 부산: '26', 대구: '27', 인천: '28', 광주: '29', 대전: '30', 울산: '31', 세종: '36',
  경기: '41', 강원: '51', 충북: '43', 충남: '44', 전북: '52', 전남: '46', 경북: '47', 경남: '48', 제주: '50',
};
export const REGIONS = Object.keys(REGION_CODE) as Region[];
export const regionOfCode = (code: string): Region | undefined => REGIONS.find((r) => REGION_CODE[r] === code);

/** 시·도 중심 좌표(위도, 경도) — 봉사활동 찾기 「가까운 순」 정렬용 근사값. 백엔드 app/domain.py REGION_CENTER 와 같은 값 */
export const REGION_CENTER: Record<string, [number, number]> = {
  '11': [37.57, 126.98], '26': [35.18, 129.08], '27': [35.87, 128.6], '28': [37.46, 126.71], '29': [35.16, 126.85],
  '30': [36.35, 127.38], '31': [35.54, 129.31], '36': [36.48, 127.29], '41': [37.41, 127.25], '51': [37.82, 128.16],
  '43': [36.8, 127.7], '44': [36.52, 126.8], '52': [35.72, 127.15], '46': [34.87, 126.99], '47': [36.49, 128.89],
  '48': [35.46, 128.21], '50': [33.5, 126.53],
};

/** 가까운 순 정렬 키 — [0 같은 시·군·구 / 1 같은 시·도 / 2 다른 시·도, 시·도 중심 사이 거리 km]. 백엔드 domain.py near_rank 와 같은 규칙 */
export function nearRank(regionCode: string, regionName: string, homeRegion: string, homeCity: string): [number, number] {
  const home = REGION_CODE[homeRegion as Region];
  if (!home || !regionCode) return [3, 0];
  if (regionCode === home) {
    const city = homeCity.replace(/\s+/g, '');
    return [city && regionName.replace(/\s+/g, '').includes(city) ? 0 : 1, 0];
  }
  const [la1, lo1] = REGION_CENTER[home] ?? [0, 0];
  const [la2, lo2] = REGION_CENTER[regionCode] ?? [0, 0];
  const rad = Math.PI / 180;
  const x = (lo2 - lo1) * rad * Math.cos(((la1 + la2) / 2) * rad);
  const y = (la2 - la1) * rad;
  return [2, 6371 * Math.hypot(x, y)];
}

/** 활동 분야. 분야마다 표준 단가가 정해짐 (lib/sroi.ts) */
export type Category = 'education' | 'care' | 'environment' | 'health';

/** activities.source_type — 1365 = 1365 공공데이터 API 수집분(서버 워커가 적재) */
export type ActivitySource = 'GREENSTEP' | '1365';
/** activities.status — 임시저장 / 관리자 승인 대기 / 반려 / 모집 중 / 마감 / 취소 */
export type ActivityStatus = 'DRAFT' | 'PENDING' | 'REJECTED' | 'RECRUITING' | 'CLOSED' | 'CANCELLED';
/** 가중치 상태. CANDIDATE = 기관이 가산 항목을 신청함(관리자 승인 전, 1.0 적용) / CONFIRMED = 관리자 확정 */
export type WeightStatus = 'NONE' | 'CANDIDATE' | 'CONFIRMED';

export interface WeightFlags {
  difficulty: boolean; // 직무 난이도 +0.2
  shortage: boolean; // 모집 부족 +0.2
  vulnerable: boolean; // 취약 지역 +0.1
}

export interface Activity {
  /* activities */
  id: ID; // activity_id
  organizationId: ID | null; // 1365 수집 공고는 미가입 기관일 수 있음 → NULL
  sourceType: ActivitySource;
  externalActivityId: string | null;
  externalUrl: string | null;
  externalOrgName: string | null;
  title: string;
  description: string;
  category: Category; // GreenStep 표준 활동 분야
  sourceCategory: string | null; // 외부 API 원본 분야
  regionCode: string; // 시·도 코드 (REGION_CODE)
  regionName: string; // 예) 서울 마포구
  address: string;
  recruitStartDate: ISODate;
  recruitEndDate: ISODate; // 모집 마감일
  activityStartDate: ISODate;
  activityEndDate: ISODate;
  capacity: number;
  applicantCount: number;
  status: ActivityStatus;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  /* organizations.name 또는 external_org_name */
  orgName: string;
  /* activity_details (확장) */
  summary: string;
  hoursPerSession: number; // 회당 활동 시간 = 하루 활동 시간(0.5시간 단위 내림)
  /** 기관이 정한 하루 활동 시간 (예: 14:00 ~ 17:00) — 1365 공고는 null */
  dailyStartTime: string | null;
  dailyEndTime: string | null;
  /** 직무 난이도 판단 근거 */
  targetGroup: string; // 대상자
  tasks: string; // 수행 업무
  difficultyReason: string | null;
  weight: number; // 실제 적용 가중치 (1.0 ~ 1.5)
  weightStatus: WeightStatus;
  weightFlags: WeightFlags;
  views: number;
  /* 공고 심사 (0009) */
  weightNote: string; // 기관이 쓴 가산 항목 신청 사유
  reviewReason: string | null; // 관리자 반려 사유
  reviewedAt: ISODateTime | null;
}

/** 공고 등록 입력 — activity_details 테이블에 들어갈 값. 가산 항목은 '신청'(관리자가 공고 승인 때 확정) */
export interface ActivityDetailsInput {
  summary: string;
  hoursPerSession: number; // 하루 활동 시간으로 계산 (서버도 다시 계산)
  dailyStartTime: string; // HH:MM
  dailyEndTime: string;
  targetGroup: string;
  tasks: string;
  weightFlags: WeightFlags;
  weightNote: string; // 가산 항목 신청 사유
}

/**
 * 공고 등록 입력 — activities 테이블에 들어갈 값.
 * activity_id · organization_id · source_type · external_* · applicant_count · created_at · updated_at 은 서버가 정함
 */
export interface ActivityInput {
  title: string;
  description: string;
  category: Category;
  regionCode: string;
  regionName: string;
  address: string;
  recruitStartDate: ISODate;
  recruitEndDate: ISODate;
  activityStartDate: ISODate;
  activityEndDate: ISODate;
  capacity: number;
  /** RECRUITING = 게시 요청 (승인 전 공고는 관리자 승인 대기 PENDING 이 됨) */
  status: Extract<ActivityStatus, 'DRAFT' | 'RECRUITING'>;
  details: ActivityDetailsInput;
}

/** nearest = 가까운 순 (청년 거주 지역 기준 — nearRegion · nearCity) */
export type ActivitySort = 'recommended' | 'popular' | 'deadline' | 'value' | 'latest' | 'nearest';

export interface ActivityQuery {
  q?: string;
  region?: Region | '';
  category?: Category | '';
  /** 공고 출처 (빈 값 = 전체) */
  source?: ActivitySource | '';
  sort?: ActivitySort;
  /** 가까운 순 기준 — 청년 거주 시·도 / 시·군·구 */
  nearRegion?: string;
  nearCity?: string;
  /** 가산 조건: 가중치가 적용(또는 후보)된 활동만 */
  bonus?: boolean;
  /** 마감 N일 이내 */
  closingWithinDays?: number;
  page?: number;
  pageSize?: number;
}

/* ───────── 신청 (applications) ───────── */

export type ApplicationStatus = 'APPLIED' | 'CANCELLED';

/** 신청한 참여 날짜 (application_dates) — 시간은 신청 시점 공고 하루 활동 시간 */
export interface ApplicationDate {
  date: ISODate;
  startTime: string;
  endTime: string;
}

export interface Application {
  id: ID;
  activityId: ID;
  userId: ID;
  status: ApplicationStatus;
  createdAt: ISODateTime;
  /** 활동 기간 안에서 고른 참여 날짜 (날짜순). 0015 이전 신청은 빈 목록 */
  dates: ApplicationDate[];
}

export interface ApplicationView extends Application {
  activity: Activity;
}

/** 기관 화면 「신청자 활동 확인」 한 줄 — 자기 기관 GreenStep 공고의 유효한 신청 + 기록 현황 */
export interface OrgApplicant {
  applicationId: ID;
  activityId: ID;
  activityTitle: string;
  category: Category;
  userId: ID;
  userName: string;
  appliedAt: ISODateTime;
  activityStartDate: ISODate | null;
  activityEndDate: ISODate | null;
  hoursPerSession: number;
  approvedCount: number;
  approvedHours: number;
  rejectedCount: number;
  pendingCount: number;
  lastDate: ISODate | null; // 마지막 기록(반려 제외) 활동일
  dailyStartTime: string | null;
  dailyEndTime: string | null;
  /** 신청 날짜 + 날짜별 기록 (날짜순) */
  days: ApplicantDay[];
}

/** 신청자 확인 창의 날짜 한 줄 */
export interface ApplicantDay {
  date: ISODate;
  applied: boolean; // 청년이 신청한 날짜 (false = 신청 날짜 밖에서 기관이 직접 남긴 기록)
  startTime: string | null; // 신청 시간대
  endTime: string | null;
  participationId: ID | null;
  status: ParticipationStatus | null; // 기록 상태, null = 아직 확인 안 함
  recordStart: string | null; // 기관이 확인한 실제 시간
  recordEnd: string | null;
  hours: number;
  rejectReason: string | null;
}

/* ───────── 활동 기록 (participations) — 모든 결과의 원천 ───────── */

export type ParticipationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXTERNAL_PENDING';

export interface Participation {
  id: ID;
  userId: ID;
  /** 기관 승인 화면에서만 내려옴. 보고서·AI 에는 사용하지 않음 */
  userName: string;
  activityId: ID | null;
  orgId: ID | null;
  activityTitle: string;
  orgName: string;
  category: Category;
  source: ActivitySource;
  date: ISODate;
  startTime: string; // 09:00
  endTime: string; // 12:00
  hours: number;
  /** 제출 시점 스냅샷 */
  rateSnapshot: number;
  weightSnapshot: number;
  valueKrw: number;
  status: ParticipationStatus;
  note: string;
  certificateName: string | null; // 1365 활동확인서 파일명 (첫 장)
  /** 1365 활동확인서 여러 장 (파일은 관리자만 열람) */
  certificates?: CertificateFile[];
  /** 1365 확인서 기록 — 청년이 적은 활동 장소 (관리자가 검증하며 고칠 수 있음) */
  place?: string | null;
  rejectReason: string | null;
  submittedAt: ISODateTime;
  reviewedAt: ISODateTime | null;
  /** 1365 확인서 기록 — 관리자가 승인하며 적은 활동 장소 · 확인 기관 (이력서에 표시). verifiedWork 는 예전 승인분의 봉사 종류(새 승인은 비움 → 봉사 제목 사용) */
  verifiedWork?: string | null;
  verifiedPlace?: string | null;
  verifiedOrg?: string | null;
}

export interface CertificateFile {
  id: ID;
  name: string;
}

export interface ParticipationInput {
  activityId: ID;
  date: ISODate;
  startTime: string;
  endTime: string;
  note: string;
}

/** 1365 등 외부 활동 — 확인서 첨부 → EXTERNAL_PENDING('검증 대기'), 검증 전 집계 미반영 */
/** 관리자 1365 확인서 검증. 제출 정보 항목은 비우면(undefined) 청년이 쓴 값 그대로 — 승인할 때만 반영 */
export interface RecordReviewInput {
  approve: boolean;
  reason?: string;
  title?: string; // 봉사 제목 (= 청년이 쓴 활동명)
  category?: Category; // 활동 분야 — 바뀌면 단가·가치 다시 계산
  orgName?: string; // 수요처(기관명)
  date?: string;
  startTime?: string;
  endTime?: string;
  place?: string; // 활동 장소 (필수, 이력서 표시)
  org?: string; // 확인 기관 (필수, 이력서 표시)
}

export interface ExternalParticipationInput {
  activityTitle: string;
  orgName: string;
  category: Category;
  date: ISODate;
  startTime: string;
  endTime: string;
  /** 활동 장소 (필수) */
  place: string;
  /** 활동확인서 사진 여러 장 (JPG·PNG, 한 장 5MB, 최대 5장) */
  certificates: File[];
}

/* ───────── 봉사 이력서 ───────── */

/** 이력서 제2면 활동 카드 한 장 = 한 공고의 기관 승인 기록 묶음 */
export interface ResumeActivity {
  activityId: ID | null;
  title: string;
  category: Category;
  orgName: string;
  orgType: OrgType | null;
  address: string;
  description: string;
  summary: string;
  targetGroup: string;
  tasks: string;
  hoursPerSession: number;
  difficultyReason: string | null;
  sessions: number; // 승인 기록 건수
  hours: number;
  value: number;
  rate: number; // 제출 시점 단가 스냅샷
  weight: number; // 제출 시점 가중치 스냅샷
  firstDate: ISODate;
  lastDate: ISODate;
  lastApprovedAt: ISODate | null;
  /** 확인 주체 — ORG 기관 담당자 승인 / GREENSTEP 1365 확인서를 GreenStep 관리자가 확인·승인 */
  verifiedBy?: 'ORG' | 'GREENSTEP';
}

/** 이력서 「04. 기관 승인 봉사활동 기록」 카드 한 장 = 기관 승인 기록 한 건 */
export interface ResumeRecord {
  participationId: ID;
  activityId: ID | null; // 장소·기관 유형·업무는 activities 의 같은 공고에서
  date: ISODate;
  startTime: string; // 14:00
  endTime: string;
  activityTitle: string;
  orgName: string;
  category: Category;
  hours: number;
  rate: number; // 제출 시점 단가 스냅샷
  weight: number;
  value: number;
  approvedAt: ISODate | null;
  /** 활동 장소 · 수행 내용 (1365 기록은 관리자가 적은 값) — 이 항목이 생기기 전 발급본에는 없음 */
  place?: string;
  work?: string;
  verifiedBy?: 'ORG' | 'GREENSTEP';
}

/** 봉사 이력서 발급본 (서버 resume_documents.snapshot). 발급 시점 내용으로 고정 */
export interface ResumeDoc {
  confirmNo: string; // GSR-연도-순번-코드
  issuedAt: ISODateTime;
  user: Pick<User, 'name' | 'email' | 'school'>;
  activities: ResumeActivity[];
  totalHours: number;
  totalValue: number;
  sessions: number; // 승인 기록 건수
  orgCount: number;
  weightedShare: number; // 가중치(>1.0) 적용 활동 시간 비중 0~1
  approvalRate: number; // 승인 / (승인 + 반려)
  rejectedCount: number;
  pendingCount: number;
  periodStart: ISODate;
  periodEnd: ISODate;
  participationIds: ID[]; // 반영된 기록 (재발급 안내용)
  /** 승인 기록 전체 (날짜순). 이 항목이 생기기 전 발급본에는 빈 목록 */
  records: ResumeRecord[];
  /** 「03. 수행 업무」에 넣을 대표 활동 (청년이 발급할 때 고름, 최대 3개, resumeActivityKey 값). 비었으면 승인 시간 상위 3개 */
  featured?: string[];
}

/* ───────── ESG 경영 보고서 (csr_reports + snapshots) ───────── */

/** 보고서 디자인 — A안 Ocean Corporate / B안 Editorial Mono / C안 Swiss Grid (원본 PDF 시안) */
export type ReportTheme = 'A' | 'B' | 'C';
export type ReportStatus = 'DRAFT' | 'PAID' | 'PUBLISHED';
/** 목업 결제 수단 — 신용·체크카드 / 계좌이체 / 간편결제 */
export type PayMethod = 'CARD' | 'TRANSFER' | 'EASY';

export interface MonthlyStat {
  month: number; // 1~12
  value: number;
  hours: number;
  records: number;
  youth: number;
}

/** 보고서 「청년 봉사 활동 내역」 한 줄 — 활동 · 활동일별 승인 기록 (청년 이름 없이 인원수만) */
export interface DailyStat {
  date: ISODate;
  activityId: ID | null;
  title: string;
  category: Category;
  youth: number;
  records: number;
  hours: number;
  value: number;
}

export interface ActivityStat {
  activityId: ID | null;
  title: string;
  category: Category;
  value: number;
  hours: number;
  youth: number;
  records?: number; // 승인 기록 건수
  weight?: number; // 제출 시점 가중치 스냅샷
}

/** 집계 스냅샷. 발행 시 고정. 봉사자 개인정보 없이 인원수만 (? 항목은 예전 발행본에 없을 수 있음) */
export interface ReportSnapshot {
  orgId: ID;
  orgName: string;
  orgType?: OrgType | '';
  year: number;
  totalValue: number;
  totalHours: number;
  youthCount: number;
  approvedCount: number;
  rejectedCount: number;
  pendingCount?: number;
  approvalRate: number; // 0~1
  activityCount: number;
  weightedShare?: number; // 가중치(>1.0) 적용 기록의 시간 비중 0~1
  monthly: MonthlyStat[];
  byActivity: ActivityStat[];
  byDate?: DailyStat[]; // 활동·날짜별 내역 (예전 발행본에는 없음)
  generatedAt: ISODateTime;
}

export interface ReportSections {
  headline: string; // 인사말 제목 (한 줄)
  greeting: string; // 인사말 (AI 초안 가능)
  signer: string; // 기관장 서명 (직함 · 이름)
  intro: string; // 기관 소개 — 기관이 직접 작성 (AI 초안 가능)
  highlights: string; // 주요 활동과 성과 (기관 입력)
  plan: string; // 내년 계획 (기관 입력, 줄마다 "시기 | 내용")
}

export type AiSection = 'greeting' | 'intro';

export interface CsrReport {
  id: ID;
  orgId: ID;
  year: number;
  version: number;
  theme: ReportTheme;
  status: ReportStatus;
  /** 한 번 결제로 발행 후 무료 수정한 회차 (0~3). 3이면 다음 수정(새 버전)은 다시 결제 */
  revision: number;
  sections: ReportSections;
  aiUsage: Record<AiSection, number>; // 섹션당 3회
  snapshot: ReportSnapshot | null; // 발행 시 고정
  confirmNo: string | null;
  paidAt: ISODateTime | null;
  publishedAt: ISODateTime | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface VerifyResult {
  kind: 'CSR' | 'RESUME';
  confirmNo: string;
  title: string; // 기관명 또는 마스킹된 이름
  year: number;
  totalValue: number;
  totalHours: number;
  issuedAt: ISODateTime;
  version?: number;
}

/* ───────── 대시보드 · 공통 ───────── */

export interface OrgDashboard {
  totalValue: number;
  totalHours: number;
  youthCount: number;
  pendingCount: number;
  approvalRate: number;
  activeActivities: number;
}

export interface PlatformStats {
  youthCount: number;
  orgCount: number;
  totalHours: number;
  totalValue: number;
}

export interface Notice {
  id: ID;
  title: string;
  body: string;
  date: ISODate;
  pinned: boolean;
}

export interface Faq {
  id: ID;
  category: '청년' | '기관' | '사회적 가치' | '기타';
  q: string;
  a: string;
  sortOrder?: number; // 오름차순
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/* ───────── 관리자 ───────── */

export interface AdminOverview {
  youthCount: number;
  orgCount: number;
  memberCount: number;
  pendingActivities: number;
  pendingExternal: number;
  totalHours: number;
  totalValue: number;
  paymentCount: number;
  paymentTotal: number;
}

export interface AdminYouthRow {
  user: User;
  approvedHours: number;
  approvedValue: number;
  recordCount: number;
  pendingExternal: number;
  resumeCount: number;
}

export interface AdminResumeRow {
  confirmNo: string;
  issuedAt: ISODateTime;
  totalHours: number;
  totalValue: number;
}

export interface AdminPayment {
  id: ID;
  kind: 'RESUME' | 'REPORT';
  amountKrw: number;
  method: PayMethod;
  paidAt: ISODateTime;
}

export interface AdminYouthDetail {
  user: User;
  applications: ApplicationView[];
  participations: Participation[];
  resumes: AdminResumeRow[];
  savedCount: number;
  payments: AdminPayment[];
}

/** 관리자 「기관 직원 목록」 한 줄 — 직원 개인정보 + 소속 기관명 */
export interface AdminMemberRow {
  member: OrgMember;
  orgName: string;
}

export interface AdminOrgRow {
  org: Organization;
  keyCode: string | null;
  memberCount: number;
  activityCount: number;
  pendingActivities: number;
  reportCount: number;
}

export interface AdminOrgDetail {
  org: Organization;
  keyCode: string | null;
  keyIssuedAt: ISODateTime | null;
  keyUsedAt: ISODateTime | null;
  members: OrgMember[];
  activities: Activity[];
  reports: CsrReport[];
}

/** 관리자가 등록·수정하는 기관 정보 */
export interface AdminOrgInput {
  name: string;
  organizationType: OrgType;
  businessNo: string;
  address: string;
  contactEmail: string;
  /** 기관 소개 — 등록 때는 비움(첫 직원이 가입할 때 입력), 수정 때만 */
  intro?: string;
  verificationStatus: 'APPROVED' | 'REJECTED'; // REJECTED = 이용 중지
}

/** API 오류. http 모드에서는 FastAPI 의 {detail} 응답을 이 형태로 변환 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
