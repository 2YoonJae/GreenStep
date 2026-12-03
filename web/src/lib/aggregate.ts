import type { ActivityStat, DailyStat, MonthlyStat, Organization, Participation, ReportSnapshot } from '../data/types';

/** APPROVED 기록만 이력서 · KPI · 보고서에 집계한다 */
export const approvedOnly = (list: Participation[]) => list.filter((p) => p.status === 'APPROVED');

export function sumValue(list: Participation[]) {
  return approvedOnly(list).reduce((s, p) => s + p.valueKrw, 0);
}
export function sumHours(list: Participation[]) {
  return approvedOnly(list).reduce((s, p) => s + p.hours, 0);
}
export function uniqueYouth(list: Participation[]) {
  return new Set(approvedOnly(list).map((p) => p.userId)).size;
}

/** 승인률 = 승인 / (승인 + 반려). 대기 건은 제외 */
export function approvalRate(list: Participation[]) {
  const a = list.filter((p) => p.status === 'APPROVED').length;
  const r = list.filter((p) => p.status === 'REJECTED').length;
  return a + r === 0 ? 0 : a / (a + r);
}

export function monthly(list: Participation[], year: number): MonthlyStat[] {
  const rows: MonthlyStat[] = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, value: 0, hours: 0, records: 0, youth: 0 }));
  const youth: Set<string>[] = Array.from({ length: 12 }, () => new Set());
  approvedOnly(list)
    .filter((p) => Number(p.date.slice(0, 4)) === year)
    .forEach((p) => {
      const m = Number(p.date.slice(5, 7)) - 1;
      rows[m].value += p.valueKrw;
      rows[m].hours += p.hours;
      rows[m].records += 1;
      youth[m].add(p.userId);
    });
  rows.forEach((r, i) => (r.youth = youth[i].size));
  return rows;
}

export function byActivity(list: Participation[]): ActivityStat[] {
  const map = new Map<string, Required<ActivityStat> & { ids: Set<string> }>();
  approvedOnly(list).forEach((p) => {
    const key = p.activityId ?? p.activityTitle;
    const row =
      map.get(key) ?? { activityId: p.activityId, title: p.activityTitle, category: p.category, value: 0, hours: 0, youth: 0, records: 0, weight: 1, ids: new Set<string>() };
    row.value += p.valueKrw;
    row.hours += p.hours;
    row.records += 1;
    row.weight = Math.max(row.weight, p.weightSnapshot);
    row.ids.add(p.userId);
    map.set(key, row);
  });
  return [...map.values()]
    .map(({ ids, ...r }) => ({ ...r, youth: ids.size }))
    .sort((a, b) => b.value - a.value);
}

/** 활동 · 활동일별 승인 기록 (보고서 「청년 봉사 활동 내역」, 서버 build_snapshot by_date 와 같은 규칙) — 날짜순, 같은 날은 활동명 순 */
export function byDate(list: Participation[]): DailyStat[] {
  const map = new Map<string, DailyStat & { ids: Set<string> }>();
  approvedOnly(list).forEach((p) => {
    const key = `${p.date}|${p.activityId ?? p.activityTitle}`;
    const row = map.get(key) ?? { date: p.date, activityId: p.activityId, title: p.activityTitle, category: p.category, youth: 0, records: 0, hours: 0, value: 0, ids: new Set<string>() };
    row.value += p.valueKrw;
    row.hours += p.hours;
    row.records += 1;
    row.ids.add(p.userId);
    map.set(key, row);
  });
  return [...map.values()]
    .map(({ ids, ...r }) => ({ ...r, youth: ids.size }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/** 기관 연간 집계 스냅샷 (봉사자 개인정보 없이 인원수만). 서버 routers/reports.py build_snapshot 과 같은 규칙 */
export function buildSnapshot(org: Pick<Organization, 'id' | 'name'> & Partial<Pick<Organization, 'organizationType'>>, all: Participation[], year: number): ReportSnapshot {
  const list = all.filter((p) => p.orgId === org.id && Number(p.date.slice(0, 4)) === year);
  const approved = approvedOnly(list);
  const hours = sumHours(list);
  const weighted = approved.filter((p) => p.weightSnapshot > 1).reduce((s, p) => s + p.hours, 0);
  const acts = byActivity(list);
  return {
    orgId: org.id,
    orgName: org.name,
    orgType: org.organizationType ?? '',
    year,
    totalValue: sumValue(list),
    totalHours: hours,
    youthCount: uniqueYouth(list),
    approvedCount: approved.length,
    rejectedCount: list.filter((p) => p.status === 'REJECTED').length,
    pendingCount: list.filter((p) => p.status === 'PENDING').length,
    approvalRate: approvalRate(list),
    activityCount: acts.length,
    weightedShare: hours ? weighted / hours : 0,
    monthly: monthly(list, year),
    byActivity: acts,
    byDate: byDate(list),
    generatedAt: new Date().toISOString(),
  };
}
