import type { Category, WeightFlags } from '../data/types';

/**
 * 사회적 가치(원) = 활동 시간(h) × 표준 단가(원/h) × 기관 가중치(1.0 ~ 1.5)
 * - 기본 10,320원 = 2026년 최저임금 / 돌봄·보육 11,120원 = 2026년 아이돌보미 기본 시급
 * - 단가·가중치는 기록 제출 시점 스냅샷으로 고정 (서버가 저장)
 */
export const BASE_RATE = 10_320;
export const CARE_RATE = 11_120;

export const CATEGORY_META: Record<Category, { label: string; rate: number; rateLabel: string }> = {
  education: { label: '교육·멘토링', rate: BASE_RATE, rateLabel: '전문(IT·교육)' },
  care: { label: '돌봄·보육', rate: CARE_RATE, rateLabel: '돌봄·보육' },
  environment: { label: '생활·환경', rate: BASE_RATE, rateLabel: '일반·행정·환경' },
  health: { label: '보건·의료', rate: BASE_RATE, rateLabel: '보건·환자 돌봄' },
};

export const CATEGORIES = Object.keys(CATEGORY_META) as Category[];

export function rateOf(category: Category): number {
  return CATEGORY_META[category].rate;
}

export const WEIGHT_MIN = 1.0;
export const WEIGHT_MAX = 1.5;

/** 가산 항목 — 기관이 공고 등록 때 신청하고 관리자가 승인 때 확정 (backend/app/domain.py WEIGHT_ADD) */
export const WEIGHT_RULES = {
  difficulty: { label: '직무 난이도', add: 0.2, active: true, desc: '아동·노인·환자 등 도움이 필요한 대상을 직접 지원하는 활동' },
  shortage: { label: '모집 부족', add: 0.2, active: true, desc: '봉사자 모집이 꾸준히 정원에 못 미치는 기관·활동' },
  vulnerable: { label: '취약 지역', add: 0.1, active: true, desc: '복지 자원이 부족한 지역(농어촌·도서 지역 등)에서 하는 활동' },
} as const;

/** 유료 서비스 가격(원) — 목업 결제 (backend/app/domain.py RESUME_PRICE · REPORT_PRICE) */
export const PRICES = { resume: 3_000, report: 10_000 } as const;
/** ESG 경영 보고서: 한 번 결제로 발행 후 무료 수정(새 버전) 횟수 */
export const REPORT_FREE_REVISIONS = 3;
/** 봉사 이력서: 한 번 결제(발급)하면 재발급 3번 무료, 그다음은 다시 결제 (backend RESUME_FREE_REISSUES) */
export const RESUME_FREE_REISSUES = 3;
export const PAY_METHODS = [
  ['CARD', '신용·체크카드'],
  ['TRANSFER', '계좌이체'],
  ['EASY', '간편결제'],
] as const;

/** 가중치 = 1.0 + 적용 중인 가산 합계, 1.0 ~ 1.5 로 제한 */
export function weightOf(flags: WeightFlags): number {
  let w = 1;
  (Object.keys(WEIGHT_RULES) as (keyof WeightFlags)[]).forEach((k) => {
    if (flags[k] && WEIGHT_RULES[k].active) w += WEIGHT_RULES[k].add;
  });
  return Math.round(Math.min(WEIGHT_MAX, Math.max(WEIGHT_MIN, w)) * 10) / 10;
}

export function socialValue(hours: number, rate: number, weight: number): number {
  return Math.round(hours * rate * weight);
}

/** "09:00" ~ "12:30" → 3.5 (0.5시간 단위 내림) */
export function hoursBetween(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const minutes = eh * 60 + em - (sh * 60 + sm);
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.floor(minutes / 30) / 2;
}
