"""활동 기록(participations) 공통 계산·변환 — 청년 API(routers/youth.py)와 기관 API(routers/org.py)가 함께 사용

- 일시는 한국 시간(UTC+9 고정, 서머타임 없음)으로 날짜·시각을 나눔
- 활동 시간은 0.5시간 단위 내림 (web/src/lib/sroi.ts hoursBetween 과 같은 규칙)
- 단가·가중치·사회적 가치는 social_value_calculations 의 최신 행 = 기록 제출 시점 스냅샷
"""
import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import func, select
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
    """기관명 — 1365 확인서 기록은 관리자가 적은 확인 기관, 없으면 청년이 입력한 수요처"""
    a = p.activity
    if a:
        return a.organization.name if a.organization else (a.external_org_name or "")
    d = p.details
    return ((d.verified_org or d.external_org_name) if d else None) or ""


def record_place(p: m.Participation) -> str:
    """활동 장소 — 공고 주소, 1365 기록은 관리자가 확인한 장소 (없으면 청년이 적은 장소)"""
    if p.activity:
        return p.activity.address or p.activity.region_name or ""
    d = p.details
    return ((d.verified_place or d.external_place) if d else None) or ""


def record_work(p: m.Participation) -> str:
    """수행 내용 — 공고의 대상·업무, 1365 기록은 봉사 제목 (예전 승인분은 관리자가 적은 봉사 종류)"""
    a = p.activity
    if a:
        d = a.details
        return f"대상: {d.target_group or '—'} · 업무: {d.tasks or '—'}" if d and (d.target_group or d.tasks) else (a.description or "")
    d = p.details
    return ((d.verified_work or d.external_title) if d else None) or ""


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


def evidence_of(db: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, list[m.EvidenceDocument]]:
    """기록별 첨부 확인서 (올린 순서)"""
    out: dict[uuid.UUID, list[m.EvidenceDocument]] = {}
    if not ids:
        return out
    rows = db.scalars(
        select(m.EvidenceDocument).where(m.EvidenceDocument.participation_id.in_(ids))
        .order_by(m.EvidenceDocument.uploaded_at, m.EvidenceDocument.document_id)
    )
    for doc in rows:
        out.setdefault(doc.participation_id, []).append(doc)
    return out


def _certificates(d: m.ParticipationDetail | None, docs: list[m.EvidenceDocument]) -> list[s.CertificateOut]:
    # 예전 기록(0012 전)은 파일명이 participation_details.certificate_name 에만 있음
    return [
        s.CertificateOut(id=str(doc.document_id), name=doc.original_name or (d.certificate_name if d and i == 0 else None) or f"확인서 {i + 1}")
        for i, doc in enumerate(docs)
    ]


def participation_out(p: m.Participation, calc: m.SocialValueCalculation | None, docs: list[m.EvidenceDocument] | None = None) -> s.ParticipationOut:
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
        certificates=_certificates(d, docs or []),
        place=d.external_place if d else None,
        reject_reason=d.reject_reason if d else None,
        submitted_at=submitted_at(p, calc),
        reviewed_at=(d.reviewed_at if d and d.reviewed_at else p.approved_at),
        verified_work=d.verified_work if d else None, verified_place=d.verified_place if d else None, verified_org=d.verified_org if d else None,
    )


def participations_out(db: Session, rows: list[m.Participation]) -> list[s.ParticipationOut]:
    ids = [p.participation_id for p in rows]
    calcs = latest_calcs(db, ids)
    docs = evidence_of(db, [p.participation_id for p in rows if p.record_source != "GREENSTEP"])
    return [participation_out(p, calcs.get(p.participation_id), docs.get(p.participation_id)) for p in rows]


# ───────── GreenStep 공고 기록 만들기 (청년 제출 · 기관 직접 확인 공통) ─────────


def current_rule(db: Session) -> m.ValuationRule:
    rule = db.scalar(select(m.ValuationRule).order_by(m.ValuationRule.version.desc()).limit(1))
    if rule is None:
        raise HTTPException(500, "사회적 가치 산정 기준(valuation_rules)이 없습니다.")
    return rule


def new_participation(
    db: Session, a: m.Activity, app: m.Application, d: date, start_time: str, end_time: str, note: str = "",
    allow_future: bool = False,
) -> m.Participation:
    """검사(활동 기간 안 · 오늘 이전 · 0.5~12시간 · 같은 날짜 중복 없음) 후 PENDING 기록 생성 (commit 은 호출한 쪽)
    participations + participation_details + record_attributions + social_value_calculations(이 시점 단가·가중치 스냅샷)
    allow_future = 기관·관리자의 임의 처리 (아직 오지 않은 날짜도 활동 기간 안이면 허용)"""
    if d > today_kst() and not allow_future:
        raise HTTPException(400, "미래 날짜의 기록은 만들 수 없습니다.")
    if (a.activity_start_date and d < a.activity_start_date) or (a.activity_end_date and d > a.activity_end_date):
        raise HTTPException(400, f"활동 기간({a.activity_start_date} ~ {a.activity_end_date}) 안의 날짜를 선택해 주세요.")
    start = at_kst(d, time.fromisoformat(start_time))
    end = at_kst(d, time.fromisoformat(end_time))
    mins = minutes_between(start, end)
    if not 30 <= mins <= 12 * 60:
        raise HTTPException(400, "활동 시간은 0.5~12시간이어야 합니다.")

    # 같은 날짜에 반려되지 않은 기록이 이미 있으면 중복
    day_start = at_kst(d, time(0, 0))
    dup = db.scalar(
        select(func.count()).select_from(m.Participation).where(
            m.Participation.user_id == app.user_id, m.Participation.activity_id == a.activity_id,
            m.Participation.status != "REJECTED",
            m.Participation.started_at >= day_start, m.Participation.started_at < day_start + timedelta(days=1),
        )
    )
    if dup:
        raise HTTPException(409, "같은 날짜의 기록이 이미 있습니다.")

    p = m.Participation(
        user_id=app.user_id, activity_id=a.activity_id, application_id=app.application_id,
        started_at=start, ended_at=end, record_source="GREENSTEP", status="PENDING",
        verification_method="ORG_APPROVAL", verification_status="PENDING",
    )
    p.details = m.ParticipationDetail(note=note.strip())
    db.add(p)
    db.flush()
    db.add(m.RecordAttribution(
        participation_id=p.participation_id, organization_id=a.organization_id, attribution_status="PENDING", attribution_basis="담당자 승인",
    ))
    # 기록 시점 스냅샷: 분야 단가 × 공고 가중치 (운영자 확인 전 후보는 1.0)
    rate = CATEGORY_RATE[a.category]
    weight = a.details.weight if a.details else Decimal("1.0")
    db.add(m.SocialValueCalculation(
        participation_id=p.participation_id, rule_id=current_rule(db).rule_id,
        hourly_rate_snapshot=Decimal(rate), weight_snapshot=weight,
        estimated_value_krw=Decimal(round(mins / 60 * rate * float(weight))),
    ))
    return p


def slot_minutes(start: time, end: time) -> int:
    """하루 활동 시간(시작~종료) 분, 30분 단위 내림"""
    raw = (end.hour * 60 + end.minute) - (start.hour * 60 + start.minute)
    return max(0, raw // 30 * 30)


def overlaps(s1: time, e1: time, s2: time, e2: time) -> bool:
    return s1 < e2 and s2 < e1
