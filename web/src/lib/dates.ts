/** 날짜(YYYY-MM-DD) 계산 — 봉사 신청 날짜 고르기 · 신청자 확인 창에서 씀 */

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function addDays(iso: string, n: number): string {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return toIso(d);
}

/** start ~ end 의 모든 날짜 (최대 limit 일) */
export function datesBetween(start: string, end: string, limit = 400): string[] {
  const out: string[] = [];
  for (let d = start; d <= end && out.length < limit; d = addDays(d, 1)) out.push(d);
  return out;
}

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
export const weekday = (iso: string) => WEEK[new Date(iso.slice(0, 10) + 'T00:00:00').getDay()];
export const isWeekend = (iso: string) => {
  const w = new Date(iso.slice(0, 10) + 'T00:00:00').getDay();
  return w === 0 || w === 6;
};

/** "2026-12-05" → "12.05 (토)" */
export const dayLabel = (iso: string) => `${iso.slice(5, 7)}.${iso.slice(8, 10)} (${weekday(iso)})`;

/** 시간대 겹침 (HH:MM 문자열 비교) */
export const overlaps = (s1: string, e1: string, s2: string, e2: string) => s1 < e2 && s2 < e1;
