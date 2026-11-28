"""활동 기록(participations) 공통 계산·변환 — 청년 API(routers/youth.py)와 기관 API(routers/org.py)가 함께 사용

- 일시는 한국 시간(UTC+9 고정, 서머타임 없음)으로 날짜·시각을 나눔
- 활동 시간은 0.5시간 단위 내림 (web/src/lib/sroi.ts hoursBetween 과 같은 규칙)
- 단가·가중치·사회적 가치는 social_value_calculations 의 최신 행 = 기록 제출 시점 스냅샷
"""
import uuid
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models as m
from app import schemas as s
from app.domain import BASE_RATE, CATEGORY_RATE

KST = timezone(timedelta(hours=9))


def kst(dt: datetime) -> datetime:
    return dt.astimezone(KST)


def today_kst() -> date:
    return datetime.now(KST).date()


def at_kst(d: date, t: time) -> datetime:
    return datetime.combine(d, t, KST)


def minutes_between(start: datetime, end: datetime) -> int:
    """시작~종료 분을 30분 단위로 내림"""
    raw = int((end - start).total_seconds() // 60)
    return max(0, raw // 30 * 30)


def minutes(p: m.Participation) -> int:
    """승인 시간(분). 승인 전이면 기록한 시작~종료 시간(30분 단위 내림)"""
    if p.approved_minutes is not None:
        return p.approved_minutes
    return minutes_between(p.started_at, p.ended_at)


def latest_calcs(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, m.SocialValueCalculation]:
    """기록별 가장 최근 사회적 가치 계산 (제출 시점 스냅샷)"""
    if not ids:
        return {}
    rows = db.scalars(
        select(m.SocialValueCalculation)
        .where(m.SocialValueCalculation.participation_id.in_(ids))
        .order_by(m.SocialValueCalculation.calculated_at)
    )
    return {c.participation_id: c for c in rows}  # 뒤의 행(최근)이 앞의 행을 덮어씀


def record_title(p: m.Participation) -> str:
    """활동명 — GreenStep 기록은 공고 제목, 1365 확인서 기록은 청년이 입력한 활동명"""
    if p.activity:
        return p.activity.title
    return (p.details.external_title if p.details else None) or "외부 봉사활동"


def record_org(p: m.Participation) -> str:
    a = p.activity
    if a:
        return a.organization.name if a.organization else (a.external_org_name or "")
    return (p.details.external_org_name if p.details else None) or ""


def record_category(p: m.Participation) -> str:
    if p.activity:
        return p.activity.category
    return (p.details.external_category if p.details else None) or "environment"


def snapshot(p: m.Participation, calc: m.SocialValueCalculation | None) -> tuple[float, float, float]:
    """(단가, 가중치, 사회적 가치). 계산 행이 없으면 분야 단가 × 1.0 으로 추정"""
    if calc is not None:
        return float(calc.hourly_rate_snapshot), float(calc.weight_snapshot), float(calc.estimated_value_krw)
    rate = CATEGORY_RATE.get(record_category(p), BASE_RATE)
    return float(rate), 1.0, round(minutes(p) / 60 * rate)


def ui_status(p: m.Participation) -> str:
    # 1365 등 외부 확인서 기록은 승인 전까지 '검증 대기'
    if p.status == "PENDING" and p.record_source != "GREENSTEP":
        return "EXTERNAL_PENDING"
    return p.status


def submitted_at(p: m.Participation, calc: m.SocialValueCalculation | None) -> datetime:
    if p.details is not None:
        return p.details.submitted_at
    return calc.calculated_at if calc else p.ended_at


def participation_out(p: m.Participation, calc: m.SocialValueCalculation | None) -> s.ParticipationOut:
    a = p.activity
    d = p.details
    rate, weight, value = snapshot(p, calc)
    start, end = kst(p.started_at), kst(p.ended_at)
    return s.ParticipationOut(
        id=str(p.participation_id), user_id=str(p.user_id), user_name=p.user.name,
        activity_id=str(p.activity_id) if p.activity_id else None,
        org_id=str(a.organization_id) if a and a.organization_id else None,
        activity_title=record_title(p),
        org_name=record_org(p),
        category=record_category(p),
        source="GREENSTEP" if p.record_source == "GREENSTEP" else "1365",
        date=start.date(), start_time=start.strftime("%H:%M"), end_time=end.strftime("%H:%M"),
        hours=minutes(p) / 60, rate_snapshot=rate, weight_snapshot=weight, value_krw=value,
        status=ui_status(p),
        note=d.note if d else "",
        certificate_name=d.certificate_name if d else None,
        reject_reason=d.reject_reason if d else None,
        submitted_at=submitted_at(p, calc),
        reviewed_at=(d.reviewed_at if d and d.reviewed_at else p.approved_at),
    )


def participations_out(db: Session, rows: list[m.Participation]) -> list[s.ParticipationOut]:
    calcs = latest_calcs(db, [p.participation_id for p in rows])
    return [participation_out(p, calcs.get(p.participation_id)) for p in rows]
