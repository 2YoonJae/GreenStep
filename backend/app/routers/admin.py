"""관리자 API (/api/v1/admin) — 관리자 계정(admin_accounts)만

- 현황: 회원·기관 수, 공고 승인 대기, 1365 확인서 검증 대기, 결제 합계
- 청년: 목록 · 상세(개인정보 · 신청 · 활동 기록 · 발급한 봉사 이력서 · 결제) · 이용 정지/해제
- 기관: 기관 등록(기관 정보 입력 → 랜덤 기관 코드 키 발급) · 수정 · 키 재발급 · 직원(개인정보) 해제
         · 공고 · ESG 데이터(연도별 집계) · ESG 경영 보고서 · 신청자 활동 확인(기관 대신 승인/반려)
- 공고 심사: 기관이 게시 요청한 공고(PENDING) 승인 → RECRUITING (가산 항목 확정) / 반려(사유)
  모집 중 공고의 가산 항목을 기관이 바꾸면(weight_status CANDIDATE) 「가중치 재확인」 — 승인 = 가중치 확정, 반려 = 가산 신청 반려(1.0)
- 1365 활동확인서 심사: 확인서 사진을 보고 청년 제출 정보(봉사 제목 · 활동 분야 · 수요처 · 활동일 · 시간)를 고치고
  활동 장소 · 확인 기관을 직접 적어 승인(이력서 반영) / 반려(사유)
- 회원 개인정보 보기 · 수정 · 삭제(탈퇴 처리 = 익명화) — 청년 · 기관 직원(전체 직원 목록 GET /admin/members)
- 고객지원: 공지사항 · 자주 묻는 질문 추가 · 수정 · 삭제
"""
import secrets
from datetime import datetime, time, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models as m
from app import schemas as s
from app.config import settings
from app.db import get_db
from app.deps import activity_out, dates_out, member_out, org_out, parse_uuid, require_admin, user_out
from app.routers.auth import _check_password, anonymize_user
from app.routers.public import faq_out, notice_out
from app.security import hash_password
from app.domain import CATEGORY_RATE, weight_of
from app.records import at_kst, current_rule, kst, latest_calcs, minutes_between, participations_out, today_kst
from app.routers.org import applicants_of, decide, lock_record, record_for
from app.routers.reports import build_snapshot, report_out

router = APIRouter(prefix="/admin")

CODE_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"  # 헷갈리는 0·O·1·I 제외


def _key_code() -> str:
    """GS-XXXX-XXXX (임의 8자리)"""
    part = lambda: "".join(secrets.choice(CODE_CHARS) for _ in range(4))  # noqa: E731
    return f"GS-{part()}-{part()}"


# ───────── 현황 ─────────


@router.get("/overview", response_model=s.AdminOverviewOut)
def overview(_: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    row = db.execute(text(
        """
        SELECT
          (SELECT COUNT(*) FROM users u JOIN user_profiles p ON p.user_id = u.user_id WHERE u.account_status <> 'WITHDRAWN') AS youth,
          (SELECT COUNT(*) FROM organizations) AS orgs,
          (SELECT COUNT(*) FROM org_members WHERE membership_status = 'ACTIVE') AS members,
          (SELECT COUNT(*) FROM activities a LEFT JOIN activity_details d ON d.activity_id = a.activity_id
            WHERE a.status = 'PENDING' OR (a.status = 'RECRUITING' AND d.weight_status = 'CANDIDATE')) AS pending_activities,
          (SELECT COUNT(*) FROM participations WHERE status = 'PENDING' AND record_source <> 'GREENSTEP') AS pending_external,
          (SELECT COALESCE(SUM(approved_minutes), 0) / 60.0 FROM participations WHERE status = 'APPROVED') AS hours,
          (SELECT COALESCE(SUM(v.estimated_value_krw), 0) FROM participations p
             LEFT JOIN LATERAL (SELECT estimated_value_krw FROM social_value_calculations c
                                WHERE c.participation_id = p.participation_id ORDER BY c.calculated_at DESC LIMIT 1) v ON true
             WHERE p.status = 'APPROVED') AS value,
          (SELECT COUNT(*) FROM payments WHERE status = 'PAID') AS pay_count,
          (SELECT COALESCE(SUM(amount_krw), 0) FROM payments WHERE status = 'PAID') AS pay_total
        """
    )).one()
    return s.AdminOverviewOut(
        youth_count=row.youth, org_count=row.orgs, member_count=row.members, pending_activities=row.pending_activities,
        pending_external=row.pending_external, total_hours=float(row.hours), total_value=float(row.value),
        payment_count=row.pay_count, payment_total=int(row.pay_total),
    )


# ───────── 청년 ─────────


def _youth(db: Session, user_id: str) -> m.User:
    u = db.get(m.User, parse_uuid(user_id))
    if u is None or u.profile is None:
        raise HTTPException(404, "청년 회원을 찾을 수 없습니다.")
    return u


@router.get("/youth", response_model=list[s.AdminYouthRowOut])
def youth_list(_: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    users = list(db.scalars(
        select(m.User).join(m.UserProfile, m.UserProfile.user_id == m.User.user_id)
        .where(m.User.account_status != "WITHDRAWN").order_by(m.User.created_at.desc())
    ).unique())
    stats = {r.user_id: r for r in db.execute(text(
        """
        SELECT p.user_id,
               COALESCE(SUM(p.approved_minutes) FILTER (WHERE p.status = 'APPROVED'), 0) / 60.0 AS hours,
               COALESCE(SUM(v.estimated_value_krw) FILTER (WHERE p.status = 'APPROVED'), 0) AS value,
               COUNT(*) AS records,
               COUNT(*) FILTER (WHERE p.status = 'PENDING' AND p.record_source <> 'GREENSTEP') AS ext
        FROM participations p
        LEFT JOIN LATERAL (SELECT estimated_value_krw FROM social_value_calculations c
                           WHERE c.participation_id = p.participation_id ORDER BY c.calculated_at DESC LIMIT 1) v ON true
        WHERE p.status <> 'DRAFT'
        GROUP BY p.user_id
        """
    ))}
    resumes = dict(db.execute(select(m.ResumeDocument.user_id, func.count()).group_by(m.ResumeDocument.user_id)).all())
    out = []
    for u in users:
        st = stats.get(u.user_id)
        out.append(s.AdminYouthRowOut(
            user=user_out(u), approved_hours=float(st.hours) if st else 0, approved_value=float(st.value) if st else 0,
            record_count=st.records if st else 0, pending_external=st.ext if st else 0, resume_count=resumes.get(u.user_id, 0),
        ))
    return out


@router.get("/youth/{user_id}", response_model=s.AdminYouthDetailOut)
def youth_detail(user_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    u = _youth(db, user_id)
    apps = db.scalars(select(m.Application).where(m.Application.user_id == u.user_id).order_by(m.Application.applied_at.desc())).unique()
    recs = list(db.scalars(
        select(m.Participation).where(m.Participation.user_id == u.user_id, m.Participation.status != "DRAFT")
        .order_by(m.Participation.started_at.desc())
    ).unique())
    resumes = db.scalars(select(m.ResumeDocument).where(m.ResumeDocument.user_id == u.user_id).order_by(m.ResumeDocument.issued_at.desc()))
    pays = db.scalars(select(m.Payment).where(m.Payment.user_id == u.user_id).order_by(m.Payment.paid_at.desc()))
    saved = db.scalar(select(func.count()).select_from(m.SavedActivity).where(m.SavedActivity.user_id == u.user_id)) or 0
    return s.AdminYouthDetailOut(
        user=user_out(u),
        applications=[
            s.ApplicationViewOut(
                id=str(a.application_id), activity_id=str(a.activity_id), user_id=str(a.user_id),
                status="CANCELLED" if a.status in ("CANCELLED", "REJECTED") else "APPLIED", created_at=a.applied_at,
                activity=activity_out(a.activity), dates=dates_out(a),
            )
            for a in apps
        ],
        participations=participations_out(db, recs),
        resumes=[
            s.AdminResumeRowOut(confirm_no=r.confirm_no, issued_at=r.issued_at, total_hours=r.total_minutes / 60, total_value=float(r.total_value_krw))
            for r in resumes
        ],
        saved_count=saved,
        payments=[s.AdminPaymentOut(id=str(x.payment_id), kind=x.kind, amount_krw=x.amount_krw, method=x.method, paid_at=x.paid_at) for x in pays],
    )


@router.patch("/users/{user_id}/status", status_code=204)
def set_user_status(user_id: str, body: s.UserStatusIn, admin: m.User = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    """청년·기관 직원 계정 이용 정지 / 해제 (탈퇴 계정은 변경 불가)"""
    u = db.get(m.User, parse_uuid(user_id))
    if u is None or u.account_status == "WITHDRAWN":
        raise HTTPException(404, "회원을 찾을 수 없습니다.")
    if u.user_id == admin.user_id or db.get(m.AdminAccount, u.user_id):
        raise HTTPException(400, "관리자 계정은 바꿀 수 없습니다.")
    u.account_status = body.status
    db.commit()


def _email_free(db: Session, email: str, user_id) -> str:
    email = email.strip().lower()
    dup = db.scalar(select(m.User).where(m.User.email == email, m.User.user_id != user_id))
    if dup:
        raise HTTPException(409, "이미 다른 회원이 쓰는 이메일입니다.")
    return email


def _set_password(user: m.User, new_password: str) -> None:
    if new_password:
        _check_password(new_password)
        user.password_hash = hash_password(new_password)


@router.patch("/youth/{user_id}", response_model=s.UserOut)
def youth_update(user_id: str, body: s.AdminYouthIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """청년 회원 정보 수정 (이름 · 이메일 · 학교 · 거주 지역 · 비밀번호)"""
    u = _youth(db, user_id)
    if u.account_status == "WITHDRAWN":
        raise HTTPException(400, "탈퇴한 회원은 수정할 수 없습니다.")
    u.email = _email_free(db, body.email, u.user_id)
    u.name = body.name.strip()
    u.profile.school = body.school.strip()
    u.profile.residence_region = body.residence_region
    u.profile.residence_city = body.residence_city.strip()
    _set_password(u, body.new_password)
    db.commit()
    db.refresh(u)
    return user_out(u)


@router.delete("/users/{user_id}", status_code=204)
def user_delete(user_id: str, admin: m.User = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    """회원 계정 삭제 — 회원 탈퇴와 같은 처리(개인정보 익명화, 기록 수치는 남김)"""
    u = db.get(m.User, parse_uuid(user_id))
    if u is None or u.account_status == "WITHDRAWN":
        raise HTTPException(404, "회원을 찾을 수 없습니다.")
    if u.user_id == admin.user_id or db.get(m.AdminAccount, u.user_id):
        raise HTTPException(400, "관리자 계정은 삭제할 수 없습니다.")
    anonymize_user(db, u)
    db.commit()


@router.get("/resumes/{confirm_no}", response_model=s.ResumeDocOut)
def resume(confirm_no: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    r = db.scalar(select(m.ResumeDocument).where(m.ResumeDocument.confirm_no == confirm_no.strip().upper()))
    if r is None:
        raise HTTPException(404, "발급본을 찾을 수 없습니다.")
    return s.ResumeDocOut.model_validate(r.snapshot)


# ───────── 기관 ─────────


def _org(db: Session, org_id: str) -> m.Organization:
    o = db.get(m.Organization, parse_uuid(org_id))
    if o is None:
        raise HTTPException(404, "기관을 찾을 수 없습니다.")
    return o


def _org_detail(db: Session, o: m.Organization) -> s.AdminOrgDetailOut:
    key = db.scalar(select(m.OrganizationKey).where(m.OrganizationKey.organization_id == o.organization_id))
    members = db.scalars(
        select(m.OrgMember).where(m.OrgMember.organization_id == o.organization_id).order_by(m.OrgMember.joined_at)
    ).unique()
    acts = db.scalars(
        select(m.Activity).where(m.Activity.organization_id == o.organization_id).order_by(m.Activity.updated_at.desc())
    ).unique()
    reps = db.scalars(
        select(m.EsgReport).where(m.EsgReport.organization_id == o.organization_id)
        .order_by(m.EsgReport.year.desc(), m.EsgReport.version.desc())
    ).unique()
    return s.AdminOrgDetailOut(
        org=org_out(o), key_code=key.key_code if key else None, key_issued_at=key.issued_at if key else None,
        key_used_at=key.used_at if key else None,
        members=[member_out(mb) for mb in members], activities=[activity_out(a) for a in acts], reports=[report_out(r) for r in reps],
    )


def _biz(raw: str) -> str:
    biz = "".join(ch for ch in raw if ch.isdigit())
    if len(biz) != 10:
        raise HTTPException(400, "사업자등록번호 10자리를 입력해 주세요.")
    return biz


def _issue_key(db: Session, o: m.Organization) -> None:
    """기존 키를 지우고 새 임의 키 발급 (organizations.business_api_key 사본도 갱신)"""
    db.query(m.OrganizationKey).filter(m.OrganizationKey.organization_id == o.organization_id).delete()
    db.flush()
    for _ in range(10):
        code = _key_code()
        if db.get(m.OrganizationKey, code) is None:
            break
    db.add(m.OrganizationKey(key_code=code, organization_id=o.organization_id, used_at=None))
    o.business_api_key = code


@router.get("/orgs", response_model=list[s.AdminOrgRowOut])
def org_list(_: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    orgs = list(db.scalars(select(m.Organization).order_by(m.Organization.created_at.desc())).unique())
    keys = dict(db.execute(select(m.OrganizationKey.organization_id, m.OrganizationKey.key_code)).all())
    members = dict(db.execute(
        select(m.OrgMember.organization_id, func.count()).where(m.OrgMember.membership_status == "ACTIVE").group_by(m.OrgMember.organization_id)
    ).all())
    acts = {r.organization_id: r for r in db.execute(
        select(m.Activity.organization_id, func.count().label("n"), func.count().filter(m.Activity.status == "PENDING").label("pending"))
        .where(m.Activity.organization_id.is_not(None)).group_by(m.Activity.organization_id)
    )}
    reps = dict(db.execute(select(m.EsgReport.organization_id, func.count()).group_by(m.EsgReport.organization_id)).all())
    return [
        s.AdminOrgRowOut(
            org=org_out(o), key_code=keys.get(o.organization_id), member_count=members.get(o.organization_id, 0),
            activity_count=acts[o.organization_id].n if o.organization_id in acts else 0,
            pending_activities=acts[o.organization_id].pending if o.organization_id in acts else 0,
            report_count=reps.get(o.organization_id, 0),
        )
        for o in orgs
    ]


@router.post("/orgs", response_model=s.AdminOrgDetailOut, status_code=201)
def org_create(body: s.AdminOrgIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """기관 등록 — 기관이 먼저 연락해 온 뒤 관리자가 기관 정보를 입력하고 기관 코드 키를 발급. 바로 이용 가능(APPROVED)"""
    biz = _biz(body.business_no)
    if db.scalar(select(m.Organization).where(m.Organization.business_no == biz)):
        raise HTTPException(409, "이미 등록된 사업자등록번호입니다.")
    o = m.Organization(
        name=body.name.strip(), organization_type=body.organization_type, business_no=biz, address=body.address.strip(),
        contact_email=body.contact_email.strip().lower(), verification_status=body.verification_status,
    )
    o.profile = m.OrganizationProfile(intro="")  # 기관 소개는 첫 직원이 가입할 때 입력
    db.add(o)
    try:
        db.flush()
        _issue_key(db, o)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "이미 등록된 기관입니다.") from None
    db.refresh(o)
    return _org_detail(db, o)


@router.get("/orgs/{org_id}", response_model=s.AdminOrgDetailOut)
def org_detail(org_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    return _org_detail(db, _org(db, org_id))


@router.patch("/orgs/{org_id}", response_model=s.AdminOrgDetailOut)
def org_update(org_id: str, body: s.AdminOrgIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    o = _org(db, org_id)
    biz = _biz(body.business_no)
    dup = db.scalar(select(m.Organization).where(m.Organization.business_no == biz, m.Organization.organization_id != o.organization_id))
    if dup:
        raise HTTPException(409, "이미 등록된 사업자등록번호입니다.")
    o.name, o.organization_type, o.business_no = body.name.strip(), body.organization_type, biz
    o.address, o.contact_email = body.address.strip(), body.contact_email.strip().lower()
    o.verification_status = body.verification_status
    if body.intro is not None:
        if o.profile is None:
            o.profile = m.OrganizationProfile(intro="")
        o.profile.intro = body.intro.strip()
    db.commit()
    db.refresh(o)
    return _org_detail(db, o)


@router.post("/orgs/{org_id}/key", response_model=s.AdminOrgDetailOut)
def org_reissue_key(org_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """키 재발급 — 예전 키로는 더 가입할 수 없음 (이미 가입한 직원은 그대로)"""
    o = _org(db, org_id)
    _issue_key(db, o)
    db.commit()
    db.refresh(o)
    return _org_detail(db, o)


@router.get("/members", response_model=list[s.AdminMemberRowOut])
def member_list(_: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """전체 기관 직원 목록 (개인정보 보기 · 수정 · 삭제용). 탈퇴·삭제된 계정은 뺌"""
    rows = db.scalars(
        select(m.OrgMember).join(m.User, m.User.user_id == m.OrgMember.user_id)
        .where(m.User.account_status != "WITHDRAWN").order_by(m.OrgMember.joined_at.desc())
    ).unique()
    return [s.AdminMemberRowOut(member=member_out(mb), org_name=mb.organization.name if mb.organization else "") for mb in rows]


@router.patch("/members/{member_id}", response_model=s.OrgMemberOut)
def member_update(member_id: str, body: s.AdminMemberIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """기관 직원 정보 수정 (이름 · 이메일 · 연락처 · 부서 · 직책 · 역할 · 비밀번호)"""
    mb = db.get(m.OrgMember, parse_uuid(member_id))
    if mb is None or mb.user.account_status == "WITHDRAWN":
        raise HTTPException(404, "직원을 찾을 수 없습니다.")
    u = mb.user
    u.email = _email_free(db, body.email, u.user_id)
    u.name = body.name.strip()
    mb.phone, mb.department, mb.position, mb.role = body.phone.strip(), body.department.strip(), body.position.strip(), body.role
    _set_password(u, body.new_password)
    db.commit()
    db.refresh(mb)
    return member_out(mb)


@router.delete("/members/{member_id}", status_code=204)
def member_remove(member_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    mb = db.get(m.OrgMember, parse_uuid(member_id))
    if mb is None:
        raise HTTPException(404, "직원을 찾을 수 없습니다.")
    mb.membership_status = "REMOVED"
    db.commit()


@router.get("/orgs/{org_id}/summary", response_model=s.ReportSnapshotOut)
def org_summary(org_id: str, year: int, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """기관 ESG 데이터 — 연도별 실시간 집계 (보고서와 같은 기준)"""
    return build_snapshot(db, _org(db, org_id), year)


@router.get("/reports/{report_id}", response_model=s.CsrReportOut)
def report(report_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    r = db.get(m.EsgReport, parse_uuid(report_id))
    if r is None:
        raise HTTPException(404, "보고서를 찾을 수 없습니다.")
    return report_out(r)


@router.get("/orgs/{org_id}/applicants", response_model=list[s.OrgApplicantOut])
def org_applicants(org_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    return applicants_of(db, _org(db, org_id).organization_id)


@router.post("/applications/{application_id}/records", response_model=s.ParticipationOut, status_code=201)
def record_for_applicant(application_id: str, body: s.OrgRecordIn, admin: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """기관 대신 신청자 활동을 확인해 승인/반려"""
    return record_for(db, application_id, body, admin.user_id, "MANUAL", None)


# ───────── 공고 심사 ─────────


@router.get("/activities", response_model=list[s.ActivityOut])
def activities(status: str = "", _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """GreenStep 공고 (임시저장 제외). status 로 거름. 승인 대기는 오래된 순"""
    q = select(m.Activity).where(m.Activity.source_type == "GREENSTEP", m.Activity.status != "DRAFT")
    if status == "PENDING":
        # 승인 대기 + 모집 중 공고의 가중치 재확인(기관이 가산 항목을 바꿈)
        q = q.join(m.ActivityDetail, m.ActivityDetail.activity_id == m.Activity.activity_id, isouter=True).where(
            (m.Activity.status == "PENDING") | ((m.Activity.status == "RECRUITING") & (m.ActivityDetail.weight_status == "CANDIDATE"))
        )
    elif status:
        q = q.where(m.Activity.status == status)
    q = q.order_by(m.Activity.updated_at if status == "PENDING" else m.Activity.updated_at.desc())
    return [activity_out(a) for a in db.scalars(q).unique()]


@router.post("/activities/{activity_id}/review", response_model=s.ActivityOut)
def review_activity(activity_id: str, body: s.ActivityReviewIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    a = db.scalars(
        select(m.Activity).where(m.Activity.activity_id == parse_uuid(activity_id)).with_for_update(of=m.Activity)
    ).unique().first()
    if a is None or a.source_type != "GREENSTEP":
        raise HTTPException(404, "공고를 찾을 수 없습니다.")
    d = a.details
    now = datetime.now(timezone.utc)
    if a.status == "RECRUITING" and d is not None and d.weight_status == "CANDIDATE":
        # 가중치 재확인 — 공고는 계속 게시. 승인 = 가산 항목 확정, 반려 = 가산 신청 반려(1.0, 사유는 기관에 표시)
        if body.approve:
            f = body.flags
            d.weight_difficulty, d.weight_shortage, d.weight_vulnerable = f.difficulty, f.shortage, f.vulnerable
            d.weight = weight_of(f.difficulty, f.shortage, f.vulnerable)
            d.weight_status = "CONFIRMED" if d.weight > 1 else "NONE"
            d.review_reason = None
        else:
            reason = body.reason.strip()
            if not reason:
                raise HTTPException(400, "반려 사유를 입력해 주세요.")
            d.weight_difficulty = d.weight_shortage = d.weight_vulnerable = False
            d.weight = Decimal("1.0")
            d.weight_status = "NONE"
            d.review_reason = f"[가중치 신청 반려] {reason}"
        d.reviewed_at = now
        db.commit()
        db.refresh(a)
        return activity_out(a)
    if a.status != "PENDING":
        raise HTTPException(400, "승인 대기 중인 공고만 처리할 수 있습니다.")
    if body.approve:
        f = body.flags
        d.weight_difficulty, d.weight_shortage, d.weight_vulnerable = f.difficulty, f.shortage, f.vulnerable
        d.weight = weight_of(f.difficulty, f.shortage, f.vulnerable)
        d.weight_status = "CONFIRMED" if d.weight > 1 else "NONE"
        d.review_reason = None
        a.status = "CLOSED" if a.recruit_end_date and a.recruit_end_date < today_kst() else "RECRUITING"
    else:
        reason = body.reason.strip()
        if not reason:
            raise HTTPException(400, "반려 사유를 입력해 주세요.")
        d.review_reason = reason
        a.status = "REJECTED"
    d.reviewed_at = now
    db.commit()
    db.refresh(a)
    return activity_out(a)


# ───────── 1365 활동확인서 심사 ─────────


@router.get("/external-records", response_model=list[s.ParticipationOut])
def external_records(status: str = "", _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """1365 확인서 기록. status=PENDING(검증 대기) | APPROVED | REJECTED | 빈 값 전체"""
    q = select(m.Participation).where(m.Participation.record_source != "GREENSTEP", m.Participation.status != "DRAFT")
    if status:
        q = q.where(m.Participation.status == status)
    out = participations_out(db, list(db.scalars(q).unique()))
    out.sort(key=lambda r: r.submitted_at, reverse=status != "PENDING")
    return out


def _apply_record_edits(db: Session, p: m.Participation, body: s.RecordReviewIn) -> None:
    """관리자가 확인서를 보고 고친 청년 제출 정보 반영 (승인할 때만). 비운 항목은 청년이 쓴 값 그대로.
    활동 시간·분야가 바뀌면 사회적 가치 계산 행을 새로 추가 (분야가 그대로면 제출 시점 단가 유지, 가중치 1.0)"""
    d = p.details or m.ParticipationDetail(submitted_at=p.ended_at)
    p.details = d
    title = (body.title if body.title is not None else d.external_title or "").strip()
    org_name = (body.org_name if body.org_name is not None else d.external_org_name or "").strip()
    if not title or not org_name:
        raise HTTPException(400, "봉사 제목과 수요처(기관명)를 입력해 주세요.")
    old_category = d.external_category or "environment"
    category = body.category or old_category
    start0, end0 = kst(p.started_at), kst(p.ended_at)
    day = body.date or start0.date()
    if day > today_kst():
        raise HTTPException(400, "미래 날짜의 기록은 승인할 수 없습니다.")
    start = at_kst(day, time.fromisoformat(body.start_time) if body.start_time else start0.time())
    end = at_kst(day, time.fromisoformat(body.end_time) if body.end_time else end0.time())
    mins = minutes_between(start, end)
    if not 30 <= mins <= 12 * 60:
        raise HTTPException(400, "활동 시간은 0.5~12시간이어야 합니다.")

    # 같은 청년 · 같은 날 · 같은 봉사 제목의 다른 확인서 기록(반려 제외)이 있으면 중복
    day_start = at_kst(day, time(0, 0))
    dup = db.scalar(
        select(func.count()).select_from(m.Participation)
        .join(m.ParticipationDetail, m.ParticipationDetail.participation_id == m.Participation.participation_id)
        .where(
            m.Participation.user_id == p.user_id, m.Participation.participation_id != p.participation_id,
            m.Participation.activity_id.is_(None), m.Participation.status != "REJECTED",
            m.Participation.started_at >= day_start, m.Participation.started_at < day_start + timedelta(days=1),
            m.ParticipationDetail.external_title == title,
        )
    )
    if dup:
        raise HTTPException(409, "같은 날짜에 같은 봉사 제목의 확인서 기록이 이미 있습니다.")

    old_mins = minutes_between(p.started_at, p.ended_at)
    d.external_title, d.external_org_name, d.external_category = title, org_name, category
    d.verified_work = None  # 이력서 [수행 내용] = 봉사 제목 (records.record_work)
    p.started_at, p.ended_at = start, end
    if category != old_category or mins != old_mins:
        calc = latest_calcs(db, [p.participation_id]).get(p.participation_id)
        rate = Decimal(CATEGORY_RATE[category]) if category != old_category or calc is None else calc.hourly_rate_snapshot
        db.add(m.SocialValueCalculation(
            participation_id=p.participation_id, rule_id=current_rule(db).rule_id,
            hourly_rate_snapshot=rate, weight_snapshot=Decimal("1.00"),
            estimated_value_krw=Decimal(round(mins / 60 * float(rate))),
        ))
        db.flush()


@router.post("/participations/{participation_id}/review", response_model=s.ParticipationOut)
def review_record(participation_id: str, body: s.RecordReviewIn, admin: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """승인할 때 관리자가 청년 제출 정보(봉사 제목 · 활동 분야 · 수요처 · 활동일 · 시간)를 고치고,
    활동 장소 · 확인 기관을 적음 → 봉사 이력서 카드에 표시 (확인: GreenStep 확인 · 승인)"""
    reason = body.reason.strip()
    if not body.approve and not reason:
        raise HTTPException(400, "반려 사유를 입력해 주세요.")
    place, org = body.place.strip(), body.org.strip()
    if body.approve and not (place and org):
        raise HTTPException(400, "활동 장소 · 확인 기관을 모두 입력해 주세요.")
    p = lock_record(db, participation_id)
    if p.record_source == "GREENSTEP":
        raise HTTPException(400, "1365 확인서 기록만 여기서 처리합니다. GreenStep 공고 기록은 기관 화면에서 처리해 주세요.")
    if body.approve:
        _apply_record_edits(db, p, body)
        # 활동 장소: 청년이 적은 값을 관리자가 확인·수정 → 제출 정보와 확인 정보 모두 갱신
        p.details.external_place = place
        p.details.verified_place, p.details.verified_org = place, org
    return decide(db, p, body.approve, admin.user_id, "MANUAL", reason or None)


@router.get("/participations/{participation_id}/certificate")
def certificate(participation_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """첨부한 확인서 파일 — 첫 장 (예전 화면 호환). 여러 장은 /certificates/{file_id}"""
    doc = db.scalar(
        select(m.EvidenceDocument).where(m.EvidenceDocument.participation_id == parse_uuid(participation_id))
        .order_by(m.EvidenceDocument.uploaded_at, m.EvidenceDocument.document_id).limit(1)
    )
    return _evidence_file(doc)


@router.get("/participations/{participation_id}/certificates/{file_id}")
def certificate_file(participation_id: str, file_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    """첨부한 확인서 한 장 (관리자만, 비공개 저장소에서 읽음)"""
    doc = db.get(m.EvidenceDocument, parse_uuid(file_id))
    if doc is not None and doc.participation_id != parse_uuid(participation_id):
        doc = None
    return _evidence_file(doc)


def _evidence_file(doc: m.EvidenceDocument | None) -> FileResponse:
    if doc is None:
        raise HTTPException(404, "첨부 파일이 없습니다.")
    base = Path(settings.upload_dir).resolve()
    path = (base / doc.private_storage_key).resolve()
    if base not in path.parents or not path.is_file():
        raise HTTPException(404, "첨부 파일을 찾을 수 없습니다.")
    media = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}.get(path.suffix.lower(), "application/octet-stream")
    return FileResponse(path, media_type=media, headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})



# ───────── 고객지원 (공지사항 · 자주 묻는 질문) ─────────


@router.post("/notices", response_model=s.NoticeOut, status_code=201)
def notice_create(body: s.NoticeIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    n = m.Notice(title=body.title.strip(), body=body.body.strip(), pinned=body.pinned, notice_date=body.date)
    db.add(n)
    db.commit()
    db.refresh(n)
    return notice_out(n)


@router.patch("/notices/{notice_id}", response_model=s.NoticeOut)
def notice_update(notice_id: str, body: s.NoticeIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    n = db.get(m.Notice, parse_uuid(notice_id))
    if n is None:
        raise HTTPException(404, "공지사항을 찾을 수 없습니다.")
    n.title, n.body, n.pinned, n.notice_date = body.title.strip(), body.body.strip(), body.pinned, body.date
    db.commit()
    db.refresh(n)
    return notice_out(n)


@router.delete("/notices/{notice_id}", status_code=204)
def notice_delete(notice_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    n = db.get(m.Notice, parse_uuid(notice_id))
    if n is None:
        raise HTTPException(404, "공지사항을 찾을 수 없습니다.")
    db.delete(n)
    db.commit()


@router.post("/faqs", response_model=s.FaqOut, status_code=201)
def faq_create(body: s.FaqIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    f = m.Faq(category=body.category, question=body.q.strip(), answer=body.a.strip(), sort_order=body.sort_order)
    db.add(f)
    db.commit()
    db.refresh(f)
    return faq_out(f)


@router.patch("/faqs/{faq_id}", response_model=s.FaqOut)
def faq_update(faq_id: str, body: s.FaqIn, _: m.User = Depends(require_admin), db: Session = Depends(get_db)):
    f = db.get(m.Faq, parse_uuid(faq_id))
    if f is None:
        raise HTTPException(404, "질문을 찾을 수 없습니다.")
    f.category, f.question, f.answer, f.sort_order = body.category, body.q.strip(), body.a.strip(), body.sort_order
    db.commit()
    db.refresh(f)
    return faq_out(f)


@router.delete("/faqs/{faq_id}", status_code=204)
def faq_delete(faq_id: str, _: m.User = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    f = db.get(m.Faq, parse_uuid(faq_id))
    if f is None:
        raise HTTPException(404, "질문을 찾을 수 없습니다.")
    db.delete(f)
    db.commit()
