import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../../api';
import type { ActivityStatus } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Icon } from '../../components/Icon';
import { ActivityStatusBadge, Empty, ErrorBox, Loading, RecordStatus, WeightBadge, weightFlagText } from '../../components/ui';
import { useAsync } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { onPopupMessage, openPopup } from '../../lib/popup';
import { dateDot, period, won } from '../../lib/format';
import { CATEGORY_META, weightOf } from '../../lib/sroi';

/** 처리 창에서 알려 오면 목록 새로고침 */
function useReviewed(target: 'activity' | 'record', reload: () => void) {
  const notify = useToast();
  useEffect(
    () =>
      onPopupMessage((msg) => {
        if (msg.type !== 'greenstep:reviewed' || msg.target !== target) return;
        notify(msg.approved ? '승인했습니다.' : '반려했습니다.');
        reload();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
}

/* ───────── 공고 승인 ───────── */

type ATab = ActivityStatus | '';
const A_TABS: [ATab, string][] = [
  ['PENDING', '승인 대기 · 가중치 재확인'],
  ['RECRUITING', '모집 중'],
  ['REJECTED', '반려'],
  ['', '전체'],
];

function Activities() {
  const [tab, setTab] = useState<ATab>('PENDING');
  const list = useAsync(() => api.admin.activities(tab), [tab]);
  useReviewed('activity', list.reload);
  const open = (id: string) => openPopup(`/popup/admin/activity/${id}`, `greenstep-review-${id}`, { width: 760, height: 860 });

  return (
    <>
      <div className="filter-row">
        <div className="filters">
          {A_TABS.map(([t, l]) => (
            <button key={l} className="filter" aria-pressed={tab === t} onClick={() => setTab(t)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {list.loading && !list.data && <Loading />}
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <Empty title={tab === 'PENDING' ? '승인 대기 중인 공고가 없습니다' : '해당하는 공고가 없습니다'} />}
      {list.data && list.data.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>상태</th>
              <th>공고 · 기관</th>
              <th>활동 기간</th>
              <th>신청 가산 항목</th>
              <th>가중치</th>
              <th className="num">처리</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((a) => (
              <tr key={a.id}>
                <td>
                  <ActivityStatusBadge status={a.status} />
                  {a.status === 'RECRUITING' && a.weightStatus === 'CANDIDATE' && <p className="mt-1"><span className="st st-warn">가중치 재확인</span></p>}
                </td>
                <td>
                  <p className="font-bold">{a.title}</p>
                  <p className="text-[13px] text-muted">{a.orgName} · {CATEGORY_META[a.category].label} · 요청 {dateDot(a.updatedAt)}</p>
                  {a.reviewReason && (a.status === 'REJECTED' || a.status === 'RECRUITING') && <p className="text-[13px] text-danger">반려 사유: {a.reviewReason}</p>}
                </td>
                <td className="whitespace-nowrap">{period(a.activityStartDate, a.activityEndDate)}</td>
                <td className="text-[14px]">
                  {weightFlagText(a.weightFlags)}
                  {(a.status === 'PENDING' || a.weightStatus === 'CANDIDATE') && <p className="text-[12px] text-muted">신청 시 {weightOf(a.weightFlags).toFixed(1)}</p>}
                </td>
                <td><WeightBadge status={a.weightStatus} weight={a.weight} /></td>
                <td className="num">
                  {a.status === 'PENDING' || (a.status === 'RECRUITING' && a.weightStatus === 'CANDIDATE') ? (
                    <button className="button small primary" onClick={() => open(a.id)}>검토</button>
                  ) : (
                    <Link className="button small" to={`/activities/${a.id}`}>보기</Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="activity-note">
        <Icon name="info" small />
        기관이 게시를 요청한 공고는 여기서 승인해야 공개됩니다. 승인할 때 기관이 신청한 가산 항목을 확인해 최종 가중치를 확정합니다(최대 1.5). 반려하면 사유가 기관에 표시됩니다.
        모집 중인 공고의 가산 항목을 기관이 바꾸면 「가중치 재확인」으로 다시 올라옵니다(확인 전까지 1.0 적용).
      </p>
    </>
  );
}

/* ───────── 1365 확인서 검증 ───────── */

type RTab = 'PENDING' | 'APPROVED' | 'REJECTED' | '';
const R_TABS: [RTab, string][] = [
  ['PENDING', '검증 대기'],
  ['APPROVED', '승인'],
  ['REJECTED', '반려'],
  ['', '전체'],
];

function Records() {
  const [tab, setTab] = useState<RTab>('PENDING');
  const list = useAsync(() => api.admin.externalRecords(tab), [tab]);
  useReviewed('record', list.reload);
  const open = (id: string) => openPopup(`/popup/admin/record/${id}`, `greenstep-record-${id}`, { width: 900, height: 900 });

  return (
    <>
      <div className="filter-row">
        <div className="filters">
          {R_TABS.map(([t, l]) => (
            <button key={l} className="filter" aria-pressed={tab === t} onClick={() => setTab(t)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {list.loading && !list.data && <Loading />}
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <Empty title={tab === 'PENDING' ? '검증 대기 중인 확인서가 없습니다' : '해당하는 기록이 없습니다'} />}
      {list.data && list.data.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>제출자</th>
              <th>활동 · 수요처</th>
              <th>활동일 · 시간</th>
              <th className="num">사회적 가치</th>
              <th>상태</th>
              <th className="num">처리</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((p) => (
              <tr key={p.id}>
                <td className="font-bold">
                  <Link className="hover:text-hover hover:underline" to={`/admin/youth/${p.userId}`}>{p.userName}</Link>
                </td>
                <td>
                  <p className="font-bold">{p.activityTitle}</p>
                  <p className="text-[13px] text-muted">{p.orgName} · {CATEGORY_META[p.category].label}{p.place ? ` · ${p.place}` : ''} · 첨부 {p.certificates?.length ? `${p.certificates.length}장` : p.certificateName ?? '없음'}</p>
                  {p.rejectReason && <p className="text-[13px] text-danger">반려 사유: {p.rejectReason}</p>}
                </td>
                <td className="whitespace-nowrap">{dateDot(p.date)} {p.startTime}~{p.endTime} ({p.hours}h)</td>
                <td className="num">{won(p.valueKrw)}원</td>
                <td><RecordStatus status={p.status} /></td>
                <td className="num">
                  <button className={`button small${p.status === 'EXTERNAL_PENDING' ? ' primary' : ''}`} onClick={() => open(p.id)}>
                    {p.status === 'EXTERNAL_PENDING' ? '검증' : '보기'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="activity-note">
        <Icon name="info" small />
        청년이 올린 1365 활동확인서를 보고 활동명·날짜·시간이 맞으면 승인합니다. 승인한 기록은 청년의 봉사 이력서에 반영되고(가중치 1.0), 반려하면 사유가 청년에게 표시됩니다.
      </p>
    </>
  );
}

export default function AdminReview() {
  const { pathname } = useLocation();
  const records = pathname.startsWith('/admin/records');
  return (
    <SubPage
      section="adminReview"
      title={records ? '1365 확인서 검증' : '공고 승인'}
      desc={records ? '청년이 제출한 1365 활동확인서를 확인하고 승인 / 반려합니다.' : '기관이 게시를 요청한 공고를 확인하고 가중치를 확정해 승인 / 반려합니다.'}
    >
      <RequireRole role="ADMIN">{records ? <Records /> : <Activities />}</RequireRole>
    </SubPage>
  );
}
