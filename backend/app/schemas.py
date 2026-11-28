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
ActivityStatus = Literal["DRAFT", "RECRUITING", "CLOSED", "CANCELLED"]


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
    target_field: str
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


class SessionOut(Camel):
    role: Literal["YOUTH", "ORG"]
    access_token: str
    user: UserOut | None = None
    member: OrgMemberOut | None = None
    org: OrganizationOut | None = None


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
    target_group: str
    tasks: str
    individual_support: bool
    difficulty_reason: str | None
    weight: float
    weight_status: str
    weight_flags: WeightFlags
    views: int


class ActivityDetailOut(ActivityOut):
    applied: bool = False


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
    reject_reason: str | None = None
    submitted_at: datetime
    reviewed_at: datetime | None


class ResumeUserOut(Camel):
    name: str
    email: str
    school: str
    target_field: str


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
    generated_at: datetime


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
    """organization_profiles — 기관이 직접 고칠 수 있는 항목 (기관 소개)"""

    intro: str = Field(max_length=1000)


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


class LoginIn(Camel):
    email: str
    password: str


class UserProfileIn(Camel):
    """user_profiles"""

    school: str = Field("", max_length=200)
    target_field: str = Field("", max_length=50)
    marketing_consent: bool = False


class YouthSignupIn(Camel):
    """users + user_profiles"""

    email: str = Field(pattern=EMAIL, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=100)
    profile: UserProfileIn = UserProfileIn()


class OrganizationIn(Camel):
    """organizations (organization_id · verification_status · created_at 은 서버가 정함)"""

    name: str = Field(min_length=1, max_length=200)
    organization_type: OrgType
    address: str = Field(min_length=1, max_length=255)
    contact_email: str = Field(pattern=EMAIL, max_length=255)
    business_no: str = Field(max_length=12)
    business_api_key: str = Field(min_length=1, max_length=20)  # GreenStep 이 발급한 기관 코드 키


class ManagerIn(Camel):
    """기관 담당자 계정 → users + org_members(role=OWNER)"""

    name: str = Field(min_length=1, max_length=100)
    email: str = Field(pattern=EMAIL, max_length=255)
    password: str = Field(min_length=8, max_length=128)


class OrgSignupIn(Camel):
    """기관 소개(organization_profiles.intro)는 가입 때 받지 않음 — 빈 값으로 생성"""

    organization: OrganizationIn
    manager: ManagerIn


class MeUpdateIn(Camel):
    name: str | None = Field(None, min_length=1, max_length=100)
    profile: UserProfileIn | None = None


class ActivityDetailsIn(Camel):
    """activity_details (weight·weight_status·difficulty_reason·view_count 는 서버가 정함)"""

    summary: str = Field("", max_length=80)
    hours_per_session: float = Field(ge=0.5, le=12)
    target_group: str = Field(min_length=1, max_length=100)
    tasks: str = Field(min_length=1, max_length=200)
    individual_support: bool = False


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
    status: ActivityStatus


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


class OrgRecordIn(Camel):
    """기관이 신청자의 활동을 직접 확인 → 기록 생성과 동시에 승인(APPROVED) 또는 반려(REJECTED, 사유 필수)"""

    date: _Date
    start_time: str = Field(pattern=HHMM)
    end_time: str = Field(pattern=HHMM)
    approve: bool
    reason: str = Field("", max_length=500)
