"""청년 API — 활동 신청·취소, 활동 기록 제출·조회, 봉사 이력서 발급 (/api/v1/me/*, /api/v1/activities/{id}/applications)
+ 확인번호 진위 조회 (/api/v1/verify/*)

신청 · 기록 규칙 (web/src/api/mock 과 같은 규칙)
- 신청: GreenStep 공고만(1365 공고는 1365 포털에서), 모집 중 · 마감일 전 · 정원 이내.
  활동 기간 안에서 참여할 날짜를 여러 개 고름(application_dates, 오늘 이후). 같은 날 시간이 겹치는 다른 신청이 있으면 409.
  이미 신청한 공고에 다시 보내면 신청 날짜 변경 (기관이 확인한 날짜는 뺄 수 없음, 모집 중일 때만).
  취소는 기관이 확인한 날짜가 없을 때만
- 기록 제출: 신청한 활동만, 활동 기간 안 · 오늘 이전 날짜, 0.5~12시간(0.5시간 단위 내림), 같은 날짜 중복 불가
  → 상태 PENDING(승인 대기). 단가 × 공고 가중치를 이 시점 스냅샷으로 social_value_calculations 에 고정
- 승인·반려는 기관 API (routers/org.py)
- 1365 활동확인서 기록: 활동 장소 + 확인서 사진(JPG·PNG, 한 장 5MB, 최대 5장) 첨부 → PENDING(화면: 검증 대기). 웹 화면은 이 방식만 제출
  GreenStep 관리자가 확인서를 보고 승인/반려 (routers/admin.py) → 승인되면 이력서에 반영 (기관 집계에는 없음)
- 관심 활동: saved_activities (청년 계정별)


봉사 이력서 규칙
- 기관 승인(APPROVED) 기록만 반영. 단가·가중치는 social_value_calculations 의 제출 시점 스냅샷
- 발급하면 그 시점의 내용을 resume_documents.snapshot 에 고정하고 확인번호(GSR-연도-순번-코드)를 부여
- 다시 발급하면 새 확인번호의 새 발급본이 생김 (이전 발급본도 /verify 로 계속 조회 가능)
- 결제 1번(3,000원 목업 결제, payments) = 발급 + 재발급 3번 무료. 무료 재발급을 다 쓰면 다음 발급은 다시 결제
"""
import secrets
import uuid
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models as m
from app import schemas as s
from app.config import settings
from app.db import get_db
from app.deps import activity_out, dates_out, parse_uuid, require_youth
from app.domain import CATEGORY_RATE, RESUME_FREE_REISSUES, RESUME_PRICE
from app.records import (
    KST,
    current_rule as _current_rule,
    new_participation,
    at_kst,
    latest_calcs as _latest_calcs,
    minutes as _minutes,
    minutes_between,
    overlaps,
    participation_out,
    participations_out,
    record_category,
    record_org,
    record_place,
    record_title,
    record_work,
    snapshot as _snapshot,
    today_kst,
)
from app.records import kst as _kst

router = APIRouter()

CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"  # 헷갈리는 0·O·1·I 제외
NO_RESUME = "일치하는 확인번호가 없습니다. 번호를 다시 확인해 주세요."
ACTIVE_APP = ("APPLIED", "APPROVED")  # 유효한 신청 (APPROVED 는 예전 시드 데이터)


def _my_records(db: Session, user: m.User) -> list[m.Participation]:
    return list(
        db.scalars(
            select(m.Participation)
            .where(m.Participation.user_id == user.user_id, m.Participation.status != "DRAFT")
            .order_by(m.Participation.started_at.desc())
        ).unique()
    )


def _my_application(db: Session, user: m.User, activity_id: uuid.UUID, lock: bool = False) -> m.Application | None:
    q = select(m.Application).where(m.Application.user_id == user.user_id, m.Application.activity_id == activity_id)
    if lock:
        q = q.with_for_update(of=m.Application)
    return db.scalars(q).unique().first()


# ───────── 활동 신청 · 취소 ─────────


def _recorded_days(db: Session, app: m.Application) -> set[date]:
    """기관이 이미 확인(승인·반려·대기 기록)한 날짜 — 신청 날짜에서 뺄 수 없음"""
    return {
        _kst(p.started_at).date()
        for p in db.scalars(select(m.Participation).where(m.Participation.application_id == app.application_id, m.Participation.status != "DRAFT"))
    }


def _slot(a: m.Activity) -> tuple[time, time]:
    d = a.details
    if d and d.daily_start_time and d.daily_end_time:
        return d.daily_start_time, d.daily_end_time
    hours = float(d.hours_per_session) if d else 2.0
    return time(10, 0), (datetime.combine(date.today(), time(10, 0)) + timedelta(minutes=round(hours * 60))).time()


def _check_overlap(db: Session, user: m.User, a: m.Activity, days: list[date], start: time, end: time) -> None:
    """같은 날 시간이 겹치는 다른 공고 신청이 있으면 409"""
    if not days:
        return
    rows = db.execute(
        select(m.ApplicationDate, m.Activity.title)
        .join(m.Application, m.Application.application_id == m.ApplicationDate.application_id)
        .join(m.Activity, m.Activity.activity_id == m.Application.activity_id)
        .where(
            m.Application.user_id == user.user_id, m.Application.status.in_(ACTIVE_APP),
            m.Application.activity_id != a.activity_id, m.ApplicationDate.activity_date.in_(days),
        )
        .order_by(m.ApplicationDate.activity_date)
    ).all()
    for ad, title in rows:
        if overlaps(ad.start_time, ad.end_time, start, end):
            raise HTTPException(
                409,
                f"{ad.activity_date:%Y.%m.%d} {ad.start_time:%H:%M}~{ad.end_time:%H:%M}에 신청한 「{title}」 활동과 시간이 겹칩니다. 그 날짜를 빼고 신청해 주세요.",
            )


@router.post("/activities/{activity_id}/applications", status_code=204)
def apply(activity_id: str, body: s.ApplyIn | None = None, user: m.User = Depends(require_youth), db: Session = Depends(get_db)) -> None:
    """신청 또는 신청 날짜 변경 — body.dates = 참여할 날짜(활동 기간 안, 오늘 이후)"""
    # 정원 초과 신청을 막기 위해 공고 행 잠금
    a = db.scalars(
        select(m.Activity).where(m.Activity.activity_id == parse_uuid(activity_id)).with_for_update(of=m.Activity)
    ).unique().first()
    if a is None or a.status in ("DRAFT", "PENDING", "REJECTED"):
        raise HTTPException(404, "활동을 찾을 수 없습니다.")
    if a.source_type != "GREENSTEP":
        raise HTTPException(400, "1365 공고는 1365 자원봉사포털에서 신청해 주세요.")
    if a.status != "RECRUITING" or (a.recruit_end_date and a.recruit_end_date < today_kst()):
        raise HTTPException(400, "모집이 마감된 활동입니다.")
    app = _my_application(db, user, a.activity_id, lock=True)
    active = app is not None and app.status in ACTIVE_APP
    if not active and a.capacity is not None and a.applicant_count >= a.capacity:
        raise HTTPException(400, "모집 정원이 찼습니다.")

    wanted = sorted(set(body.dates if body else []))
    if not wanted:
        raise HTTPException(400, "참여할 날짜를 하나 이상 선택해 주세요.")
    kept = _recorded_days(db, app) if active else set()
    old = {ad.activity_date: ad for ad in app.dates} if active else {}
    new_days = [d for d in wanted if d not in old]
    removed = [d for d in old if d not in wanted]
    if lost := sorted(d for d in removed if d in kept):
        raise HTTPException(400, f"기관이 이미 확인한 날짜({lost[0]:%Y.%m.%d})는 뺄 수 없습니다.")
    today = today_kst()
    for d in new_days:
        if (a.activity_start_date and d < a.activity_start_date) or (a.activity_end_date and d > a.activity_end_date):
            raise HTTPException(400, f"활동 기간({a.activity_start_date:%Y.%m.%d} ~ {a.activity_end_date:%Y.%m.%d}) 안의 날짜를 선택해 주세요.")
        if d < today:
            raise HTTPException(400, f"지난 날짜({d:%Y.%m.%d})는 신청할 수 없습니다.")
    if past := sorted(d for d in removed if d < today):
        raise HTTPException(400, f"지난 날짜({past[0]:%Y.%m.%d})는 뺄 수 없습니다.")
    start, end = _slot(a)
    _check_overlap(db, user, a, new_days, start, end)

    if app is None:
        app = m.Application(user_id=user.user_id, activity_id=a.activity_id, status="APPLIED")
        db.add(app)
    elif not active:  # 취소했던 신청을 다시 신청 (user_id + activity_id 는 UNIQUE)
        app.status = "APPLIED"
        app.applied_at = func.now()
        app.processed_at = None
    if not active:
        a.applicant_count += 1
    for ad in list(app.dates):
        if ad.activity_date in removed:
            app.dates.remove(ad)
    for d in new_days:
        app.dates.append(m.ApplicationDate(activity_date=d, start_time=start, end_time=end))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "이미 신청한 활동입니다.") from None


@router.delete("/activities/{activity_id}/applications", status_code=204)
def cancel(activity_id: str, user: m.User = Depends(require_youth), db: Session = Depends(get_db)) -> None:
    aid = parse_uuid(activity_id)
    app = _my_application(db, user, aid, lock=True)
    if app is None or app.status not in ACTIVE_APP:
        raise HTTPException(404, "신청 내역이 없습니다.")
    a = db.scalars(select(m.Activity).where(m.Activity.activity_id == aid).with_for_update(of=m.Activity)).unique().first()
    if _recorded_days(db, app):
        raise HTTPException(400, "기관이 활동을 확인한 신청은 취소할 수 없습니다. 남은 날짜만 빼려면 「신청 날짜 변경」을 이용해 주세요.")
    app.status = "CANCELLED"
    app.processed_at = func.now()
    app.dates.clear()  # 취소하면 신청 날짜도 비움 (다시 신청할 때 새로 고름)
    if a:
        a.applicant_count = max(0, a.applicant_count - 1)
    db.commit()


@router.get("/me/applications", response_model=list[s.ApplicationViewOut])
def my_applications(user: m.User = Depends(require_youth), db: Session = Depends(get_db)):
    """유효한 신청만 (취소한 신청은 제외 — mock 과 같음)"""
    rows = db.scalars(
        select(m.Application)
        .where(m.Application.user_id == user.user_id, m.Application.status.in_(ACTIVE_APP))
        .order_by(m.Application.applied_at.desc())
    ).unique()
    return [
        s.ApplicationViewOut(
            id=str(a.application_id), activity_id=str(a.activity_id), user_id=str(a.user_id),
            status="APPLIED", created_at=a.applied_at, activity=activity_out(a.activity), dates=dates_out(a),
        )
        for a in rows
    ]


# ───────── 활동 기록 ─────────


@router.get("/me/participations", response_model=list[s.ParticipationOut])
def my_participations(user: m.User = Depends(require_youth), db: Session = Depends(get_db)):
    return participations_out(db, _my_records(db, user))


@router.post("/me/participations", response_model=s.ParticipationOut, status_code=201)
def submit_participation(body: s.ParticipationIn, user: m.User = Depends(require_youth), db: Session = Depends(get_db)):
    """청년이 직접 제출 (서버 API만 — 웹 화면은 기관이 직접 확인하는 방식, routers/org.py record_for_applicant)"""
    a = db.get(m.Activity, parse_uuid(body.activity_id))
    if a is None or a.status == "DRAFT":
        raise HTTPException(404, "활동을 찾을 수 없습니다.")
    app = _my_application(db, user, a.activity_id)
    if app is None or app.status not in ACTIVE_APP:
        raise HTTPException(403, "신청한 활동만 기록을 제출할 수 있습니다.")
    p = new_participation(db, a, app, body.date, body.start_time, body.end_time, body.note)
    db.commit()
    db.refresh(p)
    return participation_out(p, _latest_calcs(db, [p.participation_id]).get(p.participation_id))


# ───────── 1365 활동확인서 기록 ─────────

MAX_CERT_BYTES = 5 * 1024 * 1024  # 한 장당
MAX_CERT_FILES = 5  # 한 기록에 첨부할 수 있는 확인서 수 (web RecordNew.tsx MAX_FILES)
# 확장자 → 파일 앞부분 시그니처 (확장자만 바꾼 파일은 거부)
# 사진 형식만 (2026-12-01 사용자 지시 — PDF 제외)
CERT_TYPES = {".png": (b"\x89PNG\r\n\x1a\n",), ".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",)}


def _clean_filename(name: str) -> str:
    """화면 표시용 원래 파일명 — 경로·제어문자 제거, 255자 이하"""
    base = name.replace("\\", "/").rsplit("/", 1)[-1]
    base = "".join(ch for ch in base if ch.isprintable()).strip()
    return base[:255] or "certificate"


async def _read_certificate(f: UploadFile) -> tuple[str, str, bytes]:
    """확인서 한 장 검사: 형식(JPG·PNG) · 5MB 이하 · 내용 시그니처 → (원래 파일명, 확장자, 내용)"""
    original = _clean_filename(f.filename or "")
    ext = ("." + original.rsplit(".", 1)[-1].lower()) if "." in original else ""
    if ext not in CERT_TYPES:
        raise HTTPException(400, f"활동확인서는 사진 파일(JPG·PNG)만 첨부할 수 있습니다. ({original})")
    data = await f.read(MAX_CERT_BYTES + 1)
    if len(data) > MAX_CERT_BYTES:
        raise HTTPException(400, f"첨부 파일은 한 장당 5MB 이하만 가능합니다. ({original})")
    if not any(data.startswith(sig) for sig in CERT_TYPES[ext]):
        raise HTTPException(400, f"파일 내용이 JPG·PNG 사진 형식이 아닙니다. 확인서 사진을 다시 확인해 주세요. ({original})")
    return original, ext, data


@router.post("/me/participations/external", response_model=s.ParticipationOut, status_code=201)
async def submit_external(
    activity_title: str = Form(alias="activityTitle", max_length=255),
    org_name: str = Form(alias="orgName", max_length=200),
    place: str = Form("", max_length=255),
    category: s.Category = Form(),
    day: date = Form(alias="date"),
    start_time: str = Form(alias="startTime", pattern=s.HHMM),
    end_time: str = Form(alias="endTime", pattern=s.HHMM),
    certificates: list[UploadFile] | None = File(None),
    certificate: UploadFile | None = File(None),  # 예전 클라이언트(한 장) 호환
    user: m.User = Depends(require_youth),
    db: Session = Depends(get_db),
):
    """1365 등 외부 봉사 → 확인서(여러 장) 첨부 기록. 우리 공고가 없으므로 activity_id NULL, 활동 정보는 participation_details.
    상태는 PENDING(화면: 검증 대기). 관리자가 검증하기 전까지 이력서·집계에는 반영되지 않음. 가중치 1.0"""
    title, org, place = activity_title.strip(), org_name.strip(), place.strip()
    if not title or not org:
        raise HTTPException(400, "활동명과 기관명을 입력해 주세요.")
    if not place:
        raise HTTPException(400, "활동 장소를 입력해 주세요.")
    if day > today_kst():
        raise HTTPException(400, "미래 날짜의 기록은 제출할 수 없습니다.")
    start = at_kst(day, time.fromisoformat(start_time))
    end = at_kst(day, time.fromisoformat(end_time))
    mins = minutes_between(start, end)
    if not 30 <= mins <= 12 * 60:
        raise HTTPException(400, "활동 시간은 0.5~12시간이어야 합니다.")

    uploads = [f for f in [*(certificates or []), *([certificate] if certificate else [])] if f is not None and f.filename]
    if not uploads:
        raise HTTPException(400, "1365 활동확인서를 첨부해 주세요.")
    if len(uploads) > MAX_CERT_FILES:
        raise HTTPException(400, f"활동확인서는 최대 {MAX_CERT_FILES}장까지 첨부할 수 있습니다.")
    files = [await _read_certificate(f) for f in uploads]

    # 같은 날 같은 활동명으로 반려되지 않은 확인서 기록이 있으면 중복
    day_start = at_kst(day, time(0, 0))
    dup = db.scalar(
        select(func.count()).select_from(m.Participation)
        .join(m.ParticipationDetail, m.ParticipationDetail.participation_id == m.Participation.participation_id)
        .where(
            m.Participation.user_id == user.user_id, m.Participation.activity_id.is_(None), m.Participation.status != "REJECTED",
            m.Participation.started_at >= day_start, m.Participation.started_at < day_start + timedelta(days=1),
            m.ParticipationDetail.external_title == title,
        )
    )
    if dup:
        raise HTTPException(409, "같은 날짜에 같은 활동의 확인서를 이미 제출했습니다.")

    p = m.Participation(
        user_id=user.user_id, activity_id=None, started_at=start, ended_at=end, record_source="1365", status="PENDING",
        verification_method="OFFICIAL_SITE", verification_status="PENDING",
    )
    p.details = m.ParticipationDetail(
        note="", external_title=title, external_org_name=org, external_category=category, external_place=place,
        certificate_name=files[0][0],
    )
    db.add(p)
    db.flush()

    # 파일은 비공개 저장소에 임의 이름으로 저장 (원래 파일명은 경로에 쓰지 않음). DB 에는 상대 경로 + 표시용 원래 이름
    written: list[Path] = []
    try:
        for original, ext, data in files:
            key = f"evidence/{p.participation_id}/{uuid.uuid4().hex}{ext}"
            path = Path(settings.upload_dir) / key
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            written.append(path)
            db.add(m.EvidenceDocument(participation_id=p.participation_id, document_type="1365_CERT", private_storage_key=key, original_name=original))
    except OSError:
        db.rollback()
        for path in written:
            path.unlink(missing_ok=True)
        raise HTTPException(500, "확인서를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.") from None
    # 제출 시점 스냅샷: 분야 단가 × 1.0 (외부 활동은 가중치 미적용)
    rate = CATEGORY_RATE[category]
    db.add(m.SocialValueCalculation(
        participation_id=p.participation_id, rule_id=_current_rule(db).rule_id,
        hourly_rate_snapshot=Decimal(rate), weight_snapshot=Decimal("1.00"),
        estimated_value_krw=Decimal(round(mins / 60 * rate)),
    ))
    try:
        db.commit()
    except Exception:
        db.rollback()
        for path in written:  # DB 저장에 실패하면 파일도 지움
            path.unlink(missing_ok=True)
        raise
    db.refresh(p)
    return participations_out(db, [p])[0]


@router.post("/me/participations/{participation_id}/resubmit", response_model=s.ParticipationOut)
async def resubmit_external(
    participation_id: str,
    activity_title: str = Form(alias="activityTitle", max_length=255),
    org_name: str = Form(alias="orgName", max_length=200),
    place: str = Form("", max_length=255),
    category: s.Category = Form(),
    day: date = Form(alias="date"),
    start_time: str = Form(alias="startTime", pattern=s.HHMM),
    end_time: str = Form(alias="endTime", pattern=s.HHMM),
    certificates: list[UploadFile] | None = File(None),
    user: m.User = Depends(require_youth),
    db: Session = Depends(get_db),
):
    """반려된 1365 확인서 기록을 고쳐 다시 제출 (2026-12-03 사용자 지시) — 같은 기록을 검증 대기(PENDING)로 되돌림.
    확인서를 새로 첨부하면 이전 확인서를 모두 바꾸고, 첨부하지 않으면 이전 확인서를 그대로 씀"""
    p = db.scalars(
        select(m.Participation).where(m.Participation.participation_id == parse_uuid(participation_id)).with_for_update(of=m.Participation)
    ).unique().first()
    if p is None or p.user_id != user.user_id:
        raise HTTPException(404, "기록을 찾을 수 없습니다.")
    if p.record_source == "GREENSTEP":
        raise HTTPException(400, "GreenStep 공고 기록은 기관이 확인합니다. 1365 확인서 기록만 다시 제출할 수 있습니다.")
    if p.status != "REJECTED":
        raise HTTPException(400, "반려된 기록만 고쳐서 다시 제출할 수 있습니다.")
    title, org, place = activity_title.strip(), org_name.strip(), place.strip()
    if not title or not org:
        raise HTTPException(400, "활동명과 기관명을 입력해 주세요.")
    if not place:
        raise HTTPException(400, "활동 장소를 입력해 주세요.")
    if day > today_kst():
        raise HTTPException(400, "미래 날짜의 기록은 제출할 수 없습니다.")
    start = at_kst(day, time.fromisoformat(start_time))
    end = at_kst(day, time.fromisoformat(end_time))
    mins = minutes_between(start, end)
    if not 30 <= mins <= 12 * 60:
        raise HTTPException(400, "활동 시간은 0.5~12시간이어야 합니다.")
    uploads = [f for f in (certificates or []) if f is not None and f.filename]
    if len(uploads) > MAX_CERT_FILES:
        raise HTTPException(400, f"활동확인서는 최대 {MAX_CERT_FILES}장까지 첨부할 수 있습니다.")
    files = [await _read_certificate(f) for f in uploads]
    old_docs = list(db.scalars(select(m.EvidenceDocument).where(m.EvidenceDocument.participation_id == p.participation_id)))
    if not files and not old_docs:
        raise HTTPException(400, "1365 활동확인서를 첨부해 주세요.")

    day_start = at_kst(day, time(0, 0))
    dup = db.scalar(
        select(func.count()).select_from(m.Participation)
        .join(m.ParticipationDetail, m.ParticipationDetail.participation_id == m.Participation.participation_id)
        .where(
            m.Participation.user_id == user.user_id, m.Participation.activity_id.is_(None), m.Participation.status != "REJECTED",
            m.Participation.participation_id != p.participation_id,
            m.Participation.started_at >= day_start, m.Participation.started_at < day_start + timedelta(days=1),
            m.ParticipationDetail.external_title == title,
        )
    )
    if dup:
        raise HTTPException(409, "같은 날짜에 같은 활동의 확인서를 이미 제출했습니다.")

    p.started_at, p.ended_at = start, end
    p.status, p.verification_status = "PENDING", "PENDING"
    p.approved_minutes = None
    p.approved_at = None
    d = p.details or m.ParticipationDetail(note="")
    p.details = d
    d.external_title, d.external_org_name, d.external_category, d.external_place = title, org, category, place
    d.reject_reason = None
    d.reviewed_at = None
    d.reviewed_by = None
    d.verified_work = d.verified_place = d.verified_org = None
    d.submitted_at = datetime.now(KST)

    written: list[Path] = []
    stale: list[Path] = []
    if files:
        d.certificate_name = files[0][0]
        for doc in old_docs:
            stale.append(Path(settings.upload_dir) / doc.private_storage_key)
            db.delete(doc)
        try:
            for original, ext, data in files:
                key = f"evidence/{p.participation_id}/{uuid.uuid4().hex}{ext}"
                path = Path(settings.upload_dir) / key
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
                written.append(path)
                db.add(m.EvidenceDocument(participation_id=p.participation_id, document_type="1365_CERT", private_storage_key=key, original_name=original))
        except OSError:
            db.rollback()
            for path in written:
                path.unlink(missing_ok=True)
            raise HTTPException(500, "확인서를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.") from None
    rate = CATEGORY_RATE[category]
    db.add(m.SocialValueCalculation(  # 다시 제출한 시점의 단가 × 1.0
        participation_id=p.participation_id, rule_id=_current_rule(db).rule_id,
        hourly_rate_snapshot=Decimal(rate), weight_snapshot=Decimal("1.00"),
        estimated_value_krw=Decimal(round(mins / 60 * rate)),
    ))
    try:
        db.commit()
    except Exception:
        db.rollback()
        for path in written:
            path.unlink(missing_ok=True)
        raise
    for path in stale:  # 바뀐 이전 확인서 파일 정리
        path.unlink(missing_ok=True)
    db.refresh(p)
    return participations_out(db, [p])[0]


# ───────── 봉사 이력서 ─────────


FEATURED_MAX = 3  # 03 수행 업무 대표 활동 수 (web/src/lib/resume.ts FEATURED_MAX)


def _activity_key(card: s.ResumeActivityOut) -> str:
    """이력서 활동 묶음 키 — 공고 id, 공고 없는 기록은 "활동명|기관명" (web resumeActivityKey 와 같은 규칙)"""
    return card.activity_id or f"{card.title}|{card.org_name}"


def _build_resume(
    db: Session, user: m.User, confirm_no: str, issued_at: datetime, featured: list[str] | None = None
) -> tuple[s.ResumeDocOut, int]:
    """승인 기록을 공고별로 묶어 이력서 내용을 만든다. (이력서, 총 승인 분)"""
    rows = _my_records(db, user)
    approved = sorted((p for p in rows if p.status == "APPROVED"), key=lambda p: p.started_at)
    rejected = [p for p in rows if p.status == "REJECTED"]
    pending = [p for p in rows if p.status == "PENDING"]
    if not approved:
        raise HTTPException(400, "기관 승인을 받은 활동 기록이 없어 봉사 이력서를 발급할 수 없습니다.")
    calcs = _latest_calcs(db, [p.participation_id for p in approved])

    groups: dict[uuid.UUID | None, list[m.Participation]] = {}
    for p in approved:
        groups.setdefault(p.activity_id, []).append(p)

    cards: list[s.ResumeActivityOut] = []
    total_minutes = 0
    for recs in groups.values():
        a = recs[0].activity
        d = a.details if a else None
        org = a.organization if a else None
        minutes = sum(_minutes(p) for p in recs)
        total_minutes += minutes
        rate, weight, _ = _snapshot(recs[0], calcs.get(recs[0].participation_id))
        approved_dates = [_kst(p.approved_at).date() for p in recs if p.approved_at]
        external = recs[0].record_source != "GREENSTEP"
        cards.append(
            s.ResumeActivityOut(
                activity_id=str(a.activity_id) if a else None,
                title=record_title(recs[0]),
                category=record_category(recs[0]),
                org_name=record_org(recs[0]),
                org_type=org.organization_type if org else None,
                address=record_place(recs[0]),
                description=a.description if a else "",
                summary=d.summary if d else "",
                target_group=d.target_group if d else "",
                tasks=d.tasks if d else record_work(recs[0]),
                hours_per_session=float(d.hours_per_session) if d else 0,
                difficulty_reason=d.difficulty_reason if d else None,
                sessions=len(recs),
                hours=minutes / 60,
                value=sum(_snapshot(p, calcs.get(p.participation_id))[2] for p in recs),
                rate=rate,
                weight=weight,
                first_date=_kst(recs[0].started_at).date(),
                last_date=_kst(recs[-1].started_at).date(),
                last_approved_at=max(approved_dates) if approved_dates else None,
                verified_by="GREENSTEP" if external else "ORG",
            )
        )
    cards.sort(key=lambda c: c.first_date)

    # 승인 기록 전체 (한 건 = 이력서 04 카드 한 장, 날짜순)
    records = []
    for p in approved:
        a = p.activity
        rate, weight, value = _snapshot(p, calcs.get(p.participation_id))
        start, end = _kst(p.started_at), _kst(p.ended_at)
        records.append(
            s.ResumeRecordOut(
                participation_id=str(p.participation_id), activity_id=str(p.activity_id) if p.activity_id else None,
                rate=rate, date=start.date(),
                start_time=start.strftime("%H:%M"), end_time=end.strftime("%H:%M"),
                activity_title=record_title(p),
                org_name=record_org(p),
                category=record_category(p),
                hours=_minutes(p) / 60, weight=weight, value=value,
                approved_at=_kst(p.approved_at).date() if p.approved_at else None,
                place=record_place(p), work=record_work(p),
                verified_by="GREENSTEP" if p.record_source != "GREENSTEP" else "ORG",
            )
        )

    keys = {_activity_key(c) for c in cards}
    picked = [k for k in dict.fromkeys(featured or []) if k in keys][:FEATURED_MAX]

    total_hours = total_minutes / 60
    weighted_hours = sum(c.hours for c in cards if c.weight > 1)
    profile = user.profile
    doc = s.ResumeDocOut(
        confirm_no=confirm_no,
        issued_at=issued_at,
        user=s.ResumeUserOut(
            name=user.name, email=user.email,
            school=profile.school if profile else "",
        ),
        activities=cards,
        total_hours=total_hours,
        total_value=sum(c.value for c in cards),
        sessions=len(approved),
        org_count=len({c.org_name for c in cards}),
        weighted_share=weighted_hours / total_hours if total_hours else 0,
        approval_rate=len(approved) / (len(approved) + len(rejected)),
        rejected_count=len(rejected),
        pending_count=len(pending),
        period_start=min(c.first_date for c in cards),
        period_end=max(c.last_date for c in cards),
        participation_ids=[str(p.participation_id) for p in approved],
        records=records,
        featured=picked,
    )
    return doc, total_minutes


def _new_confirm_no(db: Session, year: int) -> str:
    """GSR-연도-순번(그해 발급 순서)-임의 코드 4자리"""
    issued = db.scalar(
        select(func.count()).select_from(m.ResumeDocument).where(m.ResumeDocument.confirm_no.like(f"GSR-{year}-%"))
    ) or 0
    seq = min(issued + 1, 9999)
    code = "".join(secrets.choice(CODE_CHARS) for _ in range(4))
    return f"GSR-{year}-{seq:04d}-{code}"


def _resume_free_left(db: Session, user_id: uuid.UUID) -> int:
    """무료 재발급 남은 횟수 — 발급본을 순서대로 보며 결제한 발급본이면 3으로 채우고, 무료 발급본이면 1 뺌"""
    docs = db.scalars(
        select(m.ResumeDocument.resume_id).where(m.ResumeDocument.user_id == user_id).order_by(m.ResumeDocument.issued_at)
    ).all()
    paid = set(db.scalars(select(m.Payment.target_id).where(m.Payment.user_id == user_id, m.Payment.kind == "RESUME")).all())
    left = 0
    for rid in docs:
        left = RESUME_FREE_REISSUES if rid in paid else max(0, left - 1)
    return left


@router.get("/me/resume/quota", response_model=s.ResumeQuotaOut)
def resume_quota(user: m.User = Depends(require_youth), db: Session = Depends(get_db)):
    return s.ResumeQuotaOut(free_left=_resume_free_left(db, user.user_id), price=RESUME_PRICE)


@router.get("/me/resume", response_model=s.ResumeDocOut | None)
def latest_resume(user: m.User = Depends(require_youth), db: Session = Depends(get_db)):
    r = db.scalar(
        select(m.ResumeDocument).where(m.ResumeDocument.user_id == user.user_id).order_by(m.ResumeDocument.issued_at.desc()).limit(1)
    )
    return s.ResumeDocOut.model_validate(r.snapshot) if r else None


@router.post("/me/resume", response_model=s.ResumeDocOut)
def issue_resume(body: s.ResumeIssueIn, user: m.User = Depends(require_youth), db: Session = Depends(get_db)):
    # 같은 사람이 동시에 발급해 무료 횟수를 넘겨 쓰지 않도록 사용자 행 잠금
    db.execute(select(m.User.user_id).where(m.User.user_id == user.user_id).with_for_update())
    free = _resume_free_left(db, user.user_id) > 0
    if not free and body.payment_method is None:
        raise HTTPException(402, "무료 재발급 3번을 모두 사용했습니다. 결제(3,000원) 후 발급할 수 있습니다.")
    issued_at = datetime.now(KST)
    for _ in range(5):  # 확인번호가 겹치면(드묾) 새 코드로 다시 시도
        confirm_no = _new_confirm_no(db, issued_at.year)
        doc, minutes = _build_resume(db, user, confirm_no, issued_at, body.featured)
        r = m.ResumeDocument(
            user_id=user.user_id, confirm_no=confirm_no, total_minutes=minutes, total_value_krw=round(doc.total_value, 2),
            snapshot=doc.model_dump(by_alias=True, mode="json"), issued_at=issued_at,
        )
        db.add(r)
        try:
            db.flush()
            if not free:  # 결제 발급 (목업 결제 3,000원) → 이후 재발급 3번 무료
                db.add(m.Payment(user_id=user.user_id, kind="RESUME", target_id=r.resume_id, amount_krw=RESUME_PRICE,
                                 method=body.payment_method, paid_at=issued_at))
            db.commit()
            return doc
        except IntegrityError:
            db.rollback()
    raise HTTPException(500, "확인번호를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.")


# ───────── 관심 활동 ─────────


@router.get("/me/saved", response_model=list[s.ActivityOut])
def saved_list(user: m.User = Depends(require_youth), db: Session = Depends(get_db)):
    """저장한 순서(최근 먼저). 승인 전·임시저장 공고는 빼고 보여 줌"""
    rows = db.scalars(
        select(m.Activity)
        .join(m.SavedActivity, m.SavedActivity.activity_id == m.Activity.activity_id)
        .where(m.SavedActivity.user_id == user.user_id, m.Activity.status.in_(("RECRUITING", "CLOSED", "CANCELLED")))
        .order_by(m.SavedActivity.created_at.desc())
    ).unique()
    return [activity_out(a) for a in rows]


@router.put("/me/saved/{activity_id}", status_code=204)
def saved_add(activity_id: str, user: m.User = Depends(require_youth), db: Session = Depends(get_db)) -> None:
    aid = parse_uuid(activity_id)
    a = db.get(m.Activity, aid)
    if a is None or a.status not in ("RECRUITING", "CLOSED", "CANCELLED"):
        raise HTTPException(404, "활동을 찾을 수 없습니다.")
    if db.get(m.SavedActivity, (user.user_id, aid)) is None:
        db.add(m.SavedActivity(user_id=user.user_id, activity_id=aid))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()


@router.delete("/me/saved/{activity_id}", status_code=204)
def saved_remove(activity_id: str, user: m.User = Depends(require_youth), db: Session = Depends(get_db)) -> None:
    row = db.get(m.SavedActivity, (user.user_id, parse_uuid(activity_id)))
    if row is not None:
        db.delete(row)
        db.commit()


# ───────── 확인번호 진위 조회 (누구나) ─────────


def _mask(name: str) -> str:
    """김지원 → 김*원, 이훈 → 이* (web/src/lib/format.ts maskName 과 같은 규칙)"""
    if len(name) <= 1:
        return name
    if len(name) == 2:
        return name[0] + "*"
    return name[0] + "*" * (len(name) - 2) + name[-1]


@router.get("/verify/{confirm_no}", response_model=s.VerifyResultOut)
def verify(confirm_no: str, db: Session = Depends(get_db)):
    """봉사 이력서(GSR-…: 마스킹 이름) · ESG 경영 보고서(GS-…: 기관명). 발행 시점 스냅샷 기준"""
    key = confirm_no.strip().upper()
    rep = db.scalar(select(m.EsgReport).where(m.EsgReport.confirm_no == key, m.EsgReport.status == "PUBLISHED"))
    if rep is not None:
        snap = s.ReportSnapshotOut.model_validate(rep.snapshot)
        return s.VerifyResultOut(
            kind="CSR", confirm_no=rep.confirm_no, title=snap.org_name, year=rep.year,
            total_value=snap.total_value, total_hours=snap.total_hours, issued_at=rep.published_at, version=rep.version,
        )
    r = db.scalar(select(m.ResumeDocument).where(m.ResumeDocument.confirm_no == key))
    if r is None:
        raise HTTPException(404, NO_RESUME)
    doc = s.ResumeDocOut.model_validate(r.snapshot)
    issued: date = _kst(r.issued_at).date()
    return s.VerifyResultOut(
        kind="RESUME", confirm_no=r.confirm_no, title=_mask(doc.user.name), year=issued.year,
        total_value=float(r.total_value_krw), total_hours=r.total_minutes / 60, issued_at=r.issued_at,
    )
