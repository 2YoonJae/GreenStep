"""SQLAlchemy 모델. 테이블 정의의 기준은 alembic/versions/0001_initial_schema.sql 입니다.
여기에는 API·시드가 읽고 쓰는 테이블만 매핑합니다."""
import uuid
from datetime import date, datetime, time
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text, Time, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def _pk() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid())


def _now() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


# ───────── 노션 테이블 ─────────


class User(Base):
    __tablename__ = "users"
    user_id: Mapped[uuid.UUID] = _pk()
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(100))
    account_status: Mapped[str] = mapped_column(String(20), server_default="ACTIVE")
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()

    profile: Mapped["UserProfile | None"] = relationship(back_populates="user", uselist=False, lazy="joined")


class Organization(Base):
    __tablename__ = "organizations"
    organization_id: Mapped[uuid.UUID] = _pk()
    name: Mapped[str] = mapped_column(String(200))
    organization_type: Mapped[str] = mapped_column(String(50))
    verification_status: Mapped[str] = mapped_column(String(20), server_default="PENDING")
    address: Mapped[str] = mapped_column(String(255))
    contact_email: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = _now()
    business_no: Mapped[str] = mapped_column(String(10), unique=True)
    business_api_key: Mapped[str | None] = mapped_column(String(20), unique=True)  # 가입에 쓴 기관 코드 키 (0004)

    profile: Mapped["OrganizationProfile | None"] = relationship(back_populates="organization", uselist=False, lazy="joined")


class OrganizationKey(Base):
    """기관 코드 키 (0004). 관리자가 기관 정보를 등록하며 발급 → 키 1개 = 기관 1곳, 그 기관 직원 여러 명이 이 키로 가입 (0009)
    used_at = 처음 가입에 쓰인 시각"""

    __tablename__ = "organization_keys"
    key_code: Mapped[str] = mapped_column(String(20), primary_key=True)
    organization_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("organizations.organization_id"), unique=True)
    issued_at: Mapped[datetime] = _now()
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class OrgMember(Base):
    __tablename__ = "org_members"
    member_id: Mapped[uuid.UUID] = _pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id"))
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.organization_id"))
    role: Mapped[str] = mapped_column(String(30), server_default="MANAGER")
    membership_status: Mapped[str] = mapped_column(String(20), server_default="PENDING")
    joined_at: Mapped[datetime] = _now()
    # 기관 직원 개인정보 (0009) — 가입 때 입력
    phone: Mapped[str] = mapped_column(String(20), server_default="")
    department: Mapped[str] = mapped_column(String(100), server_default="")
    position: Mapped[str] = mapped_column(String(100), server_default="")

    user: Mapped[User] = relationship(lazy="joined")
    organization: Mapped[Organization] = relationship(lazy="joined")


class Activity(Base):
    __tablename__ = "activities"
    activity_id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("organizations.organization_id"))
    source_type: Mapped[str] = mapped_column(String(20), server_default="GREENSTEP")
    external_activity_id: Mapped[str | None] = mapped_column(String(100))
    external_url: Mapped[str | None] = mapped_column(Text)
    external_org_name: Mapped[str | None] = mapped_column(String(200))
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text, server_default="")
    category: Mapped[str] = mapped_column(String(100))
    source_category: Mapped[str | None] = mapped_column(String(100))
    region_code: Mapped[str | None] = mapped_column(String(20))
    region_name: Mapped[str | None] = mapped_column(String(100))
    address: Mapped[str | None] = mapped_column(String(255))
    recruit_start_date: Mapped[date | None] = mapped_column(Date)
    recruit_end_date: Mapped[date | None] = mapped_column(Date)
    activity_start_date: Mapped[date | None] = mapped_column(Date)
    activity_end_date: Mapped[date | None] = mapped_column(Date)
    capacity: Mapped[int | None] = mapped_column(Integer)
    applicant_count: Mapped[int] = mapped_column(Integer, server_default="0")
    status: Mapped[str] = mapped_column(String(20), server_default="DRAFT")
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()

    organization: Mapped[Organization | None] = relationship(lazy="joined")
    details: Mapped["ActivityDetail | None"] = relationship(back_populates="activity", uselist=False, lazy="joined", cascade="all, delete-orphan")


class Application(Base):
    __tablename__ = "applications"
    application_id: Mapped[uuid.UUID] = _pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id"))
    activity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("activities.activity_id"))
    status: Mapped[str] = mapped_column(String(20), server_default="APPLIED")
    applied_at: Mapped[datetime] = _now()
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    activity: Mapped[Activity] = relationship(lazy="joined")
    dates: Mapped[list["ApplicationDate"]] = relationship(
        lazy="selectin", cascade="all, delete-orphan", order_by="ApplicationDate.activity_date",
    )


class ApplicationDate(Base):
    """신청한 참여 날짜 (0015) — 신청 1건에 날짜 여러 개. 시간은 신청 시점 공고 하루 활동 시간 복사본"""

    __tablename__ = "application_dates"
    application_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("applications.application_id", ondelete="CASCADE"), primary_key=True)
    activity_date: Mapped[date] = mapped_column(Date, primary_key=True)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)
    created_at: Mapped[datetime] = _now()


class Participation(Base):
    """봉사활동 실적 — 이력서·보고서·통계의 원천. 집계에는 status=APPROVED 만 반영"""

    __tablename__ = "participations"
    participation_id: Mapped[uuid.UUID] = _pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id"))
    activity_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("activities.activity_id"))
    application_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("applications.application_id"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    approved_minutes: Mapped[int | None] = mapped_column(Integer)
    record_source: Mapped[str] = mapped_column(String(30), server_default="GREENSTEP")
    status: Mapped[str] = mapped_column(String(20), server_default="DRAFT")
    verification_method: Mapped[str | None] = mapped_column(String(30))
    verification_status: Mapped[str] = mapped_column(String(20), server_default="PENDING")
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    activity: Mapped[Activity | None] = relationship(lazy="joined")
    details: Mapped["ParticipationDetail | None"] = relationship(back_populates="participation", uselist=False, lazy="joined", cascade="all, delete-orphan")
    user: Mapped[User] = relationship(lazy="joined")


class ParticipationDetail(Base):
    """활동 기록 확장 (0006) — 제출 메모 · 제출/처리 일시 · 처리 담당자 · 반려 사유"""

    __tablename__ = "participation_details"
    participation_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("participations.participation_id"), primary_key=True)
    note: Mapped[str] = mapped_column(String(500), server_default="")
    submitted_at: Mapped[datetime] = _now()
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.user_id"))
    reject_reason: Mapped[str | None] = mapped_column(String(500))
    # 1365 활동확인서 기록 (0008) — 우리 공고가 없는 외부 활동의 정보. GreenStep 기록은 NULL
    external_title: Mapped[str | None] = mapped_column(String(255))
    external_org_name: Mapped[str | None] = mapped_column(String(200))
    external_category: Mapped[str | None] = mapped_column(String(100))
    certificate_name: Mapped[str | None] = mapped_column(String(255))
    external_place: Mapped[str | None] = mapped_column(String(255))  # 청년이 적은 활동 장소 (0012)
    # 관리자가 1365 확인서를 승인하며 직접 적는 정보 (0011) → 봉사 이력서 카드에 표시
    verified_work: Mapped[str | None] = mapped_column(String(200))
    verified_place: Mapped[str | None] = mapped_column(String(255))
    verified_org: Mapped[str | None] = mapped_column(String(200))

    participation: Mapped[Participation] = relationship(back_populates="details")


class EvidenceDocument(Base):
    """실적 증빙서류. 파일은 비공개 저장소(UPLOAD_DIR)에 두고 경로만 저장 — 공개 URL 없음"""

    __tablename__ = "evidence_documents"
    document_id: Mapped[uuid.UUID] = _pk()
    participation_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("participations.participation_id"))
    document_type: Mapped[str] = mapped_column(String(50))
    private_storage_key: Mapped[str] = mapped_column(Text)
    original_name: Mapped[str | None] = mapped_column(String(255))  # 화면 표시용 원래 파일명 (0012)
    uploaded_at: Mapped[datetime] = _now()


class VerificationLog(Base):
    __tablename__ = "verification_logs"
    verification_id: Mapped[uuid.UUID] = _pk()
    participation_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("participations.participation_id"))
    verifier_type: Mapped[str] = mapped_column(String(30))
    result: Mapped[str] = mapped_column(String(30))
    verified_at: Mapped[datetime] = _now()


class RecordAttribution(Base):
    __tablename__ = "record_attributions"
    attribution_id: Mapped[uuid.UUID] = _pk()
    participation_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("participations.participation_id"))
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.organization_id"))
    attribution_status: Mapped[str] = mapped_column(String(20), server_default="PENDING")
    attribution_basis: Mapped[str | None] = mapped_column(String(50))
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ValuationRule(Base):
    __tablename__ = "valuation_rules"
    rule_id: Mapped[uuid.UUID] = _pk()
    version: Mapped[str] = mapped_column(String(30), unique=True)
    maximum_weight: Mapped[Decimal] = mapped_column(Numeric(4, 2))


class SocialValueCalculation(Base):
    """단가·가중치는 기록 제출 시점 스냅샷"""

    __tablename__ = "social_value_calculations"
    calculation_id: Mapped[uuid.UUID] = _pk()
    participation_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("participations.participation_id"))
    rule_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("valuation_rules.rule_id"))
    hourly_rate_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    weight_snapshot: Mapped[Decimal] = mapped_column(Numeric(4, 2))
    estimated_value_krw: Mapped[Decimal] = mapped_column(Numeric(15, 2))
    calculated_at: Mapped[datetime] = _now()


class EsgReport(Base):
    """ESG 경영 보고서 (0007). snapshot = 발행 시점 집계(API ReportSnapshot JSON 그대로)"""

    __tablename__ = "esg_reports"
    report_id: Mapped[uuid.UUID] = _pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.organization_id"))
    year: Mapped[int] = mapped_column(Integer)
    version: Mapped[int] = mapped_column(Integer)
    design: Mapped[str] = mapped_column(String(1), server_default="A")
    status: Mapped[str] = mapped_column(String(20), server_default="DRAFT")
    headline: Mapped[str] = mapped_column(String(100), server_default="")
    greeting: Mapped[str] = mapped_column(Text, server_default="")
    signer: Mapped[str] = mapped_column(String(100), server_default="")
    intro: Mapped[str] = mapped_column(Text, server_default="")
    highlights: Mapped[str] = mapped_column(Text, server_default="")
    plan: Mapped[str] = mapped_column(Text, server_default="")
    ai_usage_greeting: Mapped[int] = mapped_column(Integer, server_default="0")
    ai_usage_intro: Mapped[int] = mapped_column(Integer, server_default="0")
    snapshot: Mapped[dict | None] = mapped_column(JSONB)
    revision: Mapped[int] = mapped_column(Integer, server_default="0")  # 발행 후 무료 수정 회차 0~3 (0009)
    confirm_no: Mapped[str | None] = mapped_column(String(20), unique=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()

    organization: Mapped[Organization] = relationship(lazy="joined")


class ResumeDocument(Base):
    """봉사 이력서 발급본 (0005). snapshot = 발급 시점 이력서 내용(API ResumeDoc JSON 그대로)"""

    __tablename__ = "resume_documents"
    resume_id: Mapped[uuid.UUID] = _pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id"))
    confirm_no: Mapped[str] = mapped_column(String(20), unique=True)
    total_minutes: Mapped[int] = mapped_column(Integer)
    total_value_krw: Mapped[Decimal] = mapped_column(Numeric(15, 2))
    snapshot: Mapped[dict] = mapped_column(JSONB)
    issued_at: Mapped[datetime] = _now()


# ───────── 확장 테이블 (1:1) ─────────


class UserProfile(Base):
    __tablename__ = "user_profiles"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id"), primary_key=True)
    school: Mapped[str] = mapped_column(String(200), server_default="")
    target_field: Mapped[str] = mapped_column(String(50), server_default="")  # 희망 분야 — 2026-12-02 화면·API 에서 뺌(컬럼만 남음)
    residence_region: Mapped[str] = mapped_column(String(10), server_default="")  # 현재 거주 시·도 (0014)
    residence_city: Mapped[str] = mapped_column(String(50), server_default="")  # 현재 거주 시·군·구
    marketing_consent: Mapped[bool] = mapped_column(Boolean, server_default="false")
    updated_at: Mapped[datetime] = _now()

    user: Mapped[User] = relationship(back_populates="profile")


class OrganizationProfile(Base):
    __tablename__ = "organization_profiles"
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.organization_id"), primary_key=True)
    intro: Mapped[str] = mapped_column(Text, server_default="")
    weight_shortage: Mapped[bool] = mapped_column(Boolean, server_default="false")
    weight_difficulty: Mapped[bool] = mapped_column(Boolean, server_default="false")
    weight_vulnerable: Mapped[bool] = mapped_column(Boolean, server_default="false")

    organization: Mapped[Organization] = relationship(back_populates="profile")


class ActivityDetail(Base):
    __tablename__ = "activity_details"
    activity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("activities.activity_id"), primary_key=True)
    summary: Mapped[str] = mapped_column(String(80), server_default="")
    hours_per_session: Mapped[Decimal] = mapped_column(Numeric(3, 1))
    # 기관이 정한 하루 활동 시간 (0015) — 1365 수집 공고는 NULL
    daily_start_time: Mapped[time | None] = mapped_column(Time)
    daily_end_time: Mapped[time | None] = mapped_column(Time)
    target_group: Mapped[str] = mapped_column(String(100), server_default="")
    tasks: Mapped[str] = mapped_column(String(200), server_default="")
    individual_support: Mapped[bool] = mapped_column(Boolean, server_default="false")
    difficulty_reason: Mapped[str | None] = mapped_column(Text)
    weight: Mapped[Decimal] = mapped_column(Numeric(2, 1), server_default="1.0")
    weight_status: Mapped[str] = mapped_column(String(20), server_default="NONE")
    weight_difficulty: Mapped[bool] = mapped_column(Boolean, server_default="false")
    weight_shortage: Mapped[bool] = mapped_column(Boolean, server_default="false")
    weight_vulnerable: Mapped[bool] = mapped_column(Boolean, server_default="false")
    view_count: Mapped[int] = mapped_column(Integer, server_default="0")
    # 공고 심사 (0009) — 기관이 쓴 가산 항목 신청 사유 · 관리자 반려 사유 · 처리 일시
    weight_note: Mapped[str] = mapped_column(Text, server_default="")
    review_reason: Mapped[str | None] = mapped_column(String(500))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    activity: Mapped[Activity] = relationship(back_populates="details")


# ───────── 관리자 · 관심 활동 · 결제 (0009) ─────────


class AdminAccount(Base):
    """이 표에 있는 users 행 = 관리자. 로그인 아이디는 users.email 값(예: admin)"""

    __tablename__ = "admin_accounts"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id"), primary_key=True)
    created_at: Mapped[datetime] = _now()

    user: Mapped[User] = relationship(lazy="joined")


class SavedActivity(Base):
    __tablename__ = "saved_activities"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id"), primary_key=True)
    activity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("activities.activity_id"), primary_key=True)
    created_at: Mapped[datetime] = _now()


class Notice(Base):
    """공지사항 (0011) — 관리자가 추가·수정·삭제"""

    __tablename__ = "notices"
    notice_id: Mapped[uuid.UUID] = _pk()
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, server_default="")
    pinned: Mapped[bool] = mapped_column(Boolean, server_default="false")
    notice_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()


class Faq(Base):
    """자주 묻는 질문 (0011) — 관리자가 추가·수정·삭제"""

    __tablename__ = "faqs"
    faq_id: Mapped[uuid.UUID] = _pk()
    category: Mapped[str] = mapped_column(String(20))
    question: Mapped[str] = mapped_column(String(300))
    answer: Mapped[str] = mapped_column(Text, server_default="")
    sort_order: Mapped[int] = mapped_column(Integer, server_default="0")
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()


class Payment(Base):
    """결제 내역 — 목업 결제(실결제 없음). kind RESUME 3,000원 / REPORT 10,000원"""

    __tablename__ = "payments"
    payment_id: Mapped[uuid.UUID] = _pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.user_id"))
    organization_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("organizations.organization_id"))
    kind: Mapped[str] = mapped_column(String(20))
    target_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    amount_krw: Mapped[int] = mapped_column(Integer)
    method: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), server_default="PAID")
    paid_at: Mapped[datetime] = _now()
