"""시작 시 적재 데이터.
- 관리자 계정: 관리자가 하나도 없으면 ADMIN_LOGIN_ID / ADMIN_PASSWORD(기본 admin / admin1!)로 생성 (DEMO_MODE 와 무관)
- 데모 데이터 (DEMO_MODE=true 이고 users 테이블이 비어 있을 때만 1회 적재).
웹 mock 모드와 같은 데모 계정: 청년 youth@demo.kr / 기관 org@demo.kr(성남) · mapo@demo.kr(마포) · eco@demo.kr(환경모임), 비밀번호 demo1234
가상 데이터이며 실제 기관·인물과 무관합니다."""
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select

from app import models as m
from app.config import settings
from app.db import SessionLocal
from app.domain import CATEGORY_RATE, REGION_CODE, judge_difficulty
from app.security import hash_password

DEMO_PASSWORD = "demo1234"
# 기관 직원 가입 시연용 기관 코드 키 → 데모 기관(사업자번호)에 연결 (웹 mock 의 seedOrgKeys 와 같은 값).
# 실제 키는 관리자가 기관을 등록할 때 임의 값으로 발급 (routers/admin.py)
DEMO_ORG_KEYS = {"GS-DEMO-0001": "1298210001", "GS-DEMO-0002": "1058210002", "GS-DEMO-0003": "2068210003"}


def _slot(hours: float, start: time) -> dict:
    """하루 활동 시간 (0015) — 시작 시각 + 회당 시간"""
    end = (datetime.combine(date(2000, 1, 1), start) + timedelta(minutes=round(float(hours) * 60))).time()
    return dict(daily_start_time=start, daily_end_time=end)


def _activity(org: m.Organization, daily_start: time = time(15, 0), **kw) -> m.Activity:
    details = kw.pop("details")
    a = m.Activity(organization=org, source_type="GREENSTEP", status="RECRUITING", applicant_count=0, **kw)
    r = judge_difficulty(details["target_group"], details["tasks"])
    a.details = m.ActivityDetail(  # 게시된 데모 공고 — 가산 신청 없음
        **details, **_slot(details["hours_per_session"], daily_start), difficulty_reason=r.reason, weight_status="NONE",
    )
    return a


def _seed_admin(db) -> None:
    """관리자 계정이 하나도 없으면 만듦 (users + admin_accounts)"""
    if db.scalar(select(func.count()).select_from(m.AdminAccount)):
        return
    login = settings.admin_login_id.strip().lower()
    user = db.scalar(select(m.User).where(m.User.email == login))
    if user is not None:
        print(f"[seed] 관리자 아이디 '{login}' 를 이미 다른 회원이 쓰고 있어 관리자 계정을 만들지 않았습니다.")
        return
    user = m.User(email=login, password_hash=hash_password(settings.admin_password), name="GreenStep 관리자")
    db.add(user)
    db.flush()
    db.add(m.AdminAccount(user_id=user.user_id))
    db.commit()
    print(f"[seed] 관리자 계정 '{login}' 을 만들었습니다. 로그인 후 비밀번호를 바꿔 주세요.")


def _seed_org_keys(db) -> None:
    """데모 기관 코드 키를 데모 기관에 연결 (키가 없는 기관만). 이미 데이터가 있는 DB 에도 적용"""
    changed = 0
    for code, biz in DEMO_ORG_KEYS.items():
        org = db.scalar(select(m.Organization).where(m.Organization.business_no == biz))
        if org is None or db.scalar(select(m.OrganizationKey).where(m.OrganizationKey.organization_id == org.organization_id)):
            continue
        key = db.get(m.OrganizationKey, code)
        if key is None:
            key = m.OrganizationKey(key_code=code)
            db.add(key)
        elif key.organization_id is not None:
            continue
        key.organization_id = org.organization_id
        org.business_api_key = code
        changed += 1
    if changed:
        db.commit()
        print(f"[seed] 데모 기관 코드 키 {changed}개를 데모 기관에 연결했습니다.")


# 데모 기관마다 직원 1명 (사업자번호: 이메일, 이름, 연락처, 부서, 직책) — 웹 mock 의 seedMembers 와 같은 값
DEMO_MEMBERS = {
    "1298210001": ("org@demo.kr", "한지민", "010-0000-0000", "지역복지팀", "팀장"),
    "1058210002": ("mapo@demo.kr", "이수빈", "010-0000-0001", "교육사업팀", "매니저"),
    "2068210003": ("eco@demo.kr", "정다은", "010-0000-0002", "활동지원팀", "간사"),
}


def _seed_demo_members(db) -> None:
    """활성 직원이 없는 데모 기관에 직원 1명(OWNER)을 둠. 이미 데이터가 있는 DB 에도 적용"""
    pw = None
    added = 0
    for biz, (email, name, phone, dept, pos) in DEMO_MEMBERS.items():
        org = db.scalar(select(m.Organization).where(m.Organization.business_no == biz))
        if org is None:
            continue
        active = db.scalar(select(func.count()).select_from(m.OrgMember).where(
            m.OrgMember.organization_id == org.organization_id, m.OrgMember.membership_status == "ACTIVE"))
        if active or db.scalar(select(m.User).where(m.User.email == email)):
            continue
        pw = pw or hash_password(DEMO_PASSWORD)
        user = m.User(email=email, password_hash=pw, name=name)
        db.add_all([user, m.OrgMember(user=user, organization=org, role="OWNER", membership_status="ACTIVE",
                                      phone=phone, department=dept, position=pos)])
        key = db.scalar(select(m.OrganizationKey).where(m.OrganizationKey.organization_id == org.organization_id))
        if key is not None and key.used_at is None:
            key.used_at = func.now()
        added += 1
    if added:
        db.commit()
        print(f"[seed] 데모 기관 직원 {added}명을 적재했습니다.")


# ───────── 김지원(youth@demo.kr)의 지난 봉사 기록 — 봉사 이력서 발급 시연용 ─────────
# 홈 문서 목업(web/public/mockups/greenstep-data.js)과 같은 기록: 3개 기관 · 승인 44건 · 115시간 · 1,383,552원
# (+ 반려 1건, 승인 대기 1건은 이력서에 반영되지 않음)

KST = timezone(timedelta(hours=9))

HISTORY_ORGS = {
    # business_no: 기관 (성남 이웃돌봄복지관은 위 데모 기관과 같은 기관)
    "1298210001": dict(name="성남 이웃돌봄복지관", organization_type="WELFARE_CENTER", address="경기 성남시 수정구 이웃로 12", contact_email="contact@demo.kr",
                       intro="성남 지역 어르신과 아동을 위한 돌봄·여가 프로그램을 운영하는 종합사회복지관입니다."),
    "1058210002": dict(name="마포 청년배움센터", organization_type="NONPROFIT", address="서울 마포구 배움길 34", contact_email="mapo@demo.kr",
                       intro="지역 아동·청소년의 학습을 지원하는 비영리 교육기관입니다."),
    "2068210003": dict(name="우리동네 환경모임", organization_type="NONPROFIT", address="서울 성동구 하천로 8", contact_email="eco@demo.kr",
                       intro="하천·공원 정화 활동을 하는 주민 환경단체입니다."),
}

# 지난 공고(CLOSED). weight 1.2 = 직무 난이도 후보를 운영자가 확인(CONFIRMED)했다고 가정
# sessions = (첫 활동일, 횟수, 간격(일), 반려된 회차 index 또는 None)
HISTORY_ACTIVITIES = [
    dict(org="1298210001", title="방과후 아동 1:1 돌봄 교실 · 2026 정기반", category="care", region="경기", region_name="경기 성남시",
         address="경기 성남시 수정구 이웃로 12, 2층 아동돌봄실", description="평일 오후 아동 한 명을 맡아 숙제 지도와 정서 지원을 합니다.",
         recruit=("2026-02-02", "2026-02-27"), period=("2026-03-02", "2026-11-30"), capacity=12, weight=1.2,
         details=dict(summary="맞벌이 가정 아동과 1:1로 숙제와 놀이를 함께합니다.", hours_per_session=3,
                      target_group="초등 저학년 아동", tasks="1:1 돌봄, 숙제 지도, 정서 지원", individual_support=True),
         sessions=("2026-03-04", 16, 7, None), pending=["2026-11-18"]),
    dict(org="1058210002", title="중학생 수학 학습 멘토링", category="education", region="서울", region_name="서울 마포구",
         address="서울 마포구 배움길 34, 2층 학습실", description="중학생 2~3명과 소그룹으로 수학 개념과 숙제를 함께 봅니다.",
         recruit=("2026-02-09", "2026-03-06"), period=("2026-03-03", "2026-07-31"), capacity=10, weight=1.0,
         details=dict(summary="중학생과 소그룹으로 수학 개념을 복습합니다.", hours_per_session=2,
                      target_group="중학생", tasks="소그룹 학습 멘토링, 오답 정리", individual_support=False),
         sessions=("2026-03-10", 12, 7, None), pending=[]),
    dict(org="2068210003", title="중랑천 정화와 생태 모니터링", category="environment", region="서울", region_name="서울 성동구",
         address="서울 성동구 하천로 8, 중랑천 산책로 일대", description="하천 쓰레기를 줍고 구간별 생태 관찰 기록지를 작성합니다.",
         recruit=("2026-03-16", "2026-04-10"), period=("2026-04-11", "2026-10-31"), capacity=25, weight=1.0,
         details=dict(summary="하천 쓰레기를 줍고 생태 관찰 기록을 남깁니다.", hours_per_session=3,
                      target_group="지역 하천", tasks="하천 정화, 생태 관찰 기록", individual_support=False),
         sessions=("2026-04-11", 7, 28, 6), pending=[]),  # 마지막 회차 반려 (활동일 불일치)
    dict(org="1298210001", title="홀몸 어르신 안부 방문과 건강 체크", category="health", region="경기", region_name="경기 성남시",
         address="경기 성남시 수정구 일대 (복지관 재가복지팀 출발)", description="홀몸 어르신 가정을 방문해 혈압·컨디션을 기록하고 복약 시간을 안내합니다.",
         recruit=("2026-06-01", "2026-06-26"), period=("2026-07-01", "2026-11-30"), capacity=8, weight=1.2,
         details=dict(summary="홀몸 어르신 가정을 방문해 안부와 건강 상태를 확인합니다.", hours_per_session=2.5,
                      target_group="홀몸 어르신", tasks="1:1 가정 방문, 말벗, 혈압·컨디션 기록, 복약 안내", individual_support=True),
         sessions=("2026-07-04", 10, 14, None), pending=[]),
]


def _history_org(db, business_no: str) -> m.Organization:
    org = db.scalar(select(m.Organization).where(m.Organization.business_no == business_no))
    if org is None:
        spec = dict(HISTORY_ORGS[business_no])
        intro = spec.pop("intro")
        org = m.Organization(business_no=business_no, verification_status="APPROVED", **spec)
        org.profile = m.OrganizationProfile(intro=intro)
        db.add(org)
        db.flush()
    return org


def _history_activity(db, spec: dict) -> m.Activity:
    org = _history_org(db, spec["org"])
    a = db.scalar(select(m.Activity).where(m.Activity.organization_id == org.organization_id, m.Activity.title == spec["title"]))
    if a is not None:
        return a
    det = spec["details"]
    r = judge_difficulty(det["target_group"], det["tasks"])
    confirmed = spec["weight"] > 1 and r.candidate
    a = m.Activity(
        organization_id=org.organization_id, source_type="GREENSTEP", status="CLOSED", applicant_count=1,
        title=spec["title"], category=spec["category"], description=spec["description"],
        region_code=REGION_CODE[spec["region"]], region_name=spec["region_name"], address=spec["address"],
        recruit_start_date=date.fromisoformat(spec["recruit"][0]), recruit_end_date=date.fromisoformat(spec["recruit"][1]),
        activity_start_date=date.fromisoformat(spec["period"][0]), activity_end_date=date.fromisoformat(spec["period"][1]),
        capacity=spec["capacity"],
    )
    a.details = m.ActivityDetail(
        **det, **_slot(det["hours_per_session"], time(14, 0)), difficulty_reason=r.reason,  # 지난 기록은 14:00 시작
        weight=Decimal(str(spec["weight"])) if confirmed else Decimal("1.0"),
        weight_status="CONFIRMED" if confirmed else "NONE",
        weight_difficulty=confirmed,
    )
    db.add(a)
    db.flush()
    return a


def _add_record(db, user: m.User, a: m.Activity, app: m.Application, rule: m.ValuationRule, day: date, status: str) -> None:
    """participations + record_attributions + verification_logs + social_value_calculations 한 건"""
    hours = float(a.details.hours_per_session)
    start = datetime.combine(day, time(14, 0), KST)
    end = start + timedelta(hours=hours)
    decided = start + timedelta(days=2)  # 기관 담당자가 이틀 뒤 처리
    approved = status == "APPROVED"
    p = m.Participation(
        user_id=user.user_id, activity_id=a.activity_id, application_id=app.application_id,
        started_at=start, ended_at=end, approved_minutes=round(hours * 60) if approved else None,
        record_source="GREENSTEP", status=status, verification_method="ORG_APPROVAL",
        verification_status={"APPROVED": "VERIFIED", "REJECTED": "FAILED"}.get(status, "PENDING"),
        approved_at=decided if approved else None,
    )
    db.add(p)
    db.flush()
    db.add(m.RecordAttribution(
        participation_id=p.participation_id, organization_id=a.organization_id, attribution_status=status,
        attribution_basis="담당자 승인", confirmed_at=decided if status != "PENDING" else None,
    ))
    if status != "PENDING":
        db.add(m.VerificationLog(participation_id=p.participation_id, verifier_type="ORG_MANAGER",
                                 result="SUCCESS" if approved else "FAILED", verified_at=decided))
    if status != "REJECTED":
        # 제출 시점 스냅샷: 분야 단가 × 공고 가중치
        rate = CATEGORY_RATE[a.category]
        weight = a.details.weight
        db.add(m.SocialValueCalculation(
            participation_id=p.participation_id, rule_id=rule.rule_id, hourly_rate_snapshot=Decimal(rate), weight_snapshot=weight,
            estimated_value_krw=Decimal(round(hours * rate * float(weight))), calculated_at=end,
        ))


def _seed_demo_records(db) -> None:
    """김지원의 지난 봉사 기록 (기록이 하나도 없을 때만). 이미 데이터가 있는 DB 에도 적용"""
    user = db.scalar(select(m.User).where(m.User.email == "youth@demo.kr"))
    if user is None or user.profile is None:
        return
    if db.scalar(select(func.count()).select_from(m.Participation).where(m.Participation.user_id == user.user_id)):
        return
    rule = db.scalar(select(m.ValuationRule).where(m.ValuationRule.version == "2026.1"))
    if rule is None:
        rule = m.ValuationRule(version="2026.1", maximum_weight=Decimal("1.50"))
        db.add(rule)
        db.flush()
    count = 0
    for spec in HISTORY_ACTIVITIES:
        a = _history_activity(db, spec)
        first, n, every, rejected_idx = spec["sessions"]
        first_day = date.fromisoformat(first)
        applied = datetime.combine(first_day - timedelta(days=7), time(10, 0), KST)
        app = m.Application(user_id=user.user_id, activity_id=a.activity_id, status="APPROVED",
                            applied_at=applied, processed_at=applied + timedelta(days=1))
        db.add(app)
        db.flush()
        for i in range(n):
            _add_record(db, user, a, app, rule, first_day + timedelta(days=every * i), "REJECTED" if i == rejected_idx else "APPROVED")
            count += 1
        for d in spec["pending"]:
            _add_record(db, user, a, app, rule, date.fromisoformat(d), "PENDING")
            count += 1
    db.commit()
    print(f"[seed] 김지원 데모 봉사 기록 {count}건을 적재했습니다.")


def _seed_demo_residence(db) -> None:
    """김지원 데모 계정의 거주 지역(0014)이 비어 있으면 채움 — 「가까운 순」 정렬 시연용"""
    youth = db.scalar(select(m.User).where(m.User.email == "youth@demo.kr"))
    if youth and youth.profile and not youth.profile.residence_region:
        youth.profile.residence_region, youth.profile.residence_city = "경기", "성남시"
        db.commit()


def run() -> None:
    with SessionLocal() as db:
        _seed_admin(db)
    if not settings.demo_mode:
        return
    with SessionLocal() as db:
        if db.scalar(select(func.count()).select_from(m.User).where(m.User.email != settings.admin_login_id.strip().lower())):
            _seed_demo_records(db)
            _seed_org_keys(db)
            _seed_demo_members(db)
            _seed_demo_residence(db)
            return
        pw = hash_password(DEMO_PASSWORD)
        today = date.today()

        youth = m.User(email="youth@demo.kr", password_hash=pw, name="김지원")
        youth.profile = m.UserProfile(school="한국대학교 사회복지학과", residence_region="경기", residence_city="성남시")

        org = m.Organization(
            name="성남 이웃돌봄복지관", organization_type="WELFARE_CENTER", verification_status="APPROVED",
            address="경기 성남시 수정구 이웃로 12", contact_email="contact@demo.kr", business_no="1298210001",
        )
        org.profile = m.OrganizationProfile(intro="성남 지역 어르신과 아동을 위한 돌봄·여가 프로그램을 운영하는 종합사회복지관입니다.")
        manager = m.User(email="org@demo.kr", password_hash=pw, name="한지민")
        member = m.OrgMember(user=manager, organization=org, role="OWNER", membership_status="ACTIVE",
                             phone="010-0000-0000", department="지역복지팀", position="팀장")

        acts = [
            _activity(
                org, title="방과후 아동 1:1 돌봄 교실", category="care", region_code=REGION_CODE["경기"], region_name="경기 성남시",
                address="경기 성남시 수정구 이웃로 12", description="평일 오후 3시~6시. 아동 한 명을 맡아 숙제 지도와 정서 지원을 합니다.",
                recruit_start_date=today - timedelta(days=7), recruit_end_date=today + timedelta(days=17),
                activity_start_date=today + timedelta(days=7), activity_end_date=today + timedelta(days=63), capacity=8,
                details=dict(summary="맞벌이 가정 아동과 1:1로 숙제와 놀이를 함께합니다.", hours_per_session=3,
                             target_group="초등 저학년 아동", tasks="1:1 돌봄, 숙제 지도, 정서 지원", individual_support=True),
            ),
            _activity(
                org, title="어르신과 나누는 따뜻한 일상", category="care", region_code=REGION_CODE["경기"], region_name="경기 성남시",
                daily_start=time(10, 0),
                address="경기 성남시 수정구 이웃로 12 프로그램실", description="어르신 여가 프로그램(만들기·노래교실) 준비와 진행을 돕습니다.",
                recruit_start_date=today - timedelta(days=3), recruit_end_date=today + timedelta(days=10),
                activity_start_date=today + timedelta(days=14), activity_end_date=today + timedelta(days=35), capacity=10,
                details=dict(summary="복지관 프로그램실에서 어르신들과 여가 활동을 함께합니다.", hours_per_session=3,
                             target_group="지역 어르신", tasks="여가 프로그램 진행 보조, 말벗", individual_support=False),
            ),
        ]
        db.add_all([youth, org, manager, member, *acts])
        db.commit()
        print("[seed] 데모 계정·공고를 적재했습니다.")
        _seed_demo_records(db)
        _seed_org_keys(db)
        _seed_demo_members(db)


if __name__ == "__main__":
    run()
