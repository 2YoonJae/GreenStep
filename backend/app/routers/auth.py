"""회원가입 · 로그인 · 토큰 갱신 · 로그아웃 + 내 정보 수정 · 비밀번호 변경 · 회원 탈퇴 (/api/v1/auth, /api/v1/me)

기관 가입 (0009): 기관이 GreenStep 에 먼저 연락 → 관리자가 기관 정보를 등록하며 랜덤 기관 코드 키 발급(routers/admin.py)
→ 기관 직원이 그 키 + 본인 개인정보로 가입. 키 1개 = 기관 1곳, 같은 기관 직원 여러 명이 같은 키로 가입 (첫 가입자 OWNER)
"""
import re
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models as m
from app import schemas as s
from app.db import get_db
from app.deps import member_out, org_out, require_youth, user_out
from app.security import (
    Principal,
    access_token,
    clear_refresh_cookie,
    current_principal,
    hash_password,
    principal_from_refresh,
    set_refresh_cookie,
    verify_password,
)

router = APIRouter()

PW_RULE = re.compile(r"^(?=.*[A-Za-z])(?=.*\d).{8,}$")
BAD_LOGIN = "이메일 또는 비밀번호가 올바르지 않습니다."
BAD_ORG_KEY = "유효하지 않은 기관 코드 키입니다. GreenStep 관리자에게 발급받은 키를 확인해 주세요."
UNKNOWN_ORG_KEY = "코드가 잘못되었거나 없는 코드입니다."
SUSPENDED_ORG = "이용이 중지된 기관입니다. GreenStep 관리자에게 문의해 주세요."


def _check_password(pw: str) -> None:
    if not PW_RULE.match(pw):
        raise HTTPException(400, "비밀번호는 영문과 숫자를 포함해 8자 이상이어야 합니다.")


def _session(db: Session, p: Principal, response: Response) -> s.SessionOut:
    """로그인 결과. access 는 본문으로, refresh 는 httpOnly 쿠키로"""
    set_refresh_cookie(response, p)
    token = access_token(p)
    if p.role == "ADMIN":
        admin = db.get(m.AdminAccount, p.user_id)
        if admin is None or admin.user.account_status != "ACTIVE":
            raise HTTPException(401, "계정을 찾을 수 없습니다.")
        return s.SessionOut(role="ADMIN", access_token=token, admin=s.AdminOut(id=str(admin.user_id), login_id=admin.user.email, name=admin.user.name))
    if p.role == "YOUTH":
        user = db.get(m.User, p.user_id)
        if not user or user.profile is None or user.account_status != "ACTIVE":
            raise HTTPException(401, "계정을 찾을 수 없습니다.")
        return s.SessionOut(role="YOUTH", access_token=token, user=user_out(user))
    member = db.get(m.OrgMember, p.member_id) if p.member_id else None
    if not member or member.membership_status != "ACTIVE" or member.user.account_status != "ACTIVE":
        raise HTTPException(401, "계정을 찾을 수 없습니다.")
    return s.SessionOut(role="ORG", access_token=token, member=member_out(member), org=org_out(member.organization))


def _find_user(db: Session, email: str) -> m.User | None:
    return db.scalar(select(m.User).where(m.User.email == email.strip().lower()))


# ───────── 가입 ─────────


@router.post("/auth/youth/signup", response_model=s.SessionOut)
def signup_youth(body: s.YouthSignupIn, response: Response, db: Session = Depends(get_db)):
    """users + user_profiles 한 트랜잭션으로 생성"""
    _check_password(body.password)
    email = body.email.strip().lower()
    if _find_user(db, email):
        raise HTTPException(409, "이미 가입된 이메일입니다.")
    if not body.profile.residence_region or not body.profile.residence_city.strip():
        raise HTTPException(400, "현재 거주 지역(시·도와 시·군·구)을 입력해 주세요.")
    user = m.User(email=email, password_hash=hash_password(body.password), name=body.name.strip())
    user.profile = m.UserProfile(
        school=body.profile.school.strip(), residence_region=body.profile.residence_region,
        residence_city=body.profile.residence_city.strip(), marketing_consent=body.profile.marketing_consent,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "이미 가입된 이메일입니다.") from None
    db.refresh(user)
    return _session(db, Principal("YOUTH", user.user_id, None), response)


@router.post("/auth/org/key-check", response_model=s.OrgKeyCheckOut)
def check_org_key(body: s.OrgKeyCheckIn, db: Session = Depends(get_db)):
    """가입 화면 「확인」 버튼 — 키를 가진 기관의 이름만 돌려줌 (가입할 수 있는 기관일 때)"""
    key = db.scalar(select(m.OrganizationKey).where(m.OrganizationKey.key_code == body.org_key.strip().upper()))
    org = db.get(m.Organization, key.organization_id) if key is not None and key.organization_id is not None else None
    if org is None:
        raise HTTPException(404, UNKNOWN_ORG_KEY)
    if org.verification_status != "APPROVED":
        raise HTTPException(403, SUSPENDED_ORG)
    return s.OrgKeyCheckOut(org_name=org.name, needs_intro=not (org.profile and org.profile.intro.strip()))


@router.post("/auth/org/signup", response_model=s.SessionOut)
def signup_org(body: s.OrgSignupIn, response: Response, db: Session = Depends(get_db)):
    """기관 직원 가입: 관리자가 발급한 기관 코드 키(organization_keys) + 직원 개인정보 → users + org_members.
    키 1개 = 기관 1곳, 직원 여러 명. 그 기관의 첫 활성 직원은 OWNER, 이후는 MANAGER"""
    _check_password(body.manager.password)
    key_code = body.org_key.strip().upper()
    # 같은 키로 동시에 가입할 때 OWNER 가 둘 생기지 않도록 키 행 잠금
    key = db.scalar(select(m.OrganizationKey).where(m.OrganizationKey.key_code == key_code).with_for_update())
    if key is None or key.organization_id is None:
        raise HTTPException(400, BAD_ORG_KEY)
    org = db.get(m.Organization, key.organization_id)
    if org is None or org.verification_status != "APPROVED":
        raise HTTPException(403, SUSPENDED_ORG)
    mgr = body.manager
    # 기관 소개는 관리자가 아니라 기관이 입력 — 아직 없으면(첫 직원) 필수, 이미 있으면 받은 값은 무시(마이페이지에서 수정)
    needs_intro = not (org.profile and org.profile.intro.strip())
    if needs_intro and not body.intro.strip():
        raise HTTPException(400, "기관 소개를 입력해 주세요.")
    phone = re.sub(r"[^0-9-]", "", mgr.phone)
    if len(re.sub(r"\D", "", phone)) < 9:
        raise HTTPException(400, "연락처를 확인해 주세요. (예: 010-1234-5678)")
    email = mgr.email.strip().lower()
    if _find_user(db, email):
        raise HTTPException(409, "이미 가입된 이메일입니다.")
    has_member = db.scalar(
        select(func.count()).select_from(m.OrgMember).where(
            m.OrgMember.organization_id == org.organization_id, m.OrgMember.membership_status == "ACTIVE"
        )
    )
    user = m.User(email=email, password_hash=hash_password(mgr.password), name=mgr.name.strip())
    member = m.OrgMember(
        user=user, organization=org, role="MANAGER" if has_member else "OWNER", membership_status="ACTIVE",
        phone=phone, department=mgr.department.strip(), position=mgr.position.strip(),
    )
    if key.used_at is None:
        key.used_at = func.now()
    if needs_intro:
        if org.profile is None:
            org.profile = m.OrganizationProfile(intro="")
        org.profile.intro = body.intro.strip()
    db.add_all([user, member])
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "이미 가입된 이메일입니다.") from None
    db.refresh(member)
    return _session(db, Principal("ORG", user.user_id, member.member_id), response)


# ───────── 로그인 ─────────


@router.post("/auth/youth/login", response_model=s.SessionOut)
def login_youth(body: s.LoginIn, response: Response, db: Session = Depends(get_db)):
    user = _find_user(db, body.email)
    if not user or not verify_password(user.password_hash, body.password) or user.profile is None:
        raise HTTPException(401, BAD_LOGIN)
    if user.account_status != "ACTIVE":
        raise HTTPException(403, "이용이 제한된 계정입니다.")
    return _session(db, Principal("YOUTH", user.user_id, None), response)


@router.post("/auth/org/login", response_model=s.SessionOut)
def login_org(body: s.LoginIn, response: Response, db: Session = Depends(get_db)):
    user = _find_user(db, body.email)
    if not user or not verify_password(user.password_hash, body.password):
        raise HTTPException(401, BAD_LOGIN)
    member = db.scalar(
        select(m.OrgMember).where(m.OrgMember.user_id == user.user_id, m.OrgMember.membership_status == "ACTIVE").order_by(m.OrgMember.joined_at)
    )
    if member is None:
        raise HTTPException(401, BAD_LOGIN)
    if user.account_status != "ACTIVE":
        raise HTTPException(403, "이용이 제한된 계정입니다.")
    return _session(db, Principal("ORG", user.user_id, member.member_id), response)


@router.post("/auth/admin/login", response_model=s.SessionOut)
def login_admin(body: s.AdminLoginIn, response: Response, db: Session = Depends(get_db)):
    """관리자 로그인 — 아이디(예: admin) + 비밀번호"""
    user = _find_user(db, body.login_id)
    if not user or not verify_password(user.password_hash, body.password) or db.get(m.AdminAccount, user.user_id) is None:
        raise HTTPException(401, "아이디 또는 비밀번호가 올바르지 않습니다.")
    if user.account_status != "ACTIVE":
        raise HTTPException(403, "이용이 제한된 계정입니다.")
    return _session(db, Principal("ADMIN", user.user_id, None), response)


@router.post("/auth/refresh", response_model=s.SessionOut)
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    return _session(db, principal_from_refresh(request), response)


@router.post("/auth/logout", status_code=204)
def logout(response: Response) -> None:
    clear_refresh_cookie(response)


# ───────── 내 정보 (청년) ─────────


@router.patch("/me", response_model=s.UserOut)
def update_me(body: s.MeUpdateIn, user: m.User = Depends(require_youth), db: Session = Depends(get_db)):
    if body.name is not None:
        user.name = body.name.strip()
    if body.profile is not None and user.profile is not None:
        user.profile.school = body.profile.school.strip()
        user.profile.residence_region = body.profile.residence_region
        user.profile.residence_city = body.profile.residence_city.strip()
        user.profile.marketing_consent = body.profile.marketing_consent
    db.commit()
    db.refresh(user)
    return user_out(user)


# ───────── 비밀번호 변경 · 회원 탈퇴 (모든 회원) ─────────

WITHDRAWN_NAME = "탈퇴회원"


def _account(db: Session, p: Principal) -> m.User:
    user = db.get(m.User, p.user_id)
    if user is None or user.account_status != "ACTIVE":
        raise HTTPException(401, "계정을 찾을 수 없습니다.")
    return user


@router.post("/me/password", status_code=204)
def change_password(body: s.PasswordChangeIn, p: Principal = Depends(current_principal), db: Session = Depends(get_db)) -> None:
    user = _account(db, p)
    if not verify_password(user.password_hash, body.current_password):
        raise HTTPException(400, "현재 비밀번호가 올바르지 않습니다.")
    _check_password(body.new_password)
    if body.new_password == body.current_password:
        raise HTTPException(400, "현재 비밀번호와 다른 비밀번호를 입력해 주세요.")
    user.password_hash = hash_password(body.new_password)
    db.commit()


@router.post("/me/withdraw", status_code=204)
def withdraw(body: s.WithdrawIn, response: Response, p: Principal = Depends(current_principal), db: Session = Depends(get_db)) -> None:
    """회원 탈퇴 — 계정 상태 WITHDRAWN + 개인정보 익명화(이름·이메일·학교·연락처). 같은 이메일로 다시 가입 가능.
    기관 집계 · 발급된 확인번호는 수치만 남김 (발급본 스냅샷의 이름·이메일도 지움)"""
    if p.role == "ADMIN":
        raise HTTPException(400, "관리자 계정은 탈퇴할 수 없습니다.")
    user = _account(db, p)
    if not verify_password(user.password_hash, body.password):
        raise HTTPException(400, "비밀번호가 올바르지 않습니다.")
    anonymize_user(db, user)
    db.commit()
    clear_refresh_cookie(response)


def anonymize_user(db: Session, user: m.User) -> None:
    """탈퇴 처리 (회원 탈퇴 · 관리자 계정 삭제 공통, commit 은 호출한 쪽) — 상태 WITHDRAWN + 개인정보 익명화.
    청년: 유효 신청 취소 · 관심 활동 삭제 · 발급본 스냅샷의 이름·이메일 삭제 / 기관 직원: 소속 해제"""
    if user.profile is not None:
        user.profile.school = ""
        user.profile.target_field = ""
        user.profile.residence_region = user.profile.residence_city = ""
        user.profile.marketing_consent = False
        # 유효한 신청은 취소하고 모집 인원에서 뺌
        apps = db.scalars(
            select(m.Application).where(m.Application.user_id == user.user_id, m.Application.status.in_(("APPLIED", "APPROVED")))
            .with_for_update(of=m.Application)
        ).unique()
        for app in apps:
            app.status = "CANCELLED"
            app.processed_at = func.now()
            if app.activity and app.activity.applicant_count > 0:
                app.activity.applicant_count -= 1
        db.query(m.SavedActivity).filter(m.SavedActivity.user_id == user.user_id).delete()
        for r in db.scalars(select(m.ResumeDocument).where(m.ResumeDocument.user_id == user.user_id)):
            snap = dict(r.snapshot)
            snap["user"] = {**snap.get("user", {}), "name": WITHDRAWN_NAME, "email": "", "school": "", "targetField": ""}
            r.snapshot = snap
    for mb in db.scalars(select(m.OrgMember).where(m.OrgMember.user_id == user.user_id)).unique():
        mb.membership_status = "REMOVED"
        mb.phone = mb.department = mb.position = ""

    user.name = WITHDRAWN_NAME
    user.email = f"withdrawn-{user.user_id.hex}@deleted.invalid"
    user.password_hash = hash_password(secrets.token_hex(24))  # 다시 로그인할 수 없게
    user.account_status = "WITHDRAWN"
