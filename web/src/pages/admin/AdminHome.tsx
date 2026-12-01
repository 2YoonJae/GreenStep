import { Link } from 'react-router-dom';
import { api } from '../../api';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Empty, ErrorBox, Kpis, Loading } from '../../components/ui';
import { useAsync } from '../../lib/useAsync';
import { dateDot, num, won } from '../../lib/format';
import { CATEGORY_META } from '../../lib/sroi';

function Body() {
  const ov = useAsync(() => api.admin.overview(), []);
  const acts = useAsync(() => api.admin.activities('PENDING'), []);
  const recs = useAsync(() => api.admin.externalRecords('PENDING'), []);

  return (
    <div className="flex flex-col gap-8">
      {ov.loading && !ov.data && <Loading />}
      {ov.error && <ErrorBox message={ov.error} onRetry={ov.reload} />}
      {ov.data && (
        <>
          <Kpis
            items={[
              { label: '청년 회원', value: num(ov.data.youthCount), unit: '명' },
              { label: '등록 기관', value: num(ov.data.orgCount), unit: '곳', note: `기관 직원 ${num(ov.data.memberCount)}명` },
              { label: '공고 승인 대기', value: num(ov.data.pendingActivities), unit: '건' },
              { label: '1365 확인서 검증 대기', value: num(ov.data.pendingExternal), unit: '건' },
            ]}
          />
          <Kpis
            items={[
              { label: '누적 사회적 가치', value: won(ov.data.totalValue), unit: '원', note: '승인 기록 기준' },
              { label: '누적 승인 시간', value: num(ov.data.totalHours), unit: '시간' },
              { label: '결제 건수', value: num(ov.data.paymentCount), unit: '건', note: '목업 결제' },
              { label: '결제 합계', value: won(ov.data.paymentTotal), unit: '원', note: '이력서 3,000원 · 보고서 10,000원' },
            ]}
          />
        </>
      )}

      <div className="grid gap-6" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <section className="panel">
          <div className="panel-title">
            <h2>공고 승인 대기</h2>
            <Link className="text-[14px] text-hover hover:underline" to="/admin/activities">공고 승인 →</Link>
          </div>
          {acts.loading && !acts.data && <Loading />}
          {acts.data && acts.data.length === 0 && <Empty title="승인 대기 중인 공고가 없습니다" />}
          {acts.data && acts.data.length > 0 && (
            <table className="table">
              <tbody>
                {acts.data.slice(0, 6).map((a) => (
                  <tr key={a.id}>
                    <td>
                      <p className="font-bold">{a.title}</p>
                      <p className="text-[13px] text-muted">{a.orgName} · {CATEGORY_META[a.category].label}</p>
                    </td>
                    <td className="num text-[13px] text-muted">{dateDot(a.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="panel">
          <div className="panel-title">
            <h2>1365 확인서 검증 대기</h2>
            <Link className="text-[14px] text-hover hover:underline" to="/admin/records">확인서 검증 →</Link>
          </div>
          {recs.loading && !recs.data && <Loading />}
          {recs.data && recs.data.length === 0 && <Empty title="검증 대기 중인 확인서가 없습니다" />}
          {recs.data && recs.data.length > 0 && (
            <table className="table">
              <tbody>
                {recs.data.slice(0, 6).map((p) => (
                  <tr key={p.id}>
                    <td>
                      <p className="font-bold">{p.userName} · {p.activityTitle}</p>
                      <p className="text-[13px] text-muted">{p.orgName} · {dateDot(p.date)} · {p.hours}시간</p>
                    </td>
                    <td className="num text-[13px] text-muted">{dateDot(p.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link className="button primary" to="/admin/orgs/new">기관 등록 · 코드 키 발급</Link>
        <Link className="button" to="/admin/youth">청년 회원 관리</Link>
        <Link className="button" to="/admin/orgs">기관 관리</Link>
      </div>
    </div>
  );
}

export default function AdminHome() {
  return (
    <SubPage section="adminHome" title="관리자 홈" desc="GreenStep 운영 현황과 처리할 심사를 한눈에 봅니다.">
      <RequireRole role="ADMIN">
        <Body />
      </RequireRole>
    </SubPage>
  );
}
