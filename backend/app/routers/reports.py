"""ESG 경영 보고서 API (/api/v1/org/reports) — 운영자 심사가 끝난(APPROVED) 기관만

흐름: 작성 시작(DRAFT · 워터마크 미리보기) → 결제(PAID, 10,000원 목업 결제 · 실결제 없음) → 발행(PUBLISHED)
- 집계는 자기 기관 공고의 기관 승인(APPROVED) 기록만, 봉사자 개인정보 없이 인원수만
- 기관이 신청자 활동을 승인하면 발행 전 보고서 집계에 바로 반영 (by_date = 활동·날짜별 「청년 봉사 활동 내역」)
- 발행하면 그 시점 집계를 snapshot 으로 고정하고 확인번호(GS-연도-순번-코드) 부여 → /verify 조회
- 발행 후 수정은 새 버전(새 확인번호). 한 번 결제로 발행 후 수정 3번까지 무료(결제 완료 상태로 복사),
  3번을 넘기면 새 버전은 작성 중(DRAFT)으로 시작해 다시 결제 (esg_reports.revision 0~3)
- 기관 소개(intro)는 기관이 직접 작성. 새 보고서는 기관 기본 소개(organization_profiles.intro)로 채워 시작
- AI 초안: 인사말 · 기관 소개만, 섹션당 3회. 모델 미정 → 현재는 문장 틀(숫자는 자리 표시로만)
"""
import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models as m
from app import schemas as s
from app.db import get_db
from app.deps import OrgContext, parse_uuid, require_org
from app.domain import REPORT_FREE_REVISIONS, REPORT_PRICE
from app.records import kst, latest_calcs, minutes, today_kst

router = APIRouter(prefix="/org/reports")

CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
SECTION_FIELDS = ("headline", "greeting", "signer", "intro", "highlights", "plan")


# ───────── 집계 ─────────


def build_snapshot(db: Session, org: m.Organization, year: int) -> s.ReportSnapshotOut:
    """기관 · 연도별 집계 (활동일 기준, 한국 시간)"""
    rows = [
        p
        for p in db.scalars(
            select(m.Participation)
            .join(m.Activity, m.Activity.activity_id == m.Participation.activity_id)
            .where(m.Activity.organization_id == org.organization_id, m.Participation.status != "DRAFT")
        ).unique()
        if kst(p.started_at).year == year
    ]
    approved = [p for p in rows if p.status == "APPROVED"]
    calcs = latest_calcs(db, [p.participation_id for p in approved])

    monthly = [dict(month=i + 1, value=0.0, minutes=0, records=0, youth=set()) for i in range(12)]
    acts: dict[uuid.UUID, dict] = {}
    days: dict[tuple, dict] = {}  # (활동일, 공고) → 활동·날짜별 내역
    total_value = 0.0
    total_minutes = weighted_minutes = 0
    youth: set[uuid.UUID] = set()
    for p in approved:
        calc = calcs.get(p.participation_id)
        mins = minutes(p)
        value = float(calc.estimated_value_krw) if calc else 0.0
        weight = float(calc.weight_snapshot) if calc else 1.0
        total_value += value
        total_minutes += mins
        if weight > 1:
            weighted_minutes += mins
        youth.add(p.user_id)
        mo = monthly[kst(p.started_at).month - 1]
        mo["value"] += value
        mo["minutes"] += mins
        mo["records"] += 1
        mo["youth"].add(p.user_id)
        a = p.activity
        g = acts.setdefault(p.activity_id, dict(title=a.title, category=a.category, value=0.0, minutes=0, youth=set(), records=0, weight=1.0))
        g["value"] += value
        g["minutes"] += mins
        g["youth"].add(p.user_id)
        g["records"] += 1
        g["weight"] = max(g["weight"], weight)
        day = days.setdefault((kst(p.started_at).date(), p.activity_id), dict(title=a.title, category=a.category, value=0.0, minutes=0, youth=set(), records=0))
        day["value"] += value
        day["minutes"] += mins
        day["youth"].add(p.user_id)
        day["records"] += 1

    approved_n = len(approved)
    rejected_n = sum(1 for p in rows if p.status == "REJECTED")
    by_activity = sorted(
        (
            s.ActivityStatOut(
                activity_id=str(aid), title=g["title"], category=g["category"], value=g["value"], hours=g["minutes"] / 60,
                youth=len(g["youth"]), records=g["records"], weight=g["weight"],
            )
            for aid, g in acts.items()
        ),
        key=lambda x: x.value,
        reverse=True,
    )
    return s.ReportSnapshotOut(
        org_id=str(org.organization_id), org_name=org.name, org_type=org.organization_type, year=year,
        total_value=total_value, total_hours=total_minutes / 60, youth_count=len(youth),
        approved_count=approved_n, rejected_count=rejected_n, pending_count=sum(1 for p in rows if p.status == "PENDING"),
        approval_rate=approved_n / (approved_n + rejected_n) if approved_n + rejected_n else 0,
        activity_count=len(by_activity),
        weighted_share=weighted_minutes / total_minutes if total_minutes else 0,
        monthly=[
            s.MonthlyStatOut(month=mo["month"], value=mo["value"], hours=mo["minutes"] / 60, records=mo["records"], youth=len(mo["youth"]))
            for mo in monthly
        ],
        by_activity=by_activity,
        by_date=[
            s.DailyStatOut(
                date=day, activity_id=str(aid), title=g["title"], category=g["category"], youth=len(g["youth"]),
                records=g["records"], hours=g["minutes"] / 60, value=g["value"],
            )
            for (day, aid), g in sorted(days.items(), key=lambda kv: (kv[0][0], kv[1]["title"]))
        ],
        generated_at=datetime.now(timezone.utc),
    )


# ───────── 변환 · 권한 ─────────


def report_out(r: m.EsgReport) -> s.CsrReportOut:
    return s.CsrReportOut(
        id=str(r.report_id), org_id=str(r.organization_id), year=r.year, version=r.version, theme=r.design, status=r.status,
        revision=r.revision,
        sections=s.ReportSectionsOut(**{f: getattr(r, f) for f in SECTION_FIELDS}),
        ai_usage=s.AiUsageOut(greeting=r.ai_usage_greeting, intro=r.ai_usage_intro),
        snapshot=s.ReportSnapshotOut.model_validate(r.snapshot) if r.snapshot else None,
        confirm_no=r.confirm_no, paid_at=r.paid_at, published_at=r.published_at, created_at=r.created_at, updated_at=r.updated_at,
    )


def _own(db: Session, ctx: OrgContext, report_id: str, lock: bool = False) -> m.EsgReport:
    q = select(m.EsgReport).where(m.EsgReport.report_id == parse_uuid(report_id))
    if lock:
        q = q.with_for_update(of=m.EsgReport)
    r = db.scalars(q).unique().first()
    if r is None:
        raise HTTPException(404, "보고서를 찾을 수 없습니다.")
    if r.organization_id != ctx.org.organization_id:
        raise HTTPException(403, "다른 기관의 보고서입니다.")
    return r


def _editable(r: m.EsgReport) -> None:
    if r.status == "PUBLISHED":
        raise HTTPException(400, "발행된 보고서는 수정할 수 없습니다. 새 버전을 만들어 주세요.")


def _save(db: Session, r: m.EsgReport, conflict: str) -> s.CsrReportOut:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, conflict) from None
    db.refresh(r)
    return report_out(r)


def _next_version(db: Session, org_id: uuid.UUID, year: int) -> int:
    return (db.scalar(select(func.max(m.EsgReport.version)).where(m.EsgReport.organization_id == org_id, m.EsgReport.year == year)) or 0) + 1


def _has_open(db: Session, org_id: uuid.UUID, year: int) -> bool:
    return bool(db.scalar(
        select(func.count()).select_from(m.EsgReport).where(
            m.EsgReport.organization_id == org_id, m.EsgReport.year == year, m.EsgReport.status != "PUBLISHED"
        )
    ))


# ───────── API ─────────


@router.get("/summary", response_model=s.ReportSnapshotOut)
def summary(year: int, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    """실시간 집계 (발행 전 미리보기 · 대시보드용)"""
    return build_snapshot(db, ctx.org, year)


@router.get("", response_model=list[s.CsrReportOut])
def list_reports(ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(m.EsgReport).where(m.EsgReport.organization_id == ctx.org.organization_id)
        .order_by(m.EsgReport.year.desc(), m.EsgReport.version.desc())
    ).unique()
    return [report_out(r) for r in rows]


@router.post("", response_model=s.CsrReportOut, status_code=201)
def create_report(body: s.ReportCreateIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    if body.year > today_kst().year:
        raise HTTPException(400, "올해 이후 연도의 보고서는 만들 수 없습니다.")
    org = ctx.org
    if _has_open(db, org.organization_id, body.year):
        raise HTTPException(409, f"{body.year}년 작성 중인 보고서가 이미 있습니다.")
    r = m.EsgReport(
        organization_id=org.organization_id, year=body.year, version=_next_version(db, org.organization_id, body.year),
        design="A", status="DRAFT",
        intro=org.profile.intro if org.profile else "",  # 기관 기본 소개로 시작 (보고서마다 고칠 수 있음)
        signer=f"{org.name}장",
    )
    db.add(r)
    return _save(db, r, f"{body.year}년 작성 중인 보고서가 이미 있습니다.")


@router.patch("/{report_id}", response_model=s.CsrReportOut)
def update_report(report_id: str, body: s.ReportUpdateIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    r = _own(db, ctx, report_id, lock=True)
    _editable(r)
    if body.theme:
        r.design = body.theme
    if body.sections:
        for f, v in body.sections.model_dump(exclude_none=True).items():
            setattr(r, f, v.strip() if f in ("headline", "signer") else v)
    return _save(db, r, "보고서를 저장하지 못했습니다.")


@router.post("/{report_id}/pay", response_model=s.CsrReportOut)
def mark_paid(report_id: str, body: s.PayIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    """목업 결제 10,000원 — 실결제 없이 결제 내역(payments)을 남기고 결제 완료 처리. 무료 수정 횟수는 처음부터"""
    r = _own(db, ctx, report_id, lock=True)
    if r.status != "DRAFT":
        raise HTTPException(400, "이미 결제된 보고서입니다.")
    now = datetime.now(timezone.utc)
    r.status = "PAID"
    r.paid_at = now
    r.revision = 0
    db.add(m.Payment(
        user_id=ctx.member.user_id, organization_id=ctx.org.organization_id, kind="REPORT", target_id=r.report_id,
        amount_krw=REPORT_PRICE, method=body.method, paid_at=now,
    ))
    return _save(db, r, "결제 처리에 실패했습니다.")


def _confirm_no(db: Session, year: int) -> str:
    """GS-연도-순번(그 연도 발행 순서)-임의 코드 4자리"""
    issued = db.scalar(select(func.count()).select_from(m.EsgReport).where(m.EsgReport.confirm_no.like(f"GS-{year}-%"))) or 0
    code = "".join(secrets.choice(CODE_CHARS) for _ in range(4))
    return f"GS-{year}-{min(issued + 1, 9999):04d}-{code}"


@router.post("/{report_id}/publish", response_model=s.CsrReportOut)
def publish(report_id: str, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    r = _own(db, ctx, report_id, lock=True)
    if r.status != "PAID":
        raise HTTPException(400, "결제 후 발행할 수 있습니다.")
    snap = build_snapshot(db, ctx.org, r.year)
    if snap.approved_count == 0:
        raise HTTPException(400, f"{r.year}년 승인된 활동 기록이 없어 발행할 수 없습니다.")
    rid = r.report_id
    for _ in range(5):  # 확인번호가 겹치면(드묾) 새 코드로 다시 시도
        r = _own(db, ctx, str(rid), lock=True)
        r.snapshot = snap.model_dump(by_alias=True, mode="json")  # 집계 스냅샷 고정
        r.confirm_no = _confirm_no(db, r.year)
        r.status = "PUBLISHED"
        r.published_at = datetime.now(timezone.utc)
        try:
            db.commit()
            db.refresh(r)
            return report_out(r)
        except IntegrityError:
            db.rollback()
    raise HTTPException(500, "확인번호를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.")


@router.post("/{report_id}/versions", response_model=s.CsrReportOut, status_code=201)
def new_version(report_id: str, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    """발행본을 고치려면 새 버전 — 본문·디자인 복사 (발행하면 새 확인번호).
    무료 수정이 남았으면(revision < 3) 결제 완료 상태로, 다 썼으면 작성 중(DRAFT)으로 시작해 다시 결제"""
    base = _own(db, ctx, report_id)
    if base.status != "PUBLISHED":
        raise HTTPException(400, "발행된 보고서만 새 버전을 만들 수 있습니다.")
    if _has_open(db, base.organization_id, base.year):
        raise HTTPException(409, "작성 중인 새 버전이 이미 있습니다.")
    free = base.revision < REPORT_FREE_REVISIONS
    r = m.EsgReport(
        organization_id=base.organization_id, year=base.year, version=_next_version(db, base.organization_id, base.year),
        design=base.design, status="PAID" if free else "DRAFT", paid_at=base.paid_at if free else None,
        revision=base.revision + 1 if free else 0,
        **{f: getattr(base, f) for f in SECTION_FIELDS},
    )
    db.add(r)
    return _save(db, r, "작성 중인 새 버전이 이미 있습니다.")


# AI 초안 문장 틀 (web/src/api/mock 과 같은 문장). 숫자는 자리 표시로만 → 화면이 집계값으로 채움
def _greeting_tpl(i: int, org: str, memo: str) -> str:
    return [
        f"안녕하십니까. {org}입니다.\n{{연도}} 한 해 동안 지역 청년 {{참여청년}}이 저희 기관과 함께 {{총시간}}의 봉사활동에 참여해 주셨습니다. 이를 사회적 가치로 환산하면 {{총가치}}에 이릅니다.{chr(10) + memo if memo else ''}\n함께해 주신 청년 봉사자와 후원자 여러분께 깊이 감사드립니다.",
        f"{org}를 아끼고 응원해 주시는 모든 분께 감사 인사를 드립니다.\n{{연도}}에는 {{참여청년}}의 청년이 {{총시간}} 동안 이웃 곁을 지켰고, 그 시간은 {{총가치}}의 사회적 가치로 남았습니다.{' ' + memo if memo else ''}\n앞으로도 지역과 함께 성장하는 기관이 되겠습니다.",
        f"{{연도}} ESG 경영 보고서를 펴내며 인사드립니다.\n{org}의 활동은 청년 봉사자 {{참여청년}}의 참여로 완성되었습니다. 누적 {{총시간}}, 사회적 가치 {{총가치}}라는 결과는 모두 그분들의 손길 덕분입니다.{chr(10) + memo if memo else ''}",
    ][i]


def _intro_tpl(i: int, org: str, memo: str, base: str) -> str:
    return [
        f"{org}는 {base}{chr(10) + memo if memo else ''}\n{{연도}}에는 GreenStep을 통해 청년 봉사자와 협력하며 활동 기록을 투명하게 관리했습니다.",
        f"{base}\n{org}는 지역 청년의 참여를 기관 운영의 중요한 축으로 삼고 있습니다.{' ' + memo if memo else ''}",
        f"지역과 함께하는 {org}\n{base}{chr(10) + '주요 내용: ' + memo if memo else ''}",
    ][i]


@router.post("/{report_id}/ai-draft", response_model=s.AiDraftOut)
def ai_draft(report_id: str, body: s.AiDraftIn, ctx: OrgContext = Depends(require_org), db: Session = Depends(get_db)):
    """입력은 기관 정보 + 담당자 메모만 (청년 개인정보 없음)"""
    r = _own(db, ctx, report_id, lock=True)
    _editable(r)
    used = r.ai_usage_greeting if body.section == "greeting" else r.ai_usage_intro
    if used >= 3:
        raise HTTPException(429, "AI 초안은 섹션당 3회까지 만들 수 있습니다.")
    memo = body.memo.strip()
    org = ctx.org
    if body.section == "greeting":
        text = _greeting_tpl(used, org.name, memo)
        r.greeting, r.ai_usage_greeting = text, used + 1
    else:
        base = (org.profile.intro if org.profile and org.profile.intro else "지역 주민을 위한 다양한 프로그램을 운영합니다.")
        text = _intro_tpl(used, org.name, memo, base)
        r.intro, r.ai_usage_intro = text, used + 1
    return s.AiDraftOut(text=text, report=_save(db, r, "초안을 저장하지 못했습니다."))
