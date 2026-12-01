import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { ORG_TYPE_LABEL, type OrgApplicant } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireApprovedOrg } from '../../components/Guards';
import { Icon } from '../../components/Icon';
import { Empty, ErrorBox, Kpis, Loading, RecordStatus } from '../../components/ui';
import { ApplicantGroups } from '../../components/ApplicantGroups';
import { useAsync } from '../../lib/useAsync';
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
  const recent = useAsync(() => api.org.participations(), []);
  const applicants = useAsync(() => api.org.applicants(), []);

  const refresh = () => {
    dash.reload();
    recent.reload();
    applicants.reload();
  };

  // 신청자 활동 확인은 새 브라우저 창에서 → 처리되면 그 창이 알려 줌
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
              { label: '게시 중인 활동', value: num(dash.data.activeActivities), unit: '개' },
            ]}
          />
        )
      )}

      <section className="panel">
        <div className="panel-title">
          <h2>신청자 봉사 활동 확인</h2>
        </div>
        {applicants.loading && !applicants.data && <Loading />}
        {applicants.error && <ErrorBox message={applicants.error} onRetry={applicants.reload} />}
        {applicants.data && applicants.data.length === 0 && (
          <Empty title="신청한 청년이 없습니다">
            <p>청년이 우리 기관 공고에 신청하면 여기에 표시됩니다.</p>
          </Empty>
        )}
        {applicants.data && applicants.data.length > 0 && <ApplicantGroups rows={applicants.data} onOpen={openApplicant} />}
        <p className="activity-note">
          <Icon name="info" small />
          「활동 확인」에서 활동일·시간을 적고 승인하면 바로 청년의 봉사 이력서·기관 KPI·ESG 경영 보고서에 반영됩니다. 반려할 때는 사유를 남겨 주세요.
        </p>
      </section>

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
          <p className="text-[13px] text-muted">
            기관 가중치는 공고마다 신청합니다. 공고 등록 때 가산 항목(직무 난이도 +{WEIGHT_RULES.difficulty.add} · 모집 부족 +{WEIGHT_RULES.shortage.add} · 취약 지역 +{WEIGHT_RULES.vulnerable.add})을
            사유와 함께 고르면 GreenStep 관리자가 승인할 때 확정합니다.
          </p>
          <Link className="button small mt-3" to="/org/me">마이페이지에서 정보 수정</Link>
        </aside>
      </div>

    </div>
  );
}

export default function Dashboard() {
  return (
    <SubPage section="orgHome" title="기관 대시보드" desc="신청한 청년의 봉사 활동을 확인하고 기관이 만든 사회적 가치를 확인하세요.">
      <RequireApprovedOrg>
        <Body />
      </RequireApprovedOrg>
    </SubPage>
  );
}
