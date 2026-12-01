import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api';
import { TARGET_FIELDS, type AccountStatus } from '../../data/types';
import { Dialog } from '../../components/Dialog';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Empty, ErrorBox, Kpis, Loading, RecordStatus } from '../../components/ui';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { openPopup } from '../../lib/popup';
import { dateDot, num, period, won } from '../../lib/format';
import { CATEGORY_META, PAY_METHODS } from '../../lib/sroi';

const ACCOUNT: Record<AccountStatus, [string, string]> = { ACTIVE: ['이용 중', 'st-green'], SUSPENDED: ['이용 정지', 'st-danger'], WITHDRAWN: ['탈퇴', 'st-gray'] };
export const AccountBadge = ({ status }: { status: AccountStatus }) => <span className={`st ${ACCOUNT[status][1]}`}>{ACCOUNT[status][0]}</span>;
const METHOD = Object.fromEntries(PAY_METHODS) as Record<string, string>;

/** 발급본 보기 — 새 창 (/popup/admin/resume/:confirmNo) */
export const openResume = (no: string) => openPopup(`/popup/admin/resume/${encodeURIComponent(no)}`, `greenstep-resume-${no}`, { width: 920, height: 900 });

function List() {
  const { data, error, loading, reload } = useAsync(() => api.admin.youths(), []);
  const [q, setQ] = useState('');
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const kw = q.trim().toLowerCase();
  const rows = (data ?? []).filter((r) => !kw || `${r.user.name} ${r.user.email} ${r.user.school}`.toLowerCase().includes(kw));
  return (
    <>
      <div className="filter-row">
        <input className="w-auto" style={{ minWidth: 320, minHeight: 44 }} type="search" placeholder="이름 · 이메일 · 학교 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="청년 회원 검색" />
        <p className="text-[15px] text-muted"><strong className="text-ink">{rows.length}명</strong>의 청년 회원</p>
      </div>
      {rows.length === 0 ? (
        <Empty title="청년 회원이 없습니다" />
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>이름</th>
              <th>이메일 · 학교</th>
              <th>가입일</th>
              <th className="num">승인 시간</th>
              <th className="num">사회적 가치</th>
              <th className="num">기록 · 이력서</th>
              <th>상태</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.user.id}>
                <td><Link className="font-bold hover:text-hover hover:underline" to={`/admin/youth/${r.user.id}`}>{r.user.name}</Link></td>
                <td>
                  {r.user.email}
                  <p className="text-[13px] text-muted">{r.user.school || '학교 미입력'}</p>
                </td>
                <td className="whitespace-nowrap">{dateDot(r.user.createdAt)}</td>
                <td className="num">{num(r.approvedHours)}h</td>
                <td className="num">{won(r.approvedValue)}원</td>
                <td className="num whitespace-nowrap">
                  {r.recordCount}건 · {r.resumeCount}부
                  {r.pendingExternal > 0 && <p className="text-[12px] text-muted">1365 검증 대기 {r.pendingExternal}</p>}
                </td>
                <td><AccountBadge status={r.user.accountStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function Detail({ id }: { id: string }) {
  const notify = useToast();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(() => api.admin.youth(id), [id]);
  const [edit, setEdit] = useState<{ name: string; email: string; school: string; targetField: string; newPassword: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? '회원을 찾을 수 없습니다.'} onRetry={reload} />;
  const { user } = data;
  const approved = data.participations.filter((p) => p.status === 'APPROVED');
  const saveEdit = async () => {
    if (!edit) return;
    setBusy(true);
    try {
      await api.admin.updateYouth(user.id, { ...edit, newPassword: edit.newPassword || undefined });
      notify(edit.newPassword ? '회원 정보와 비밀번호를 변경했습니다.' : '회원 정보를 수정했습니다.');
      setEdit(null);
      reload();
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!confirm(`${user.name}님의 계정을 삭제할까요?
개인정보는 지워지고 다시 로그인할 수 없습니다. 봉사 기록 수치는 기관 집계를 위해 남습니다.`)) return;
    try {
      await api.admin.deleteUser(user.id);
      notify('계정을 삭제했습니다.');
      navigate('/admin/youth');
    } catch (e) {
      notify(errorMessage(e));
    }
  };
  const toggle = async () => {
    const next = user.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    if (!confirm(next === 'SUSPENDED' ? `${user.name}님의 이용을 정지할까요? 로그인할 수 없게 됩니다.` : `${user.name}님의 이용 정지를 해제할까요?`)) return;
    try {
      await api.admin.setUserStatus(user.id, next);
      notify(next === 'SUSPENDED' ? '이용을 정지했습니다.' : '이용 정지를 해제했습니다.');
      reload();
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <Link className="text-[14px] text-hover hover:underline" to="/admin/youth">← 청년 회원 목록</Link>
      <section className="panel">
        <div className="panel-title">
          <h2>개인정보</h2>
          {user.accountStatus !== 'WITHDRAWN' && (
            <div className="flex gap-2">
              <button className="button small" onClick={() => setEdit({ name: user.name, email: user.email, school: user.school, targetField: user.targetField, newPassword: '' })}>
                정보 수정
              </button>
              <button className="button small" onClick={toggle}>{user.accountStatus === 'ACTIVE' ? '이용 정지' : '정지 해제'}</button>
              <button className="button small danger" onClick={remove}>계정 삭제</button>
            </div>
          )}
        </div>
        <dl className="detail-list" style={{ marginTop: 0 }}>
          <div><dt>이름</dt><dd>{user.name}</dd></div>
          <div><dt>이메일</dt><dd>{user.email}</dd></div>
          <div><dt>학교 · 전공</dt><dd>{user.school || '—'}</dd></div>
          <div><dt>희망 분야</dt><dd>{user.targetField || '—'}</dd></div>
          <div><dt>마케팅 수신</dt><dd>{user.marketingConsent ? '동의' : '미동의'}</dd></div>
          <div><dt>가입일</dt><dd>{dateDot(user.createdAt)}</dd></div>
          <div><dt>계정 상태</dt><dd><AccountBadge status={user.accountStatus} /></dd></div>
          <div><dt>관심 활동</dt><dd>{data.savedCount}개</dd></div>
        </dl>
      </section>

      <Dialog
        open={edit !== null}
        title="청년 회원 정보 수정"
        onClose={() => setEdit(null)}
        actions={
          <>
            <button className="button" onClick={() => setEdit(null)}>취소</button>
            <button className="button primary" disabled={busy} onClick={saveEdit}>저장</button>
          </>
        }
      >
        {edit && (
          <div className="flex flex-col gap-4">
            <div className="field">
              <label htmlFor="ay-name">이름</label>
              <input id="ay-name" maxLength={100} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ay-email">이메일 (로그인 ID)</label>
              <input id="ay-email" type="email" maxLength={255} value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ay-school">학교 · 전공</label>
              <input id="ay-school" maxLength={200} value={edit.school} onChange={(e) => setEdit({ ...edit, school: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ay-target">희망 분야</label>
              <select id="ay-target" value={edit.targetField} onChange={(e) => setEdit({ ...edit, targetField: e.target.value })}>
                <option value="">선택 안 함</option>
                {TARGET_FIELDS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ay-pw">새 비밀번호 (바꿀 때만)</label>
              <input id="ay-pw" type="password" autoComplete="new-password" value={edit.newPassword} onChange={(e) => setEdit({ ...edit, newPassword: e.target.value })} />
              <p className="help">영문·숫자 포함 8자 이상. 비워 두면 그대로입니다.</p>
            </div>
          </div>
        )}
      </Dialog>

      <Kpis
        items={[
          { label: '승인 사회적 가치', value: won(approved.reduce((s, p) => s + p.valueKrw, 0)), unit: '원' },
          { label: '승인 시간', value: num(approved.reduce((s, p) => s + p.hours, 0)), unit: '시간', note: `승인 ${approved.length}건` },
          { label: '신청 활동', value: num(data.applications.filter((a) => a.status === 'APPLIED').length), unit: '건' },
          { label: '발급 이력서', value: num(data.resumes.length), unit: '부' },
        ]}
      />

      <section className="panel">
        <div className="panel-title"><h2>봉사 활동 기록</h2></div>
        {data.participations.length === 0 ? (
          <Empty title="활동 기록이 없습니다" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>활동일</th>
                <th>활동 · 기관</th>
                <th className="num">시간</th>
                <th className="num">사회적 가치</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {data.participations.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap">{dateDot(p.date)}</td>
                  <td>
                    <p className="font-bold">{p.activityTitle}</p>
                    <p className="text-[13px] text-muted">
                      {p.orgName} · {CATEGORY_META[p.category].label} · {p.source === '1365' ? '1365 확인서' : 'GreenStep 공고'}
                    </p>
                    {p.rejectReason && <p className="text-[13px] text-danger">반려 사유: {p.rejectReason}</p>}
                  </td>
                  <td className="num whitespace-nowrap">{p.startTime}~{p.endTime} ({p.hours}h)</td>
                  <td className="num">{won(p.valueKrw)}원</td>
                  <td><RecordStatus status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="grid gap-6" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <section className="panel">
          <div className="panel-title"><h2>발급한 봉사 이력서</h2></div>
          {data.resumes.length === 0 ? (
            <Empty title="발급한 이력서가 없습니다" />
          ) : (
            <table className="table">
              <tbody>
                {data.resumes.map((r) => (
                  <tr key={r.confirmNo}>
                    <td>
                      <p className="font-bold">{r.confirmNo}</p>
                      <p className="text-[13px] text-muted">{dateDot(r.issuedAt)} · {num(r.totalHours)}시간 · {won(r.totalValue)}원</p>
                    </td>
                    <td className="num"><button className="button small" onClick={() => openResume(r.confirmNo)}>보기</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="panel">
          <div className="panel-title"><h2>신청 내역 · 결제</h2></div>
          {data.applications.length === 0 ? (
            <p className="text-muted">신청한 활동이 없습니다.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-[14px]">
              {data.applications.map((a) => (
                <li key={a.id} className="flex justify-between gap-3">
                  <Link className="hover:text-hover hover:underline" to={`/activities/${a.activityId}`}>{a.activity.title}</Link>
                  <span className="whitespace-nowrap text-muted">
                    {period(a.activity.activityStartDate, a.activity.activityEndDate)} · {a.status === 'APPLIED' ? '신청' : '취소'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-5 text-[14px] font-bold">결제 내역</p>
          {data.payments.length === 0 ? (
            <p className="text-[14px] text-muted">결제 내역이 없습니다.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1 text-[14px]">
              {data.payments.map((p) => (
                <li key={p.id} className="flex justify-between">
                  <span>봉사 이력서 · {METHOD[p.method] ?? p.method}</span>
                  <span className="text-muted">{won(p.amountKrw)}원 · {dateDot(p.paidAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export default function AdminYouth() {
  const { id } = useParams();
  return (
    <SubPage section="adminYouth" title={id ? '청년 회원 상세' : '청년 회원'} desc="청년 회원의 개인정보, 봉사 활동, 발급한 봉사 이력서를 확인합니다.">
      <RequireRole role="ADMIN">{id ? <Detail id={id} /> : <List />}</RequireRole>
    </SubPage>
  );
}
