import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { openForm } from '../popup/FormWindows';
import { residenceText } from '../../components/ResidenceFields';
import { onPopupMessage } from '../../lib/popup';
import { AccountSecurity } from '../../components/AccountSecurity';
import { Empty, ErrorBox, Kpis, Loading } from '../../components/ui';
import { RecordStatusButton, RecordTitleButton } from '../popup/RecordWindow';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { sumHours, sumValue } from '../../lib/aggregate';
import { dateDot, daysUntil, num, period, won } from '../../lib/format';

function Body() {
  const { session, refresh } = useAuth();
  const notify = useToast();
  const user = session!.user!;
  const apps = useAsync(() => api.applications.mine(), []);
  const recs = useAsync(() => api.participations.mine(), []);
  const saved = useAsync(() => api.saved.list(), []);

  // 회원정보 수정은 새 창(/popup/me/profile) — 저장하면 세션을 다시 불러옴
  useEffect(
    () =>
      onPopupMessage((msg) => {
        if (msg.type === 'greenstep:saved' && msg.target === 'profile') {
          refresh();
          notify(msg.message);
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const cancel = async (activityId: string) => {
    if (!confirm('이 활동 신청을 취소할까요?')) return;
    try {
      await api.applications.cancel(activityId);
      notify('신청을 취소했습니다.');
      apps.reload();
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  const list = recs.data ?? [];
  return (
    <div className="flex flex-col gap-8">
      <div className="panel flex items-center gap-6">
        <span className="caption-check" style={{ width: 56, height: 56 }}>
          <span className="text-xl font-bold">{user.name.slice(0, 1)}</span>
        </span>
        <div className="flex-1">
          <p className="text-xl font-bold">{user.name}님</p>
          <p className="text-[15px] text-muted">
            {user.school || '학교 미입력'} · {residenceText(user) || '거주 지역 미입력'} · {user.email}
          </p>
        </div>
        <button className="button small" onClick={() => openForm.profile()}>회원정보 수정</button>
        <Link className="button primary small" to="/me/resume">봉사 이력서 발급</Link>
      </div>

      {recs.loading ? (
        <Loading />
      ) : recs.error ? (
        <ErrorBox message={recs.error} onRetry={recs.reload} />
      ) : (
        <Kpis
          items={[
            { label: '누적 사회적 가치', value: won(sumValue(list)), unit: '원', note: '기관 승인 기록 기준' },
            { label: '인증 활동 시간', value: num(sumHours(list)), unit: '시간' },
            { label: '승인 대기', value: num(list.filter((p) => p.status === 'PENDING').length), unit: '건' },
            { label: '검증 대기 (1365)', value: num(list.filter((p) => p.status === 'EXTERNAL_PENDING').length), unit: '건', note: '검증 전 집계 미반영' },
          ]}
        />
      )}

      <section className="panel">
        <div className="panel-title">
          <h2>신청 내역</h2>
          <Link className="text-[14px] text-hover hover:underline" to="/activities">활동 더 찾기 →</Link>
        </div>
        {apps.loading && <Loading />}
        {apps.error && <ErrorBox message={apps.error} />}
        {apps.data && apps.data.length === 0 && <Empty title="신청한 활동이 없습니다"><p>관심 있는 봉사활동을 찾아 신청해 보세요.</p></Empty>}
        {apps.data && apps.data.length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th>활동</th>
                <th>기관</th>
                <th>신청 날짜</th>
                <th>상태</th>
                <th className="num">관리</th>
              </tr>
            </thead>
            <tbody>
              {apps.data.map((ap) => {
                const a = ap.activity;
                const started = daysUntil(a.activityStartDate) <= 0;
                const ended = daysUntil(a.activityEndDate) < 0;
                return (
                  <tr key={ap.id}>
                    <td><Link className="font-bold hover:text-hover hover:underline" to={`/activities/${a.id}`}>{a.title}</Link></td>
                    <td>{a.orgName}</td>
                    <td className="text-[14px]">
                      {ap.dates?.length ? (
                        <>
                          {ap.dates.map((x) => x.date.slice(5).replace('-', '.')).join(' · ')}
                          <p className="text-[12px] text-muted">{ap.dates.length}일 · {ap.dates[0].startTime} ~ {ap.dates[0].endTime}</p>
                        </>
                      ) : (
                        period(a.activityStartDate, a.activityEndDate)
                      )}
                    </td>
                    <td>{ended ? <span className="st st-gray">활동 종료</span> : started ? <span className="st st-green">활동 중</span> : <span className="st st-blue">시작 D-{daysUntil(a.activityStartDate)}</span>}</td>
                    <td className="num">
                      <div className="flex justify-end gap-2">
                        {!ended && a.status === 'RECRUITING' && <Link className="button small" to={`/activities/${a.id}`}>날짜 변경</Link>}
                        {!started && <button className="button small" onClick={() => cancel(a.id)}>신청 취소</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <div className="panel-title">
          <h2>최근 활동 기록</h2>
          <Link className="text-[14px] text-hover hover:underline" to="/me/records">전체 기록 보기 →</Link>
        </div>
        {list.length === 0 ? (
          <Empty title="제출한 활동 기록이 없습니다" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>활동일</th>
                <th>활동</th>
                <th className="num">시간</th>
                <th className="num">사회적 가치</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {list.slice(0, 5).map((p) => (
                <tr key={p.id}>
                  <td>{dateDot(p.date)}</td>
                  <td><RecordTitleButton p={p} /><span className="ml-2 text-[13px] text-muted">{p.orgName}</span></td>
                  <td className="num">{p.hours}h</td>
                  <td className="num">{won(p.valueKrw)}원</td>
                  <td><RecordStatusButton p={p} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <div className="panel-title">
          <h2>관심 활동</h2>
          <Link className="text-[14px] text-hover hover:underline" to="/activities?saved=1">관심 활동 모아 보기 →</Link>
        </div>
        {saved.loading && !saved.data && <Loading />}
        {saved.data && saved.data.length === 0 && <Empty title="저장한 관심 활동이 없습니다"><p>봉사활동 찾기에서 책갈피 버튼으로 저장해 보세요.</p></Empty>}
        {saved.data && saved.data.length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th>활동</th>
                <th>기관</th>
                <th>모집 마감</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {saved.data.slice(0, 5).map((a) => {
                const open = a.status === 'RECRUITING' && daysUntil(a.recruitEndDate) >= 0;
                return (
                  <tr key={a.id}>
                    <td><Link className="font-bold hover:text-hover hover:underline" to={`/activities/${a.id}`}>{a.title}</Link></td>
                    <td>{a.orgName}</td>
                    <td>{dateDot(a.recruitEndDate)}</td>
                    <td>{open ? <span className="st st-blue">모집 중</span> : <span className="st st-gray">모집 마감</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <AccountSecurity withdrawNote="탈퇴하면 진행 중인 활동 신청이 취소되고 관심 활동이 삭제됩니다." />

    </div>
  );
}

export default function MyPage() {
  return (
    <SubPage section="youthMy" title="마이페이지" desc="신청 내역과 활동 기록, 관심 활동을 확인하고 회원정보·비밀번호를 관리하세요.">
      <RequireRole role="YOUTH">
        <Body />
      </RequireRole>
    </SubPage>
  );
}
