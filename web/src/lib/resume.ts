import type { Activity, Category, Organization, Participation, ResumeActivity, ResumeDoc, User } from '../data/types';

/** 03 수행 업무 대표 활동 수 */
export const FEATURED_MAX = 3;

/** 이력서 활동 묶음의 키 — 공고 id, 공고가 없는 외부 기록은 "활동명|기관명" (서버 youth.py _activity_key 와 같은 규칙) */
export function resumeActivityKey(a: { activityId: string | null; title: string; orgName: string }): string {
  return a.activityId ?? `${a.title}|${a.orgName}`;
}

/** 03 수행 업무에 넣을 활동 — 발급 때 고른 대표 활동(고른 순서), 없으면 승인 시간 상위 3개 */
export function resumeFeatured(doc: ResumeDoc): ResumeActivity[] {
  const picked = (doc.featured ?? [])
    .map((k) => doc.activities.find((a) => resumeActivityKey(a) === k))
    .filter((a): a is ResumeActivity => !!a)
    .slice(0, FEATURED_MAX);
  return picked.length > 0 ? picked : [...doc.activities].sort((a, b) => b.hours - a.hours).slice(0, FEATURED_MAX);
}
import { CATEGORIES, CATEGORY_META } from './sroi';
import { num, pct, won } from './format';

/** 확인 주체 — 1365 확인서 기록은 GreenStep 관리자, 공고 기록은 기관 */
const verifier = (p: Participation): 'ORG' | 'GREENSTEP' => (p.source === '1365' ? 'GREENSTEP' : 'ORG');

/**
 * 봉사 이력서 집계 — 승인(APPROVED) 기록만(기관 승인 · 1365 관리자 확인), 공고별로 묶음.
 * http 모드는 서버(backend/app/routers/youth.py _build_resume)가 같은 규칙으로 만들고, 여기 함수는 mock 모드 발급에 씁니다.
 */
export function buildResumeDoc(input: {
  confirmNo: string;
  issuedAt: string;
  user: Pick<User, 'name' | 'email' | 'school' | 'targetField'>;
  records: Participation[]; // 이 청년의 모든 기록
  activities: Activity[];
  organizations: Organization[];
  featured?: string[]; // 03 수행 업무 대표 활동 키
}): ResumeDoc {
  const { records } = input;
  const approved = records.filter((p) => p.status === 'APPROVED').sort((a, b) => a.date.localeCompare(b.date));
  const rejected = records.filter((p) => p.status === 'REJECTED').length;
  const pending = records.filter((p) => p.status === 'PENDING').length;

  // 공고 id 가 없는 외부 기록은 활동명 + 기관명으로 묶음
  const groups = new Map<string, Participation[]>();
  approved.forEach((p) => {
    const key = p.activityId ?? `${p.activityTitle}|${p.orgName}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  });

  const cards: ResumeActivity[] = [...groups.values()].map((recs) => {
    const first = recs[0];
    const a = input.activities.find((x) => x.id === first.activityId);
    const org = input.organizations.find((o) => o.id === (a?.organizationId ?? first.orgId));
    const reviewed = recs.map((p) => p.reviewedAt?.slice(0, 10) ?? '').filter(Boolean).sort();
    return {
      activityId: first.activityId,
      title: a?.title ?? first.activityTitle,
      category: a?.category ?? first.category,
      orgName: a?.orgName ?? first.orgName,
      orgType: org?.organizationType ?? null,
      address: a ? a.address || a.regionName || '' : first.verifiedPlace || first.place || '',
      description: a?.description ?? '',
      summary: a?.summary ?? '',
      targetGroup: a?.targetGroup ?? '',
      tasks: a ? a.tasks : first.verifiedWork || first.activityTitle,
      hoursPerSession: a?.hoursPerSession ?? first.hours,
      difficultyReason: a?.difficultyReason ?? null,
      sessions: recs.length,
      hours: recs.reduce((s, p) => s + p.hours, 0),
      value: recs.reduce((s, p) => s + p.valueKrw, 0),
      rate: first.rateSnapshot,
      weight: first.weightSnapshot,
      firstDate: first.date,
      lastDate: recs[recs.length - 1].date,
      lastApprovedAt: reviewed.at(-1) ?? null,
      verifiedBy: verifier(first),
    };
  });
  cards.sort((a, b) => a.firstDate.localeCompare(b.firstDate));

  const keys = new Set(cards.map(resumeActivityKey));
  const featured = [...new Set(input.featured ?? [])].filter((k) => keys.has(k)).slice(0, FEATURED_MAX);
  const totalHours = cards.reduce((s, c) => s + c.hours, 0);
  const weightedHours = cards.filter((c) => c.weight > 1).reduce((s, c) => s + c.hours, 0);
  return {
    confirmNo: input.confirmNo,
    issuedAt: input.issuedAt,
    user: input.user,
    activities: cards,
    totalHours,
    totalValue: cards.reduce((s, c) => s + c.value, 0),
    sessions: approved.length,
    orgCount: new Set(cards.map((c) => c.orgName)).size,
    weightedShare: totalHours ? weightedHours / totalHours : 0,
    approvalRate: approved.length / Math.max(1, approved.length + rejected),
    rejectedCount: rejected,
    pendingCount: pending,
    periodStart: cards.reduce((m, c) => (c.firstDate < m ? c.firstDate : m), cards[0]?.firstDate ?? ''),
    periodEnd: cards.reduce((m, c) => (c.lastDate > m ? c.lastDate : m), cards[0]?.lastDate ?? ''),
    participationIds: approved.map((p) => p.id),
    featured,
    records: approved
      .slice()
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
      .map((p) => {
        const a = input.activities.find((x) => x.id === p.activityId);
        return {
          participationId: p.id,
          activityId: p.activityId,
          date: p.date,
          startTime: p.startTime,
          endTime: p.endTime,
          activityTitle: a?.title ?? p.activityTitle,
          orgName: a?.orgName ?? p.orgName,
          category: a?.category ?? p.category,
          hours: p.hours,
          rate: p.rateSnapshot,
          weight: p.weightSnapshot,
          value: p.valueKrw,
          approvedAt: p.reviewedAt?.slice(0, 10) ?? null,
          place: a ? a.address || a.regionName || '' : p.verifiedPlace || p.place || '',
          work: a ? (a.targetGroup || a.tasks ? `대상: ${a.targetGroup || '—'} · 업무: ${a.tasks || '—'}` : a.description) : p.verifiedWork || p.activityTitle,
          verifiedBy: verifier(p),
        };
      }),
  };
}

/* ───────── 화면 표시용 (발급본에서 계산 — 같은 발급본이면 항상 같은 결과) ───────── */

/** 활동 기간 개월 수 (시작 달과 끝 달 포함) */
export function resumeMonths(doc: ResumeDoc): number {
  const [sy, sm] = doc.periodStart.split('-').map(Number);
  const [ey, em] = doc.periodEnd.split('-').map(Number);
  return (ey - sy) * 12 + em - sm + 1;
}

export interface ResumeCategoryRow {
  category: Category;
  label: string;
  hours: number;
  share: number;
}

/** 분야별 승인 시간과 비중 (4개 분야 모두, 0시간 포함) */
export function resumeByCategory(doc: ResumeDoc): ResumeCategoryRow[] {
  return CATEGORIES.map((c) => {
    const hours = doc.activities.filter((a) => a.category === c).reduce((s, a) => s + a.hours, 0);
    return { category: c, label: CATEGORY_META[c].label, hours, share: doc.totalHours ? hours / doc.totalHours : 0 };
  });
}

/** 인적사항 표의 활동 요약 문구 (승인 기록 수치만으로 작성) */
export function resumeSummary(doc: ResumeDoc): string {
  const top = resumeByCategory(doc)
    .filter((c) => c.hours > 0)
    .sort((a, b) => b.hours - a.hours)
    .slice(0, 2)
    .map((c) => c.label);
  const weighted = doc.activities.filter((a) => a.weight > 1).map((a) => a.title);
  const parts = [
    `${resumeMonths(doc)}개월 동안 ${top.join('과 ')} 분야를 중심으로 ${doc.orgCount}개 기관에서 ${doc.sessions}회, 총 ${num(doc.totalHours)}시간의 봉사활동을 기관 승인받았습니다.`,
  ];
  if (weighted.length > 0) {
    parts.push(`「${weighted[0]}」${weighted.length > 1 ? ` 등 ${weighted.length}개 활동` : ''}처럼 직무 난이도 가중치가 적용된 활동이 전체 시간의 ${pct(doc.weightedShare)}를 차지합니다.`);
  }
  parts.push(`이를 사회적 가치로 환산하면 ${won(doc.totalValue)}원입니다.`);
  return parts.join(' ');
}
