"""API 요청·응답 모양. JSON 키는 camelCase — 프론트 web/src/data/types.ts, web/src/api/types.ts 와 같습니다.
응답(…Out)은 테이블 + 1:1 확장 테이블을 합친 한 행이고, 입력(…In)은 테이블별로 나눠 받습니다."""
from datetime import date, datetime
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

T = TypeVar("T")
_Date = date

OrgType = Literal["WELFARE_CENTER", "WELFARE_FACILITY", "NONPROFIT", "PUBLIC", "COMPANY", "OTHER"]
Category = Literal["education", "care", "environment", "health"]
ActivityStatus = Literal["DRAFT", "PENDING", "REJECTED", "RECRUITING", "CLOSED", "CANCELLED"]
PayMethod = Literal["CARD", "TRANSFER", "EASY"]


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


# ───────── 응답 ─────────


class UserOut(Camel):
    # users
    id: str
    email: str
    name: str
    account_status: str
    created_at: datetime
    updated_at: datetime
    # user_profiles
    school: str
    residence_region: str  # 현재 거주 시·도
    residence_city: str  # 현재 거주 시·군·구
    marketing_consent: bool


class OrganizationOut(Camel):
    # organizations
    id: str
    name: str
    organization_type: str
    verification_status: str
    address: str
    contact_email: str
    created_at: datetime
    business_no: str
    # organization_profiles
    intro: str
    shortage: bool
    difficulty: bool
    vulnerable: bool


class OrgMemberOut(Camel):
    # org_members
    id: str
    user_id: str
    organization_id: str
    role: str
    membership_status: str
    joined_at: datetime
    # users
    email: str
    name: str
    # 직원 개인정보 (0009)
    phone: str = ""
    department: str = ""
    position: str = ""
    account_status: str = "ACTIVE"


class AdminOut(Camel):
    id: str
    login_id: str
    name: str


class SessionOut(Camel):
    role: Literal["YOUTH", "ORG", "ADMIN"]
    access_token: str
    user: UserOut | None = None
    member: OrgMemberOut | None = None
    org: OrganizationOut | None = None
    admin: AdminOut | None = None


class WeightFlags(Camel):
    difficulty: bool
    shortage: bool
    vulnerable: bool


class ActivityOut(Camel):
    # activities
    id: str
    organization_id: str | None
    source_type: str
    external_activity_id: str | None
    external_url: str | None
    external_org_name: str | None
    title: str
    description: str
    category: str
    source_category: str | None
    region_code: str
    region_name: str
    address: str
    recruit_start_date: date | None
    recruit_end_date: date | None
    activity_start_date: date | None
    activity_end_date: date | None
    capacity: int
    applicant_count: int
    status: str
    created_at: datetime
    updated_at: datetime
    # organizations.name 또는 external_org_name
    org_name: str
    # activity_details
    summary: str
    hours_per_session: float
    daily_start_time: str | None = None  # 하루 활동 시간 (0015) — 1365 공고는 None
    daily_end_time: str | None = None
    target_group: str
    tasks: str
    difficulty_reason: str | None
    weight: float
    weight_status: str
    weight_flags: WeightFlags
    views: int
    # 공고 심사 (0009)
    weight_note: str = ""
    review_reason: str | None = None
    reviewed_at: datetime | None = None


class ApplicationDateOut(Camel):
    """신청한 참여 날짜 하나 (application_dates)"""

    date: _Date
    start_time: str
    end_time: str


class ActivityDetailOut(ActivityOut):
    applied: bool = False
    applied_dates: list[ApplicationDateOut] = []  # 로그인한 청년이 신청한 날짜
    recorded_dates: list[_Date] = []  # 그중 기관이 이미 확인(승인·반려)한 날짜 — 빼거나 바꿀 수 없음


class PageOut(Camel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class OrgDashboardOut(Camel):
    total_value: float
    total_hours: float
    youth_count: int
    pending_count: int
    approval_rate: float
    active_activities: int


class PlatformStatsOut(Camel):
    youth_count: int
    org_count: int
    total_hours: float
    total_value: float


class ApplicationViewOut(Camel):
    """applications + activities. 화면 상태는 APPLIED / CANCELLED 두 가지 (APPROVED 는 APPLIED 로 표시)"""

    id: str
    activity_id: str
    user_id: str
    status: Literal["APPLIED", "CANCELLED"]
    created_at: datetime
    activity: ActivityOut
    dates: list[ApplicationDateOut] = []


class CertificateOut(Camel):
    """첨부한 1365 확인서 한 장 (파일 자체는 관리자만 GET /admin/participations/{id}/certificates/{fileId})"""

    id: str
    name: str


class ParticipationOut(Camel):
    """participations + 공고·기관 이름 + 사회적 가치 계산(제출 시점 스냅샷). 일시는 한국 시간 기준"""

    id: str
    user_id: str
    user_name: str
    activity_id: str | None
    org_id: str | None
    activity_title: str
    org_name: str
    category: str
    source: str
    date: _Date  # 필드 이름 date 가 타입 date 를 가리지 않도록 별칭 사용
    start_time: str
    end_time: str
    hours: float
    rate_snapshot: float
    weight_snapshot: float
    value_krw: float
    status: Literal["PENDING", "APPROVED", "REJECTED", "EXTERNAL_PENDING"]
    note: str = ""
    certificate_name: str | None = None
    certificates: list[CertificateOut] = []
    # 1365 확인서 기록 — 청년이 적은 활동 장소 (0012, 관리자가 검증하며 고칠 수 있음)
    place: str | None = None
    reject_reason: str | None = None
    submitted_at: datetime
    reviewed_at: datetime | None
    # 1365 확인서 기록 — 관리자가 승인하며 적은 활동 장소 · 확인 기관 (0011). verified_work 는 예전 승인분의 봉사 종류(새 승인은 비움)
    verified_work: str | None = None
    verified_place: str | None = None
    verified_org: str | None = None


class ResumeUserOut(Camel):
    name: str
    email: str
    school: str


class ResumeActivityOut(Camel):
    """이력서 제2면 활동 카드 한 장 = 한 공고의 승인 기록 묶음"""

    activity_id: str | None
    title: str
    category: str
    org_name: str
    org_type: str | None
    address: str
    description: str
    summary: str
    target_group: str
    tasks: str
    hours_per_session: float
    difficulty_reason: str | None
    sessions: int
    hours: float
    value: float
    rate: float
    weight: float
    first_date: date
    last_date: date
    last_approved_at: date | None
    verified_by: Literal["ORG", "GREENSTEP"] = "ORG"  # GREENSTEP = 1365 확인서를 GreenStep 관리자가 확인·승인


class ResumeRecordOut(Camel):
    """이력서 「04. 기관 승인 봉사활동 기록」 카드 한 장 = 기관 승인 기록 한 건 (한국 시간)"""

    participation_id: str
    activity_id: str | None = None  # 공고 정보(장소·기관 유형·업무)는 activities 의 같은 공고에서
    date: _Date
    start_time: str
    end_time: str
    activity_title: str
    org_name: str
    category: str
    hours: float
    rate: float = 0  # 제출 시점 단가 스냅샷
    weight: float
    value: float
    approved_at: _Date | None
    # 0011 — 1365 기록은 관리자가 적은 활동 장소 · 봉사 제목, 확인 주체 GREENSTEP
    place: str = ""
    work: str = ""
    verified_by: Literal["ORG", "GREENSTEP"] = "ORG"


class ResumeDocOut(Camel):
    """봉사 이력서 발급본. resume_documents.snapshot 에 이 JSON 그대로 저장 (발급 후 고정)"""

    confirm_no: str
    issued_at: datetime
    user: ResumeUserOut
    activities: list[ResumeActivityOut]
    total_hours: float
    total_value: float
    sessions: int  # 승인 기록 건수
    org_count: int
    weighted_share: float  # 가중치(>1.0) 적용 활동 시간 비중 0~1
    approval_rate: float  # 승인 / (승인 + 반려)
    rejected_count: int
    pending_count: int
    period_start: date
    period_end: date
    participation_ids: list[str]
    # 승인 기록 전체 (날짜순). 이 항목이 생기기 전 발급본에는 없음 → 빈 목록
    records: list[ResumeRecordOut] = Field(default_factory=list)
    # 「03. 수행 업무」 대표 활동 키 (청년이 발급할 때 고름, 최대 3개). 비었으면 화면이 승인 시간 상위 3개
    featured: list[str] = Field(default_factory=list)


class ResumeIssueIn(Camel):
    """봉사 이력서 발급 요청. featured = 대표 활동 키(공고 id, 공고 없는 기록은 "활동명|기관명")"""

    featured: list[str] = Field(default_factory=list, max_length=20)
    # 결제 1번(3,000원) = 발급 + 재발급 3번 무료. 무료 재발급이 남아 있으면 비워 둠, 없으면 필수
    payment_method: PayMethod | None = None


class ResumeQuotaOut(Camel):
    """봉사 이력서 무료 재발급 남은 횟수 (0이면 다음 발급은 결제)"""

    free_left: int
    price: int


ReportDesign = Literal["A", "B", "C"]


class MonthlyStatOut(Camel):
    month: int  # 1~12
    value: float
    hours: float
    records: int
    youth: int


class ActivityStatOut(Camel):
    activity_id: str | None
    title: str
    category: str
    value: float
    hours: float
    youth: int
    records: int = 0
    weight: float = 1.0  # 제출 시점 가중치 스냅샷 (활동 안에서 가장 높은 값)


class ReportSnapshotOut(Camel):
    """기관 연간 집계 (기관 승인 기록만, 봉사자 개인정보 없이 인원수만). 발행 시 esg_reports.snapshot 에 고정"""

    org_id: str
    org_name: str
    org_type: str = ""
    year: int
    total_value: float
    total_hours: float
    youth_count: int
    approved_count: int
    rejected_count: int
    pending_count: int = 0
    approval_rate: float
    activity_count: int
    weighted_share: float = 0  # 가중치(>1.0) 적용 기록의 시간 비중 0~1
    monthly: list[MonthlyStatOut]
    by_activity: list[ActivityStatOut]
    by_date: list["DailyStatOut"] = []  # 활동·날짜별 승인 기록 (예전 발행본에는 없음)
    generated_at: datetime


class DailyStatOut(Camel):
    """보고서 「청년 봉사 활동 내역」 한 줄 — 활동 · 활동일별 승인 기록 묶음 (청년 이름 없이 인원수만)"""

    date: _Date
    activity_id: str | None
    title: str
    category: str
    youth: int
    records: int
    hours: float
    value: float


class ReportSectionsOut(Camel):
    headline: str = ""  # 인사말 제목 (한 줄)
    greeting: str = ""  # 인사말
    signer: str = ""  # 기관장 서명 (직함 · 이름)
    intro: str = ""  # 기관 소개 — 기관이 직접 작성
    highlights: str = ""  # 주요 활동과 성과
    plan: str = ""  # 내년 계획 (줄마다 "시기 | 내용")


class ReportSectionsIn(Camel):
    """보낸 항목만 수정"""

    headline: str | None = Field(None, max_length=100)
    greeting: str | None = Field(None, max_length=2000)
    signer: str | None = Field(None, max_length=100)
    intro: str | None = Field(None, max_length=1000)
    highlights: str | None = Field(None, max_length=2000)
    plan: str | None = Field(None, max_length=2000)


class AiUsageOut(Camel):
    greeting: int
    intro: int


class CsrReportOut(Camel):
    """ESG 경영 보고서 (esg_reports). theme = 디자인 A/B/C"""

    id: str
    org_id: str
    year: int
    version: int
    theme: ReportDesign
    status: Literal["DRAFT", "PAID", "PUBLISHED"]
    revision: int = 0  # 발행 후 무료 수정 회차 (0~3). 3이면 다음 수정은 다시 결제
    sections: ReportSectionsOut
    ai_usage: AiUsageOut
    snapshot: ReportSnapshotOut | None
    confirm_no: str | None
    paid_at: datetime | None
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ReportCreateIn(Camel):
    year: int = Field(ge=2000, le=2100)


class ReportUpdateIn(Camel):
    theme: ReportDesign | None = None
    sections: ReportSectionsIn | None = None


class AiDraftIn(Camel):
    section: Literal["greeting", "intro"]
    memo: str = Field("", max_length=300)


class AiDraftOut(Camel):
    text: str
    report: CsrReportOut


class OrgProfileIn(Camel):
    """기관이 직접 고칠 수 있는 항목 (보낸 것만): 기관 소개(organization_profiles.intro) · 주소 · 공식 이메일.
    기관명 · 유형 · 사업자등록번호는 관리자만 수정"""

    intro: str | None = Field(None, max_length=1000)
    address: str | None = Field(None, min_length=1, max_length=255)
    contact_email: str | None = Field(None, pattern=r"^\S+@\S+\.\S+$", max_length=255)


class OrgMemberUpdateIn(Camel):
    """기관 직원 본인 정보 (users.name + org_members 개인정보)"""

    name: str = Field(min_length=1, max_length=100)
    phone: str = Field("", max_length=20)
    department: str = Field("", max_length=100)
    position: str = Field("", max_length=100)


class PasswordChangeIn(Camel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class WithdrawIn(Camel):
    password: str = Field(max_length=128)


class PayIn(Camel):
    """목업 결제 — 결제 수단만 받음 (실결제 없음)"""

    method: PayMethod


class VerifyResultOut(Camel):
    kind: Literal["CSR", "RESUME"]
    confirm_no: str
    title: str
    year: int
    total_value: float
    total_hours: float
    issued_at: datetime
    version: int | None = None


# ───────── 입력 ─────────

EMAIL = r"^\S+@\S+\.\S+$"
# 현재 거주 시·도 (app/domain.py REGION_CODE 의 키, 빈 값 허용)
RESIDENCE_REGION = r"^(|서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)$"


class LoginIn(Camel):
    email: str
    password: str


class UserProfileIn(Camel):
    """user_profiles"""

    school: str = Field("", max_length=200)
    residence_region: str = Field("", pattern=RESIDENCE_REGION)
    residence_city: str = Field("", max_length=50)
    marketing_consent: bool = False


class YouthSignupIn(Camel):
    """users + user_profiles"""

    email: str = Field(pattern=EMAIL, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=100)
    profile: UserProfileIn = UserProfileIn()


class AdminLoginIn(Camel):
    login_id: str = Field(max_length=255)
    password: str = Field(max_length=128)


class ManagerIn(Camel):
    """기관 직원 계정 → users + org_members (첫 가입자 OWNER, 이후 MANAGER)"""

    name: str = Field(min_length=1, max_length=100)
    email: str = Field(pattern=EMAIL, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    phone: str = Field(min_length=1, max_length=20)
    department: str = Field("", max_length=100)
    position: str = Field("", max_length=100)


class OrgKeyCheckIn(Camel):
    """기관 직원 가입 전 기관 코드 키 확인"""

    org_key: str = Field(min_length=1, max_length=20)


class OrgKeyCheckOut(Camel):
    org_name: str
    needs_intro: bool  # 기관 소개가 아직 없음 → 가입 화면에서 입력(필수, 첫 직원)


class OrgSignupIn(Camel):
    """기관 직원 가입 — 관리자가 기관을 등록하며 발급한 기관 코드 키 + 직원 개인정보. 기관 정보는 받지 않음"""

    org_key: str = Field(min_length=1, max_length=20)
    manager: ManagerIn
    intro: str = Field("", max_length=1000)  # 기관 소개 — 기관에 소개가 없을 때(첫 직원)만 필수·저장


class MeUpdateIn(Camel):
    name: str | None = Field(None, min_length=1, max_length=100)
    profile: UserProfileIn | None = None


class WeightFlagsIn(Camel):
    difficulty: bool = False
    shortage: bool = False
    vulnerable: bool = False


class ActivityDetailsIn(Camel):
    """activity_details. 가산 항목(weight_flags)은 기관의 '신청' — 관리자가 공고 승인 때 확정 (weight·weight_status 는 서버가 정함)"""

    summary: str = Field("", max_length=80)
    hours_per_session: float | None = Field(None, ge=0.5, le=12)  # 예전 클라이언트 — 하루 활동 시간이 있으면 그것으로 계산
    daily_start_time: str | None = Field(None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")  # 하루 활동 시간 (기관이 정함)
    daily_end_time: str | None = Field(None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    target_group: str = Field(min_length=1, max_length=100)
    tasks: str = Field(min_length=1, max_length=200)
    weight_flags: WeightFlagsIn = WeightFlagsIn()
    weight_note: str = Field("", max_length=500)  # 가산 항목 신청 사유


class ActivityIn(Camel):
    """activities (activity_id · organization_id · source_type · external_* · applicant_count · 일시는 서버가 정함)"""

    title: str = Field(min_length=1, max_length=255)
    description: str = ""
    category: Category
    region_code: str = Field(max_length=20)
    region_name: str = Field(max_length=100)
    address: str = Field("", max_length=255)
    recruit_start_date: date
    recruit_end_date: date
    activity_start_date: date
    activity_end_date: date
    capacity: int = Field(ge=1, le=500)
    status: Literal["DRAFT", "RECRUITING"]
    details: ActivityDetailsIn


class ActivityStatusIn(Camel):
    """기관이 바꿀 수 있는 상태. RECRUITING = 게시 요청(관리자 승인 전이면 PENDING 이 됨)"""

    status: Literal["DRAFT", "RECRUITING", "CLOSED", "CANCELLED"]


HHMM = r"^([01]\d|2[0-3]):[0-5]\d$"


class ParticipationIn(Camel):
    """활동 기록 제출 → participations + participation_details + record_attributions + social_value_calculations"""

    activity_id: str
    date: _Date
    start_time: str = Field(pattern=HHMM)
    end_time: str = Field(pattern=HHMM)
    note: str = Field("", max_length=500)


class RejectIn(Camel):
    reason: str = Field(max_length=500)


class ApplyIn(Camel):
    """활동 신청 · 신청 날짜 변경 — 활동 기간 안에서 참여할 날짜 여러 개"""

    dates: list[_Date] = Field(default_factory=list, max_length=366)


class ApplicantDayOut(Camel):
    """신청자 확인 창의 날짜 한 줄 — 신청한 날짜 + 그 날짜의 기록(있으면)"""

    date: _Date
    applied: bool  # 청년이 신청한 날짜 (False = 신청 날짜 밖에서 기관이 직접 남긴 기록)
    start_time: str | None  # 신청한 시간대
    end_time: str | None
    participation_id: str | None = None
    status: str | None = None  # 기록 상태 (APPROVED / REJECTED / PENDING), 없으면 미확인
    record_start: str | None = None  # 기관이 확인한 실제 시간
    record_end: str | None = None
    hours: float = 0
    reject_reason: str | None = None


class OrgApplicantOut(Camel):
    """기관 화면 「신청자 활동 확인」 한 줄 — 자기 기관 GreenStep 공고의 유효한 신청"""

    application_id: str
    activity_id: str
    activity_title: str
    category: str
    user_id: str
    user_name: str
    applied_at: datetime
    activity_start_date: date | None
    activity_end_date: date | None
    hours_per_session: float
    approved_count: int  # 이 신청으로 승인된 기록 수
    approved_hours: float
    rejected_count: int
    pending_count: int
    last_date: date | None  # 마지막 기록(반려 제외) 활동일
    daily_start_time: str | None = None  # 공고의 하루 활동 시간
    daily_end_time: str | None = None
    days: list[ApplicantDayOut] = []  # 신청 날짜 + 기록 (날짜순)


class OrgRecordIn(Camel):
    """기관이 신청자의 활동을 직접 확인 → 기록 생성과 동시에 승인(APPROVED) 또는 반려(REJECTED, 사유 필수)"""

    date: _Date
    start_time: str = Field(pattern=HHMM)
    end_time: str = Field(pattern=HHMM)
    approve: bool
    reason: str = Field("", max_length=500)
    force: bool = False  # 임의 처리 — 아직 오지 않은 날짜도 승인·반려 (활동 기간 안)


# ───────── 관리자 ─────────


class AdminOverviewOut(Camel):
    youth_count: int
    org_count: int
    member_count: int
    pending_activities: int  # 공고 승인 대기
    pending_external: int  # 1365 확인서 검증 대기
    total_hours: float
    total_value: float
    payment_count: int
    payment_total: int


class AdminYouthRowOut(Camel):
    user: UserOut
    approved_hours: float
    approved_value: float
    record_count: int
    pending_external: int
    resume_count: int


class AdminResumeRowOut(Camel):
    confirm_no: str
    issued_at: datetime
    total_hours: float
    total_value: float


class AdminPaymentOut(Camel):
    id: str
    kind: Literal["RESUME", "REPORT"]
    amount_krw: int
    method: str
    paid_at: datetime


class AdminYouthDetailOut(Camel):
    user: UserOut
    applications: list[ApplicationViewOut]
    participations: list[ParticipationOut]
    resumes: list[AdminResumeRowOut]
    saved_count: int
    payments: list[AdminPaymentOut]


class AdminOrgRowOut(Camel):
    org: OrganizationOut
    key_code: str | None
    member_count: int
    activity_count: int
    pending_activities: int
    report_count: int


class AdminMemberRowOut(Camel):
    """관리자 「기관 직원 목록」 한 줄 — 직원 개인정보 + 소속 기관명"""

    member: OrgMemberOut
    org_name: str


class AdminOrgDetailOut(Camel):
    org: OrganizationOut
    key_code: str | None
    key_issued_at: datetime | None
    key_used_at: datetime | None
    members: list[OrgMemberOut]
    activities: list[ActivityOut]
    reports: list[CsrReportOut]


class AdminOrgIn(Camel):
    """관리자가 등록·수정하는 기관 정보 (organizations + 수정 때 organization_profiles.intro)"""

    name: str = Field(min_length=1, max_length=200)
    organization_type: OrgType
    business_no: str = Field(max_length=12)
    address: str = Field(min_length=1, max_length=255)
    contact_email: str = Field(pattern=EMAIL, max_length=255)
    intro: str | None = Field(None, max_length=1000)  # 등록 때는 받지 않음(첫 직원이 가입할 때 입력), 수정 때만
    verification_status: Literal["APPROVED", "REJECTED"] = "APPROVED"  # REJECTED = 이용 중지


class ActivityReviewIn(Camel):
    approve: bool
    flags: WeightFlagsIn = WeightFlagsIn()  # 승인 때 확정할 가산 항목
    reason: str = Field("", max_length=500)


class RecordReviewIn(Camel):
    """1365 확인서 검증. 승인할 때 관리자가 확인서를 보고 청년이 제출한 정보(봉사 제목 · 활동 분야 · 수요처 · 활동일 · 시간)를
    고칠 수 있고, 활동 장소 · 확인 기관을 직접 적음 (이력서에 표시). 비워 둔 제출 정보는 청년이 쓴 값 그대로"""

    approve: bool
    reason: str = Field("", max_length=500)
    title: str | None = Field(None, max_length=255)
    category: Category | None = None
    org_name: str | None = Field(None, max_length=200)
    date: _Date | None = None
    start_time: str | None = Field(None, pattern=HHMM)
    end_time: str | None = Field(None, pattern=HHMM)
    place: str = Field("", max_length=255)  # 활동 장소 — 청년이 적은 값이 기본, 관리자가 고칠 수 있음
    org: str = Field("", max_length=200)


class NoticeOut(Camel):
    id: str
    title: str
    body: str
    date: _Date
    pinned: bool


class NoticeIn(Camel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field("", max_length=5000)
    date: _Date
    pinned: bool = False


FaqCategory = Literal["청년", "기관", "사회적 가치", "기타"]


class FaqOut(Camel):
    id: str
    category: FaqCategory
    q: str
    a: str
    sort_order: int = 0


class FaqIn(Camel):
    category: FaqCategory
    q: str = Field(min_length=1, max_length=300)
    a: str = Field("", max_length=3000)
    sort_order: int = Field(0, ge=0, le=9999)


class AdminYouthIn(Camel):
    """관리자가 청년 회원 정보 수정 (new_password 를 보내면 비밀번호도 바꿈)"""

    name: str = Field(min_length=1, max_length=100)
    email: str = Field(pattern=EMAIL, max_length=255)
    school: str = Field("", max_length=200)
    residence_region: str = Field("", pattern=RESIDENCE_REGION)
    residence_city: str = Field("", max_length=50)
    new_password: str = Field("", max_length=128)


class AdminMemberIn(Camel):
    """관리자가 기관 직원 정보 수정"""

    name: str = Field(min_length=1, max_length=100)
    email: str = Field(pattern=EMAIL, max_length=255)
    phone: str = Field("", max_length=20)
    department: str = Field("", max_length=100)
    position: str = Field("", max_length=100)
    role: Literal["OWNER", "MANAGER"] = "MANAGER"
    new_password: str = Field("", max_length=128)


class UserStatusIn(Camel):
    status: Literal["ACTIVE", "SUSPENDED"]


ReportSnapshotOut.model_rebuild()
