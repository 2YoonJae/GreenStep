"""기관 API (/api/v1/org) — 기관 정보·직원 정보, 공고(activities + activity_details) 등록·수정, 활동 기록 승인·반려, 대시보드

봉사 활동 확인 흐름 (웹 화면 기준, 2026-11-29 사용자 지시)
- 청년은 GreenStep 공고에 신청만 하고 기록을 따로 내지 않음
- 기관 담당자가 「신청자 활동 확인」에서 신청자별로 활동일·시간을 적고 승인 또는 반려 (POST /org/applications/{id}/records)
- 승인된 기록은 곧바로 청년 기록·봉사 이력서 발급 대상·기관 집계에 반영
- 관리자도 같은 처리를 할 수 있음 (routers/admin.py — 아래 공통 함수 사용)

공고 심사 (0009)
- 기관이 게시를 요청하면 PENDING(관리자 승인 대기). 관리자가 승인하면 RECRUITING 으로 공개, 반려하면 REJECTED(사유)
- 가산 항목(직무 난이도 · 모집 부족 · 취약 지역)은 기관이 '신청'하고 사유를 적음 → 관리자가 승인 때 확정, 그 전엔 가중치 1.0
- 승인된(모집 중) 공고는 내용을 고쳐도 다시 심사하지 않지만 가산 항목은 바꿀 수 없음
"""
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app import models as m
from app import schemas as s
from app.db import get_db
from app.deps import OrgContext, activity_out, member_out, org_out, own_activity, parse_uuid, require_org, require_org_any
from app.domain import REGION_CODE, judge_difficulty
from app.records import kst, latest_calcs, minutes, new_participation, participation_out, participations_out

router = APIRouter(prefix="/org")


@router.get("/me", response_model=s.OrganizationOut)
def me(ctx: OrgContext = Depends(require_org_any)):
    return org_out(ctx.org)


@router.patch("/me", response_model=s.OrganizationOut)
def update_profile(body: s.OrgProfileIn, ctx: OrgContext = Depends(require_org_any), db: Session = Depends(get_db)):
    """기관 소개(새 ESG 경영 보고서의 기관 소개로 쓰임) · 주소 · 공식 이메일. 기관명·유형·사업자번호는 관리자만"""
    org = ctx.org
    if body.intro is not None:
        if org.profile is None:
            org.profile = m.OrganizationProfile(intro="")
        org.profile.intro = body.intro.strip()
    if body.address is not None:
        org.address = body.address.strip()
    if body.contact_email is not None:
        org.contact_email = body.contact_email.strip().lower()
    db.commit()
    db.refresh(org)
    return org_out(org)


@router.patch("/me/member", response_model=s.OrgMemberOut)
def update_member(body: s.OrgMemberUpdateIn, ctx: OrgContext = Depends(require_org_any), db: Session = Depends(get_db)):
    """기관 직원 본인 정보 (이름 · 연락처 · 부서 · 직책)"""
    mb = ctx.member
    mb.user.name = body.name.strip()
    mb.phone = body.phone.strip()
    mb.department = body.department.strip()
    mb.position = body.position.strip()
    db.commit()
    db.refresh(mb)
    return member_out(mb)


# ───────── 공고 ─────────


def _validate(body: s.ActivityIn) -> None:
    if body.region_code not in REGION_CODE.values():
        raise HTTPException(400, "시·도를 선택해 주세요.")
    if not body.region_name.strip():
        raise HTTPException(400, "지역명을 입력해 주세요.")
    if body.recruit_start_date > body.recruit_end_date:
        raise HTTPException(400, "모집 시작일은 모집 마감일 이전이어야 합니다.")
    if body.activity_start_date > body.activity_end_date:
        raise HTTPException(400, "활동 기간을 확인해 주세요.")
    if body.recruit_end_date > body.activity_end_date:
        raise HTTPException(400, "모집 마감일은 활동 종료일 이전이어야 합니다.")
    f = body.details.weight_flags
    if (f.difficulty or f.shortage or f.vulnerable) and not body.details.weight_note.strip():
        raise HTTPException(400, "가산 항목을 신청하려면 신청 사유를 입력해 주세요.")


def _apply(a: m.Activity, body: s.ActivityIn, status: str) -> None:
    """activities 컬럼 + activity_details 컬럼에 입력값 반영. 가산 항목은 '신청'만 (모집 중 공고는 바꾸지 않음)"""
    a.title = body.title.strip()
    a.description = body.description.strip()
    a.category = body.category
    a.region_code = body.region_code
    a.region_name = body.region_name.strip()
    a.address = body.address.strip()
    a.recruit_start_date = body.recruit_start_date
    a.recruit_end_date = body.recruit_end_date
    a.activity_start_date = body.activity_start_date
    a.activity_end_date = body.activity_end_date
    a.capacity = body.capacity
    approved = a.status == "RECRUITING"
    a.status = status

    d = a.details or m.ActivityDetail()
    a.details = d
    i = body.details
    d.summary = i.summary.strip()
    d.hours_per_session = Decimal(str(i.hours_per_session))
    d.target_group = i.target_group.strip()
    d.tasks = i.tasks.strip()
    d.individual_support = i.individual_support
    d.difficulty_reason = judge_difficulty(d.target_group, d.tasks, d.individual_support).reason  # 자동 분류 (참고용)
    if approved:
        return  # 관리자가 확정한 가중치 유지
    f = i.weight_flags
    d.weight_difficulty, d.weight_shortage, d.weight_vulnerable = f.difficulty, f.shortage, f.vulnerable
    d.weight_note = i.weight_note.strip()
    d.weight_status = "CANDIDATE" if (f.difficulty or f.shortage or f.vulnerable) else "NONE"
    d.weight = Decimal("1.0")  # 관리자 승인 전
    if status == "PENDING":
        d.review_reason = None


def _requested(current: str | None, wanted: str) -> str:
    """기관이 요청한 상태 → 실제 상태. 게시(RECRUITING) 요청은 이미 승인된 공고가 아니면 관리자 승인 대기(PENDING)"""
    if wanted == "RECRUITING" and current != "RECRUITING":
        return "PENDING"
    return wanted


@router.get("/activities", response_model=list[s.ActivityOut])
def list_activities(ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(m.Activity).where(m.Activity.organization_id == ctx.org.organization_id).order_by(m.Activity.updated_at.desc())
    ).unique()
    return [activity_out(a) for a in rows]


@router.get("/activities/{activity_id}", response_model=s.ActivityOut)
def get_activity(activity_id: str, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    return activity_out(own_activity(db, ctx, activity_id))


@router.post("/activities", response_model=s.ActivityOut, status_code=201)
def create_activity(body: s.ActivityIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    _validate(body)
    a = m.Activity(organization_id=ctx.org.organization_id, source_type="GREENSTEP", applicant_count=0)
    _apply(a, body, _requested(None, body.status))
    db.add(a)
    db.commit()
    db.refresh(a)
    return activity_out(a)


@router.put("/activities/{activity_id}", response_model=s.ActivityOut)
def update_activity(activity_id: str, body: s.ActivityIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    a = own_activity(db, ctx, activity_id)
    if a.status in ("CLOSED", "CANCELLED"):
        raise HTTPException(400, "마감·취소된 활동은 수정할 수 없습니다.")
    _validate(body)
    if body.capacity < a.applicant_count:
        raise HTTPException(400, f"이미 {a.applicant_count}명이 신청했습니다. 정원을 그보다 적게 줄일 수 없습니다.")
    if body.status == "DRAFT" and a.status == "RECRUITING" and a.applicant_count > 0:
        raise HTTPException(400, "신청자가 있는 공고는 임시저장으로 내릴 수 없습니다.")
    _apply(a, body, _requested(a.status, body.status))
    db.commit()
    db.refresh(a)
    return activity_out(a)


ORG_STATUS_MOVES = {
    "DRAFT": {"DRAFT", "PENDING"},
    "REJECTED": {"DRAFT", "PENDING"},
    "PENDING": {"DRAFT", "PENDING"},
    "RECRUITING": {"DRAFT", "RECRUITING", "CLOSED", "CANCELLED"},
}


@router.patch("/activities/{activity_id}/status", response_model=s.ActivityOut)
def set_status(activity_id: str, body: s.ActivityStatusIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    a = own_activity(db, ctx, activity_id)
    target = _requested(a.status, body.status)
    if target not in ORG_STATUS_MOVES.get(a.status, set()):
        raise HTTPException(400, "지금 상태에서는 바꿀 수 없습니다.")
    if target == "DRAFT" and a.applicant_count > 0:
        raise HTTPException(400, "신청자가 있는 공고는 임시저장으로 내릴 수 없습니다.")
    if target == "DRAFT" and a.status == "RECRUITING" and a.details:
        # 다시 게시하면 심사를 다시 받음 (확정 가중치는 신청 상태로 되돌림)
        a.details.weight = Decimal("1.0")
        if a.details.weight_status == "CONFIRMED":
            a.details.weight_status = "CANDIDATE"
    if target == "PENDING" and a.details:
        a.details.review_reason = None
    a.status = target
    db.commit()
    db.refresh(a)
    return activity_out(a)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: str, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)) -> None:
    a = own_activity(db, ctx, activity_id)
    if a.status not in ("DRAFT", "PENDING", "REJECTED"):
        raise HTTPException(400, "게시 전(임시저장·승인 대기·반려) 공고만 삭제할 수 있습니다. 게시된 활동은 마감 처리해 주세요.")
    db.delete(a)
    db.commit()


# ───────── 활동 기록 승인 · 반려 (기관 · 관리자 공통) ─────────


def lock_record(db: Session, participation_id: str) -> m.Participation:
    """같은 기록을 두 사람이 동시에 처리하지 않도록 행 잠금"""
    p = db.scalars(
        select(m.Participation)
        .where(m.Participation.participation_id == parse_uuid(participation_id))
        .with_for_update(of=m.Participation)
    ).unique().first()
    if p is None:
        raise HTTPException(404, "기록을 찾을 수 없습니다.")
    if p.status != "PENDING":
        raise HTTPException(400, "승인 대기 중인 기록만 처리할 수 있습니다.")
    return p


def decide(
    db: Session, p: m.Participation, approve: bool, reviewer: uuid.UUID, verifier: str, reason: str | None = None,
    org_id: uuid.UUID | None = None,
) -> s.ParticipationOut:
    """participations 상태 + participation_details(처리 일시·담당자·사유) + verification_logs + record_attributions(기관 공고 기록만)"""
    now = datetime.now(timezone.utc)
    if approve:
        p.status = "APPROVED"
        p.approved_minutes = minutes(p)  # 0.5시간 단위로 내린 기록 시간 그대로 승인
        p.verification_status = "VERIFIED"
        p.approved_at = now
    else:
        p.status = "REJECTED"
        p.verification_status = "FAILED"
    if p.record_source == "GREENSTEP":
        p.verification_method = "ORG_APPROVAL"
    d = p.details or m.ParticipationDetail(submitted_at=p.ended_at)
    p.details = d
    d.reviewed_at = now
    d.reviewed_by = reviewer
    d.reject_reason = None if approve else reason
    db.add(m.VerificationLog(participation_id=p.participation_id, verifier_type=verifier,
                             result="SUCCESS" if approve else "FAILED", verified_at=now))
    if org_id is not None:
        attr = db.scalar(select(m.RecordAttribution).where(
            m.RecordAttribution.participation_id == p.participation_id, m.RecordAttribution.organization_id == org_id,
        ))
        if attr is None:
            attr = m.RecordAttribution(participation_id=p.participation_id, organization_id=org_id, attribution_basis="담당자 승인")
            db.add(attr)
        attr.attribution_status = p.status
        attr.confirmed_at = now
    db.commit()
    db.refresh(p)
    return participation_out(p, latest_calcs(db, [p.participation_id]).get(p.participation_id))


def _own_record(db: Session, ctx: OrgContext, participation_id: str) -> m.Participation:
    p = lock_record(db, participation_id)
    if p.activity is None or p.activity.organization_id != ctx.org.organization_id:
        raise HTTPException(403, "다른 기관의 기록입니다.")
    return p


@router.get("/participations", response_model=list[s.ParticipationOut])
def list_participations(status: str = "", ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    q = (
        select(m.Participation)
        .join(m.Activity, m.Activity.activity_id == m.Participation.activity_id)
        .where(m.Activity.organization_id == ctx.org.organization_id, m.Participation.status != "DRAFT")
    )
    if status:
        q = q.where(m.Participation.status == status)
    rows = list(db.scalars(q).unique())
    out = participations_out(db, rows)
    out.sort(key=lambda r: r.submitted_at, reverse=True)
    return out


@router.post("/participations/{participation_id}/approve", response_model=s.ParticipationOut)
def approve(participation_id: str, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    p = _own_record(db, ctx, participation_id)
    return decide(db, p, True, ctx.member.user_id, "ORG_MANAGER", org_id=ctx.org.organization_id)


@router.post("/participations/{participation_id}/reject", response_model=s.ParticipationOut)
def reject(participation_id: str, body: s.RejectIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    reason = body.reason.strip()
    if not reason:
        raise HTTPException(400, "반려 사유를 입력해 주세요.")
    p = _own_record(db, ctx, participation_id)
    return decide(db, p, False, ctx.member.user_id, "ORG_MANAGER", reason, org_id=ctx.org.organization_id)


# ───────── 신청자 활동 확인 (기관이 직접 기록 → 승인 / 반려) — 관리자도 같은 함수 사용 ─────────

ACTIVE_APP = ("APPLIED", "APPROVED")  # 유효한 신청 (APPROVED 는 예전 시드 데이터) — routers/youth.py 와 같음


def applicants_of(db: Session, org_id: uuid.UUID) -> list[s.OrgApplicantOut]:
    """기관 GreenStep 공고의 유효한 신청 + 신청별 기록 현황 (최근 신청순)"""
    rows = db.execute(
        select(m.Application, m.User.name)
        .join(m.Activity, m.Activity.activity_id == m.Application.activity_id)
        .join(m.User, m.User.user_id == m.Application.user_id)
        .where(m.Activity.organization_id == org_id, m.Activity.source_type == "GREENSTEP", m.Application.status.in_(ACTIVE_APP))
        .order_by(m.Application.applied_at.desc())
    ).unique().all()
    if not rows:
        return []
    recs = list(db.scalars(select(m.Participation).where(
        m.Participation.application_id.in_([app.application_id for app, _ in rows]), m.Participation.status != "DRAFT",
    )))
    out = []
    for app, name in rows:
        mine = [p for p in recs if p.application_id == app.application_id]
        approved = [p for p in mine if p.status == "APPROVED"]
        live = [kst(p.started_at).date() for p in mine if p.status != "REJECTED"]
        a = app.activity
        out.append(s.OrgApplicantOut(
            application_id=str(app.application_id), activity_id=str(a.activity_id), activity_title=a.title, category=a.category,
            user_id=str(app.user_id), user_name=name, applied_at=app.applied_at,
            activity_start_date=a.activity_start_date, activity_end_date=a.activity_end_date,
            hours_per_session=float(a.details.hours_per_session) if a.details else 0,
            approved_count=len(approved), approved_hours=sum(minutes(p) for p in approved) / 60,
            rejected_count=sum(1 for p in mine if p.status == "REJECTED"),
            pending_count=sum(1 for p in mine if p.status == "PENDING"),
            last_date=max(live) if live else None,
        ))
    return out


def record_for(db: Session, application_id: str, body: s.OrgRecordIn, reviewer: uuid.UUID, verifier: str, org_id: uuid.UUID | None) -> s.ParticipationOut:
    """신청한 청년의 활동(활동일·시간)을 확인해 기록을 만들고 바로 승인 또는 반려. org_id=None 이면 관리자(모든 기관)"""
    reason = body.reason.strip()
    if not body.approve and not reason:
        raise HTTPException(400, "반려 사유를 입력해 주세요.")
    # 같은 신청을 두 사람이 동시에 처리해 같은 날짜 기록이 두 번 생기지 않도록 신청 행 잠금
    app = db.scalars(
        select(m.Application).where(m.Application.application_id == parse_uuid(application_id)).with_for_update(of=m.Application)
    ).unique().first()
    if app is None or app.status not in ACTIVE_APP:
        raise HTTPException(404, "신청 내역을 찾을 수 없습니다.")
    a = app.activity
    if org_id is not None and a.organization_id != org_id:
        raise HTTPException(403, "다른 기관 공고의 신청입니다.")
    if a.source_type != "GREENSTEP":
        raise HTTPException(400, "GreenStep 공고의 신청만 확인할 수 있습니다.")
    note = "기관 담당자 확인 기록" if verifier == "ORG_MANAGER" else "GreenStep 관리자 확인 기록"
    p = new_participation(db, a, app, body.date, body.start_time, body.end_time, note=note)
    db.flush()
    return decide(db, p, body.approve, reviewer, verifier, reason or None, org_id=a.organization_id)


@router.get("/applicants", response_model=list[s.OrgApplicantOut])
def list_applicants(ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    return applicants_of(db, ctx.org.organization_id)


@router.post("/applications/{application_id}/records", response_model=s.ParticipationOut, status_code=201)
def record_for_applicant(application_id: str, body: s.OrgRecordIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    return record_for(db, application_id, body, ctx.member.user_id, "ORG_MANAGER", ctx.org.organization_id)


# ───────── 대시보드 (기관 승인 기록만 집계) ─────────


@router.get("/dashboard", response_model=s.OrgDashboardOut)
def dashboard(ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    row = db.execute(
        text(
            """
            SELECT
              COALESCE(SUM(v.estimated_value_krw) FILTER (WHERE p.status = 'APPROVED'), 0)      AS total_value,
              COALESCE(SUM(p.approved_minutes)   FILTER (WHERE p.status = 'APPROVED'), 0) / 60.0 AS total_hours,
              COUNT(DISTINCT p.user_id)          FILTER (WHERE p.status = 'APPROVED')             AS youth_count,
              COUNT(*)                           FILTER (WHERE p.status = 'PENDING')              AS pending_count,
              COUNT(*)                           FILTER (WHERE p.status = 'APPROVED')             AS approved,
              COUNT(*)                           FILTER (WHERE p.status = 'REJECTED')             AS rejected
            FROM participations p
            JOIN activities a ON a.activity_id = p.activity_id
            LEFT JOIN LATERAL (
              SELECT estimated_value_krw FROM social_value_calculations c
              WHERE c.participation_id = p.participation_id ORDER BY c.calculated_at DESC LIMIT 1
            ) v ON true
            WHERE a.organization_id = :org
            """
        ),
        {"org": ctx.org.organization_id},
    ).one()
    decided = row.approved + row.rejected
    active = db.scalar(
        select(func.count()).select_from(m.Activity).where(
            m.Activity.organization_id == ctx.org.organization_id, m.Activity.status == "RECRUITING"
        )
    )
    return s.OrgDashboardOut(
        total_value=float(row.total_value), total_hours=float(row.total_hours), youth_count=row.youth_count,
        pending_count=row.pending_count, approval_rate=(row.approved / decided) if decided else 0, active_activities=active or 0,
    )
