import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { ORG_TYPE_LABEL, type OrgApplicant, type Participation } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireApprovedOrg } from '../../components/Guards';
import { Icon } from '../../components/Icon';
import { Empty, ErrorBox, Kpis, Loading, RecordStatus } from '../../components/ui';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { bizNo, dateDot, num, pct, won } from '../../lib/format';
import { WEIGHT_RULES } from '../../lib/sroi';
import { onPopupMessage, openPopup } from '../../lib/popup';

function Body() {
  const { session } = useAuth();
  const org = session!.org!;
  const notify = useToast();
  const dash = useAsync(() => api.org.dashboard(), []);
  const pending = useAsync(() => api.org.participations('PENDING'), []);
  const recent = useAsync(() => api.org.participations(), []);
  const applicants = useAsync(() => api.org.applicants(), []);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    dash.reload();
    pending.reload();
    recent.reload();
    applicants.reload();
    setSelected([]);
  };

  const approve = async (ids: string[]) => {
    setBusy(true);
    try {
      for (const id of ids) await api.org.approve(id);
      notify(`${ids.length}건을 승인했습니다. 청년 이력서와 기관 성과에 반영됩니다.`);
      refresh();
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  // 반려 사유 · 신청자 활동 확인은 새 브라우저 창에서 → 처리되면 그 창이 알려 줌
  const openReject = (p: Participation) =>
    openPopup(`/popup/org/reject/${p.id}`, `greenstep-reject-${p.id}`, { width: 560, height: 480 });
  const openApplicant = (a: OrgApplicant) =>
    openPopup(`/popup/org/applicant/${a.applicationId}`, `greenstep-applicant-${a.applicationId}`, { width: 680, height: 640 });
  useEffect(
    () =>
      onPopupMessage((msg) => {
        if (msg.type === 'greenstep:rejected') notify('기록을 반려했습니다.');
        else if (msg.type === 'greenstep:recorded')
          notify(msg.approved ? '봉사 활동을 승인했습니다. 청년의 봉사 이력서와 기관 집계에 바로 반영됩니다.' : '봉사 활동을 반려했습니다.');
        refresh();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const rows = pending.data ?? [];
  const allChecked = rows.length > 0 && selected.length === rows.length;

  return (
    <div className="flex flex-col gap-8">
      {dash.loading && !dash.data ? (
        <Loading />
      ) : dash.error ? (
        <ErrorBox message={dash.error} onRetry={dash.reload} />
      ) : (
        dash.data && (
          <Kpis
            items={[
              { label: '창출 사회적 가치', value: won(dash.data.totalValue), unit: '원', note: 'GreenStep 산정값 · 승인 기록 기준' },
              { label: '누적 승인 시간', value: num(dash.data.totalHours), unit: '시간' },
              { label: '참여 청년', value: num(dash.data.youthCount), unit: '명', note: `기관 승인률 ${pct(dash.data.approvalRate)}` },
              { label: '승인 대기', value: num(dash.data.pendingCount), unit: '건', note: `게시 중인 활동 ${dash.data.activeActivities}개` },
            ]}
          />
        )
      )}

      <section className="panel">
        <div className="panel-title">
          <h2>신청자 봉사 활동 확인</h2>
          <span className="text-[14px] text-muted">우리 기관 공고에 신청한 청년 {applicants.data?.length ?? 0}명</span>
        </div>
        {applicants.loading && !applicants.data && <Loading />}
        {applicants.error && <ErrorBox message={applicants.error} onRetry={applicants.reload} />}
        {applicants.data && applicants.data.length === 0 && (
          <Empty title="신청한 청년이 없습니다">
            <p>청년이 우리 기관 공고에 신청하면 여기에 표시됩니다.</p>
          </Empty>
        )}
        {applicants.data && applicants.data.length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th>청년</th>
                <th>활동</th>
                <th>활동 기간</th>
                <th className="num">확인 현황</th>
                <th>마지막 활동일</th>
                <th className="num">처리</th>
              </tr>
            </thead>
            <tbody>
              {applicants.data.map((a) => (
                <tr key={a.applicationId}>
                  <td className="font-bold">{a.userName}</td>
                  <td>{a.activityTitle}</td>
                  <td className="whitespace-nowrap text-[14px]">
                    {a.activityStartDate ? dateDot(a.activityStartDate) : '—'} ~ {a.activityEndDate ? dateDot(a.activityEndDate) : '—'}
                  </td>
                  <td className="num whitespace-nowrap">
                    승인 {a.approvedCount}회 · {num(a.approvedHours)}시간
                    {a.rejectedCount > 0 && <p className="text-[12px] text-muted">반려 {a.rejectedCount}회</p>}
                  </td>
                  <td className="whitespace-nowrap">{a.lastDate ? dateDot(a.lastDate) : '—'}</td>
                  <td className="num">
                    <button className="button small primary" onClick={() => openApplicant(a)}>활동 확인</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="activity-note">
          <Icon name="info" small />
          「활동 확인」에서 활동일·시간을 적고 승인하면 바로 청년의 봉사 이력서·기관 KPI·ESG 경영 보고서에 반영됩니다. 반려할 때는 사유를 남겨 주세요.
        </p>
      </section>

      {rows.length > 0 && (
      <section className="panel">
        <div className="panel-title">
          <h2>승인 대기 기록</h2>
          <div className="flex gap-2">
            <button className="button small primary" disabled={busy || selected.length === 0} onClick={() => approve(selected)}>
              선택 {selected.length}건 승인
            </button>
          </div>
        </div>
        {pending.loading && !pending.data && <Loading />}
        {pending.error && <ErrorBox message={pending.error} />}
        {rows.length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 44 }}>
                  <input type="checkbox" aria-label="전체 선택" checked={allChecked} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r.id) : [])} />
                </th>
                <th>제출자</th>
                <th>활동</th>
                <th>활동일 · 시간</th>
                <th className="num">사회적 가치</th>
                <th className="num">처리</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`${p.userName} 기록 선택`}
                      checked={selected.includes(p.id)}
                      onChange={(e) => setSelected(e.target.checked ? [...selected, p.id] : selected.filter((x) => x !== p.id))}
                    />
                  </td>
                  <td className="font-bold">{p.userName}</td>
                  <td>
                    {p.activityTitle}
                    {p.note && <p className="text-[13px] text-muted">메모: {p.note}</p>}
                  </td>
                  <td className="whitespace-nowrap">
                    {dateDot(p.date)} {p.startTime}~{p.endTime}
                    <span className="ml-1 text-muted">({p.hours}h)</span>
                  </td>
                  <td className="num">
                    {won(p.valueKrw)}원
                    <p className="text-[12px] text-muted">
                      {won(p.rateSnapshot)} × {p.weightSnapshot.toFixed(1)}
                    </p>
                  </td>
                  <td className="num">
                    <div className="flex justify-end gap-2">
                      <button className="button small green" disabled={busy} onClick={() => approve([p.id])}>승인</button>
                      <button className="button small danger" disabled={busy} onClick={() => openReject(p)}>반려</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="activity-note">
          <Icon name="info" small />
          승인한 기록만 청년의 봉사 이력서·기관 KPI·ESG 경영 보고서에 집계됩니다. 단가·가중치는 청년이 제출한 시점 값으로 고정되어 있습니다.
        </p>
      </section>
      )}

      <div className="grid gap-6" style={{ gridTemplateColumns: 'minmax(0,1fr) 360px' }}>
        <section className="panel">
          <div className="panel-title">
            <h2>최근 처리 내역</h2>
            <Link className="text-[14px] text-hover hover:underline" to="/org/reports">ESG 경영 보고서 →</Link>
          </div>
          {(recent.data ?? []).filter((p) => p.status !== 'PENDING').length === 0 ? (
            <Empty title="처리한 기록이 없습니다" />
          ) : (
            <table className="table">
              <tbody>
                {(recent.data ?? [])
                  .filter((p) => p.status !== 'PENDING')
                  .sort((a, b) => (b.reviewedAt ?? '').localeCompare(a.reviewedAt ?? ''))
                  .slice(0, 6)
                  .map((p) => (
                    <tr key={p.id}>
                      <td>{dateDot(p.date)}</td>
                      <td>{p.userName}</td>
                      <td>{p.activityTitle}</td>
                      <td className="num">{won(p.valueKrw)}원</td>
                      <td><RecordStatus status={p.status} /></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </section>
        <aside className="panel">
          <div className="panel-title">
            <h2>기관 정보</h2>
          </div>
          <dl className="detail-list" style={{ marginTop: 0 }}>
            <div><dt>기관명</dt><dd>{org.name}</dd></div>
            <div><dt>유형</dt><dd>{ORG_TYPE_LABEL[org.organizationType]}</dd></div>
            <div><dt>사업자번호</dt><dd>{bizNo(org.businessNo)}</dd></div>
            <div><dt>소재지</dt><dd>{org.address}</dd></div>
            <div><dt>공식 이메일</dt><dd>{org.contactEmail}</dd></div>
            <div><dt>담당자</dt><dd>{session!.member?.name} ({session!.member?.email})</dd></div>
          </dl>
          <p className="text-[14px] font-bold">기관 가중치 플래그</p>
          <ul className="mt-2 flex flex-col gap-1 text-[14px]">
            {(Object.keys(WEIGHT_RULES) as (keyof typeof WEIGHT_RULES)[]).map((k) => (
              <li key={k} className="flex justify-between">
                <span>{WEIGHT_RULES[k].label} (+{WEIGHT_RULES[k].add})</span>
                <span className="text-muted">{!WEIGHT_RULES[k].active ? '기준 확정 전' : org[k] ? '적용' : '미적용'}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-muted">가중치는 사회적 가치 금액을 올리므로 운영자만 설정합니다. 기관은 수정할 수 없습니다.</p>
        </aside>
      </div>

    </div>
  );
}

export default function Dashboard() {
  return (
    <SubPage section="orgHome" title="기관 대시보드" desc="승인 대기 기록을 처리하고 기관이 만든 사회적 가치를 확인하세요.">
      <RequireApprovedOrg>
        <Body />
      </RequireApprovedOrg>
    </SubPage>
  );
}
