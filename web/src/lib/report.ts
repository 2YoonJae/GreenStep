import { ORG_TYPE_LABEL, type ActivityStat, type Category, type CsrReport, type DailyStat, type MonthlyStat, type ReportSnapshot } from '../data/types';
import { CATEGORIES, CATEGORY_META } from './sroi';
import { fillPlaceholders } from './placeholders';
import { dateDot, num } from './format';

/**
 * ESG 경영 보고서 화면용 데이터 — 집계 스냅샷(서버 ReportSnapshot) + 기관이 쓴 본문을 디자인 A·B·C 가 같이 쓰는 형태로 정리.
 * 본문의 자리 표시({총가치} 등)는 집계값으로 채우고, 비어 있으면 승인 기록 수치로 만든 기본 문장을 씁니다.
 */

export const DESIGNS = [
  { id: 'A', name: 'A안', title: 'Ocean Corporate', desc: '네이비·스카이 사선 띠, 기업형', color: '#0b2a5b' },
  { id: 'B', name: 'B안', title: 'Editorial Mono', desc: '흑백 신문·매거진형, 빨간 포인트', color: '#c8331f' },
  { id: 'C', name: 'C안', title: 'Swiss Grid', desc: '검은 격자·파란 블록, 스위스 그리드', color: '#1546ff' },
] as const;

export const DEFAULT_HEADLINE = '청년의 시간이 이웃의 내일을 지켰습니다.';
export const DEFAULT_INTRO = '청년 봉사자와 함께한 시간을 사회적 가치로 환산해, 지역과 함께한 한 해의 ESG 경영 성과로 정리했습니다.';

export interface PlanRow {
  when: string;
  what: string;
}

export interface CategoryShare {
  category: Category;
  label: string;
  value: number;
  share: number;
}

export interface ReportView {
  preview: boolean; // 발행 전 (워터마크)
  version: number;
  confirmNo: string | null;
  orgName: string;
  orgTypeLabel: string;
  year: number;
  period: string; // 2026.01 ~ 2026.11
  generatedAt: string; // 2026.11.27
  totalValue: number;
  totalHours: number;
  youthCount: number;
  approvedCount: number;
  rejectedCount: number;
  pendingCount: number;
  approvalRate: number;
  activityCount: number;
  weightedShare: number;
  avgHoursPerYouth: number;
  months: MonthlyStat[]; // 1월 ~ 집계 마지막 달
  peakMonth: number;
  byActivity: ActivityStat[];
  byDate: DailyStat[]; // 4면~ 청년 봉사 활동 내역 (활동·날짜별, 예전 발행본은 빈 목록)
  byCategory: CategoryShare[]; // 사회적 가치 비중 순, 0 제외
  categoryText: string; // 돌봄·보육 · 보건·의료
  headline: string;
  greeting: string;
  greetingIsDefault: boolean;
  signer: string;
  intro: string;
  highlights: string;
  plan: PlanRow[];
}

/** 만원 단위 (10만원 미만은 소수 한 자리) */
export function man(v: number): string {
  const m = v / 10000;
  return m < 10 && m > 0 ? (Math.round(m * 10) / 10).toLocaleString('ko-KR') : Math.round(m).toLocaleString('ko-KR');
}

/** 내년 계획 — 줄마다 "시기 | 내용" (구분자 | : 탭 ' - ' 중 처음 것). 구분자가 없으면 내용만 */
export function parsePlan(text: string): PlanRow[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.{1,20}?)\s*(?:\||:|\t| - )\s*(.+)$/);
      return m ? { when: m[1].trim(), what: m[2].trim() } : { when: '', what: line };
    });
}

export function buildReportView(report: CsrReport, snap: ReportSnapshot): ReportView {
  const fill = (t: string) => fillPlaceholders(t ?? '', snap).trim();
  const sec = report.sections;

  // 집계 마지막 달: 집계 연도가 올해면 집계 시각의 달, 지난 연도면 12월 (기록이 있는 마지막 달보다 앞서지 않게)
  const gen = new Date(snap.generatedAt);
  const lastRecorded = snap.monthly.reduce((mx, m) => (m.records > 0 ? Math.max(mx, m.month) : mx), 1);
  const lastMonth = Math.max(lastRecorded, gen.getFullYear() === snap.year ? gen.getMonth() + 1 : 12);
  const months = (snap.monthly.length ? snap.monthly : Array.from({ length: 12 }, (_, i) => ({ month: i + 1, value: 0, hours: 0, records: 0, youth: 0 }))).filter(
    (m) => m.month <= lastMonth,
  );
  const peak = months.reduce((a, b) => (b.value > a.value ? b : a), months[0] ?? { month: 1, value: 0 });

  const byCategory = CATEGORIES.map((c) => {
    const value = snap.byActivity.filter((a) => a.category === c).reduce((s, a) => s + a.value, 0);
    return { category: c, label: CATEGORY_META[c].label, value, share: snap.totalValue ? value / snap.totalValue : 0 };
  })
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  const greeting = fill(sec.greeting);
  const highlights =
    fill(sec.highlights) ||
    `${snap.year}년 ${snap.orgName}에서는 ${snap.activityCount}개 활동에 청년 ${num(snap.youthCount)}명이 참여해 총 ${num(snap.totalHours)}시간의 봉사가 이루어졌습니다. 기관이 승인한 ${num(snap.approvedCount)}건의 기록을 사회적 가치로 환산했습니다.`;

  return {
    preview: report.status !== 'PUBLISHED',
    version: report.version,
    confirmNo: report.confirmNo,
    orgName: snap.orgName,
    orgTypeLabel: snap.orgType ? ORG_TYPE_LABEL[snap.orgType] : '기관',
    year: snap.year,
    period: `${snap.year}.01 ~ ${snap.year}.${String(lastMonth).padStart(2, '0')}`,
    generatedAt: dateDot(snap.generatedAt),
    totalValue: snap.totalValue,
    totalHours: snap.totalHours,
    youthCount: snap.youthCount,
    approvedCount: snap.approvedCount,
    rejectedCount: snap.rejectedCount,
    pendingCount: snap.pendingCount ?? 0,
    approvalRate: snap.approvalRate,
    activityCount: snap.activityCount,
    weightedShare: snap.weightedShare ?? 0,
    avgHoursPerYouth: snap.youthCount ? snap.totalHours / snap.youthCount : 0,
    months,
    peakMonth: peak.month,
    byActivity: snap.byActivity,
    byDate: snap.byDate ?? [],
    byCategory,
    categoryText: byCategory.map((c) => c.label).join(' · ') || '—',
    headline: sec.headline?.trim() || DEFAULT_HEADLINE,
    greeting: greeting || '인사말을 입력하면 이 자리에 표시됩니다.',
    greetingIsDefault: !greeting,
    signer: sec.signer?.trim() || `${snap.orgName}장`,
    intro: fill(sec.intro) || DEFAULT_INTRO,
    highlights,
    plan: parsePlan(sec.plan ?? ''),
  };
}
