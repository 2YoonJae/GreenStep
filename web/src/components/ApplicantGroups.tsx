import { useMemo, useState } from 'react';
import type { OrgApplicant } from '../data/types';
import { Empty } from './ui';
import { CATEGORY_META } from '../lib/sroi';
import { dateDot, num } from '../lib/format';

/** 신청한 날짜 요약 — "12.05 · 12.12 외 3일" */
function appliedText(a: OrgApplicant) {
  const ds = a.days.filter((d) => d.applied).map((d) => d.date.slice(5).replace('-', '.'));
  if (ds.length === 0) return <span className="text-muted">날짜 없음</span>;
  return `${ds.slice(0, 3).join(' · ')}${ds.length > 3 ? ` 외 ${ds.length - 3}일` : ''} (${ds.length}일)`;
}
const waiting = (a: OrgApplicant) => a.days.filter((d) => d.applied && d.status === null).length;

interface Group {
  activityId: string;
  title: string;
  rows: OrgApplicant[];
  start: string | null;
  end: string | null;
  approvedHours: number;
}

/**
 * 신청자 봉사 활동 확인 — 공고(활동)별로 묶어 그 활동에 신청한 청년을 보여 줌.
 * 기관 대시보드와 관리자 기관 상세에서 같이 씀. 활동 선택 · 청년 이름 검색으로 좁혀 볼 수 있음.
 */
export function ApplicantGroups({ rows, onOpen }: { rows: OrgApplicant[]; onOpen: (a: OrgApplicant) => void }) {
  const [activity, setActivity] = useState('');
  const [q, setQ] = useState('');

  const groups = useMemo(() => {
    const map = new Map<string, Group>();
    for (const a of rows) {
      const g = map.get(a.activityId) ?? { activityId: a.activityId, title: a.activityTitle, rows: [], start: a.activityStartDate, end: a.activityEndDate, approvedHours: 0 };
      g.rows.push(a);
      g.approvedHours += a.approvedHours;
      map.set(a.activityId, g);
    }
    // 활동 시작일 늦은(최근) 순, 같은 활동 안에서는 신청일 순
    return [...map.values()]
      .map((g) => ({ ...g, rows: [...g.rows].sort((x, y) => x.appliedAt.localeCompare(y.appliedAt)) }))
      .sort((x, y) => (y.start ?? '').localeCompare(x.start ?? '') || x.title.localeCompare(y.title));
  }, [rows]);

  const kw = q.trim().toLowerCase();
  const shown = groups
    .filter((g) => !activity || g.activityId === activity)
    .map((g) => ({ ...g, rows: g.rows.filter((a) => !kw || a.userName.toLowerCase().includes(kw)) }))
    .filter((g) => g.rows.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="field" style={{ minWidth: 280 }}>
          <label htmlFor="ap-activity">활동</label>
          <select id="ap-activity" value={activity} onChange={(e) => setActivity(e.target.value)}>
            <option value="">전체 활동 ({groups.length}개)</option>
            {groups.map((g) => (
              <option key={g.activityId} value={g.activityId}>
                {g.title} · 신청 {g.rows.length}명
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ minWidth: 220 }}>
          <label htmlFor="ap-q">청년 이름</label>
          <input id="ap-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름 검색" />
        </div>
      </div>

      {shown.length === 0 && <Empty title="조건에 맞는 신청자가 없습니다" />}
      {shown.map((g) => {
        const first = g.rows[0];
        return (
          <div key={g.activityId} className="rounded-lg border border-line">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-surface px-5 py-4" style={{ borderRadius: '8px 8px 0 0' }}>
              <div>
                <p className="flex flex-wrap items-center gap-2 font-bold">
                  <span className="st st-blue">{CATEGORY_META[first.category].label}</span>
                  {g.title}
                </p>
                <p className="mt-1 text-[13px] text-muted">
                  활동 기간 {g.start ? dateDot(g.start) : '—'} ~ {g.end ? dateDot(g.end) : '—'}
                  {first.dailyStartTime && ` · 매일 ${first.dailyStartTime} ~ ${first.dailyEndTime}`} · 회당 {first.hoursPerSession}시간
                </p>
              </div>
              <p className="text-[14px] text-muted">
                신청 청년 <strong className="text-ink">{g.rows.length}명</strong> · 승인 {num(g.approvedHours)}시간
              </p>
            </div>
            <table className="table" style={{ marginTop: 0 }}>
              <thead>
                <tr>
                  <th>청년</th>
                  <th>신청 날짜</th>
                  <th className="num">확인 현황</th>
                  <th>마지막 활동일</th>
                  <th className="num">처리</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((a) => (
                  <tr key={a.applicationId}>
                    <td className="font-bold">{a.userName}</td>
                    <td className="text-[14px]">
                      {appliedText(a)}
                      <p className="text-[12px] text-muted">신청 {dateDot(a.appliedAt)}</p>
                    </td>
                    <td className="num whitespace-nowrap">
                      승인 {a.approvedCount}회 · {num(a.approvedHours)}시간
                      {(a.rejectedCount > 0 || waiting(a) > 0) && (
                        <p className="text-[12px] text-muted">
                          {[a.rejectedCount > 0 && `반려 ${a.rejectedCount}회`, waiting(a) > 0 && `미확인 ${waiting(a)}일`].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap">{a.lastDate ? dateDot(a.lastDate) : '—'}</td>
                    <td className="num">
                      <button className="button small primary" onClick={() => onOpen(a)}>활동 확인</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
