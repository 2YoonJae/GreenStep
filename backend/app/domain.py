"""도메인 규칙 (프론트 web/src/lib/difficulty.ts · sroi.ts · data/types.ts 와 같은 규칙).
가중치·단가는 서버가 최종 결정합니다. 기관은 가산 항목을 신청만 하고, 관리자가 공고 승인 때 확정합니다."""
import math
from dataclasses import dataclass
from decimal import Decimal

# 2026 표준 단가 (원/시간)
BASE_RATE = 10_320  # 최저임금
CARE_RATE = 11_120  # 돌봄·보육
CATEGORY_RATE = {"education": BASE_RATE, "care": CARE_RATE, "environment": BASE_RATE, "health": BASE_RATE}

# 기관 가중치 가산 항목 (web/src/lib/sroi.ts WEIGHT_RULES). 기관이 공고 등록 때 신청 → 관리자가 승인 때 확정
WEIGHT_ADD = {"difficulty": Decimal("0.2"), "shortage": Decimal("0.2"), "vulnerable": Decimal("0.1")}
WEIGHT_MAX = Decimal("1.5")

# 유료 서비스 가격 (원, web/src/lib/sroi.ts PRICES) — 목업 결제
RESUME_PRICE = 3_000
REPORT_PRICE = 10_000
REPORT_FREE_REVISIONS = 3  # 한 번 결제로 발행 후 무료 수정(새 버전) 횟수
RESUME_FREE_REISSUES = 3  # 봉사 이력서: 한 번 결제(발급)하면 재발급 3번 무료, 그다음은 다시 결제


def weight_of(difficulty: bool, shortage: bool, vulnerable: bool) -> Decimal:
    """1.0 + 가산 합계, 최대 1.5"""
    w = Decimal("1.0")
    for on, key in ((difficulty, "difficulty"), (shortage, "shortage"), (vulnerable, "vulnerable")):
        if on:
            w += WEIGHT_ADD[key]
    return min(w, WEIGHT_MAX)

# 시·도 → 행정구역 코드 (activities.region_code)
REGION_CODE = {
    "서울": "11", "부산": "26", "대구": "27", "인천": "28", "광주": "29", "대전": "30", "울산": "31", "세종": "36",
    "경기": "41", "강원": "51", "충북": "43", "충남": "44", "전북": "52", "전남": "46", "경북": "47", "경남": "48", "제주": "50",
}

# 시·도 중심 좌표(위도, 경도) — 봉사활동 찾기 「가까운 순」 정렬용 근사값. web/src/data/types.ts REGION_CENTER 와 같은 값
REGION_CENTER = {
    "11": (37.57, 126.98), "26": (35.18, 129.08), "27": (35.87, 128.60), "28": (37.46, 126.71), "29": (35.16, 126.85),
    "30": (36.35, 127.38), "31": (35.54, 129.31), "36": (36.48, 127.29), "41": (37.41, 127.25), "51": (37.82, 128.16),
    "43": (36.80, 127.70), "44": (36.52, 126.80), "52": (35.72, 127.15), "46": (34.87, 126.99), "47": (36.49, 128.89),
    "48": (35.46, 128.21), "50": (33.50, 126.53),
}


def near_rank(region_code: str | None, region_name: str | None, home_region: str, home_city: str) -> tuple[int, float]:
    """가까운 순 정렬 키 — (0 같은 시·군·구 / 1 같은 시·도 / 2 다른 시·도, 시·도 중심 사이 거리 km). web/src/data/types.ts nearRank 와 같은 규칙"""
    home = REGION_CODE.get(home_region)
    if not home or not region_code:
        return (3, 0.0)
    if region_code == home:
        city = "".join(home_city.split())
        return (0 if city and city in "".join((region_name or "").split()) else 1, 0.0)
    (la1, lo1), (la2, lo2) = REGION_CENTER.get(home, (0, 0)), REGION_CENTER.get(region_code, (0, 0))
    x = math.radians(lo2 - lo1) * math.cos(math.radians((la1 + la2) / 2))
    y = math.radians(la2 - la1)
    return (2, 6371 * math.hypot(x, y))

TARGET_WORDS = ["아동", "어린이", "청소년", "학생", "노인", "어르신", "환자", "장애", "이주", "다문화", "한부모", "독거"]
DIRECT_WORDS = ["학습지도", "멘토링", "돌봄", "정서", "상담", "말벗", "식사 보조", "이동 보조", "재활", "간병", "1:1", "일대일", "개별"]
SIMPLE_WORDS = ["행정", "정리", "분류", "포장", "청소", "사무", "입력", "물품", "플로깅", "안내"]


@dataclass(frozen=True)
class Difficulty:
    candidate: bool
    reason: str


def judge_difficulty(target_group: str, tasks: str) -> Difficulty:
    """직무 난이도 가중치(+0.2) 자동 '후보' 판정. 운영자 확인 전까지 가중치는 1.0"""
    target = any(w in target_group for w in TARGET_WORDS)
    direct = any(w in tasks for w in DIRECT_WORDS)
    simple_only = not direct and any(w in tasks for w in SIMPLE_WORDS)
    candidate = target and direct and not simple_only
    if candidate:
        reason = "도움이 필요한 대상을 직접 지원하는 활동으로 분류되었습니다."
    elif not target:
        reason = "대상자가 아동·노인·환자 등 지원이 필요한 대상으로 확인되지 않았습니다."
    elif simple_only:
        reason = "수행 업무가 단순 행정·물품 정리로 분류되었습니다."
    else:
        reason = "수행 업무에서 직접 지원(학습지도·돌봄·정서지원 등)이 확인되지 않았습니다."
    return Difficulty(candidate, reason)
