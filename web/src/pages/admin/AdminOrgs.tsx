import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api';
import { ORG_TYPE_LABEL, type AdminOrgDetail, type AdminOrgInput, type OrgMember, type OrgType } from '../../data/types';
import type { AdminMemberInput } from '../../api/types';
import { Dialog } from '../../components/Dialog';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Icon } from '../../components/Icon';
import { ActivityStatusBadge, BarChart, Empty, ErrorBox, Kpis, Loading, WeightBadge } from '../../components/ui';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { onPopupMessage, openPopup } from '../../lib/popup';
import { bizNo, dateDot, num, pct, won } from '../../lib/format';
import { CATEGORY_META } from '../../lib/sroi';
import { AccountBadge } from './AdminYouth';

const ROLE_LABEL = { OWNER: '기관 관리자', MANAGER: '담당자' } as const;
const REPORT_STATUS = { DRAFT: ['작성 중', 'st-gray'], PAID: ['결제 완료', 'st-blue'], PUBLISHED: ['발행 완료', 'st-green'] } as const;
const EMAIL = /^\S+@\S+\.\S+$/;

export const openReport = (id: string) => openPopup(`/popup/admin/report/${id}`, `greenstep-report-${id}`, { width: 1240, height: 900 });

function OrgStatus({ status }: { status: string }) {
  return status === 'APPROVED' ? <span className="st st-green">이용 중</span> : status === 'REJECTED' ? <span className="st st-danger">이용 중지</span> : <span className="st st-warn">확인 중</span>;
}

/* ───────── 목록 ───────── */

function List() {
  const { data, error, loading, reload } = useAsync(() => api.admin.orgs(), []);
  const [q, setQ] = useState('');
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const kw = q.trim().toLowerCase();
  const rows = (data ?? []).filter((r) => !kw || `${r.org.name} ${r.org.businessNo} ${r.org.address}`.toLowerCase().includes(kw));
  return (
    <>
      <div className="filter-row">
        <input className="w-auto" style={{ minWidth: 320, minHeight: 44 }} type="search" placeholder="기관명 · 사업자번호 · 주소 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="기관 검색" />
        <Link className="button primary small" to="/admin/orgs/new">
          <Icon name="plus" small />
          기관 등록 · 코드 키 발급
        </Link>
      </div>
      {rows.length === 0 ? (
        <Empty title="등록된 기관이 없습니다" />
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>기관</th>
              <th>사업자번호</th>
              <th>기관 코드 키</th>
              <th className="num">직원</th>
              <th className="num">공고</th>
              <th className="num">보고서</th>
              <th>상태</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.org.id}>
                <td>
                  <Link className="font-bold hover:text-hover hover:underline" to={`/admin/orgs/${r.org.id}`}>{r.org.name}</Link>
                  <p className="text-[13px] text-muted">{ORG_TYPE_LABEL[r.org.organizationType]} · {r.org.address}</p>
                </td>
                <td className="whitespace-nowrap">{bizNo(r.org.businessNo)}</td>
                <td className="whitespace-nowrap"><code>{r.keyCode ?? '—'}</code></td>
                <td className="num">{r.memberCount}명</td>
                <td className="num whitespace-nowrap">
                  {r.activityCount}건
                  {r.pendingActivities > 0 && <p className="text-[12px] text-danger">승인 대기 {r.pendingActivities}</p>}
                </td>
                <td className="num">{r.reportCount}건</td>
                <td><OrgStatus status={r.org.verificationStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/* ───────── 등록 · 수정 ───────── */

function Field({ id, label, req, help, wide, children }: { id: string; label: string; req?: boolean; help?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`field${wide ? ' wide' : ''}`}>
      <label htmlFor={id}>
        {label}
        {req && <span className="req">*</span>}
      </label>
      {children}
      {help && <p className="help">{help}</p>}
    </div>
  );
}

function OrgForm({ id }: { id?: string }) {
  const navigate = useNavigate();
  const notify = useToast();
  const [f, setF] = useState<AdminOrgInput>({ name: '', organizationType: 'WELFARE_CENTER', businessNo: '', address: '', contactEmail: '', intro: '', verificationStatus: 'APPROVED' });
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    api.admin
      .org(id)
      .then(({ org }) =>
        setF({ name: org.name, organizationType: org.organizationType, businessNo: org.businessNo, address: org.address, contactEmail: org.contactEmail, intro: org.intro, verificationStatus: org.verificationStatus === 'REJECTED' ? 'REJECTED' : 'APPROVED' }),
      )
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <Loading />;
  const set = (k: keyof AdminOrgInput) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!f.name.trim()) return setError('기관명을 입력해 주세요.');
    if (f.businessNo.replace(/\D/g, '').length !== 10) return setError('사업자등록번호 10자리를 입력해 주세요.');
    if (!f.address.trim()) return setError('기관 주소를 입력해 주세요.');
    if (!EMAIL.test(f.contactEmail)) return setError('기관 공식 이메일 형식을 확인해 주세요.');
    setBusy(true);
    try {
      const d = id ? await api.admin.updateOrg(id, f) : await api.admin.createOrg(f);
      notify(id ? '기관 정보를 저장했습니다.' : `기관을 등록하고 기관 코드 키 ${d.keyCode}를 발급했습니다.`);
      navigate(`/admin/orgs/${d.org.id}`, { state: id ? undefined : { newKey: d.keyCode } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-grid" style={{ maxWidth: 840 }} onSubmit={submit} noValidate>
      {!id && (
        <div className="alert info wide">
          <Icon name="info" small />
          <p className="flex-1 text-[14px]">
            기관이 GreenStep에 먼저 연락해 오면 기관 정보를 확인하고 여기에서 등록합니다. 등록하면 임의의 기관 코드 키가 발급되고, 기관 직원은 이 키와 본인 정보로 가입합니다.
          </p>
        </div>
      )}
      <Field id="ao-name" label="기관명" req>
        <input id="ao-name" value={f.name} onChange={set('name')} maxLength={200} />
      </Field>
      <Field id="ao-type" label="기관 유형" req>
        <select id="ao-type" value={f.organizationType} onChange={(e) => setF({ ...f, organizationType: e.target.value as OrgType })}>
          {(Object.keys(ORG_TYPE_LABEL) as OrgType[]).map((t) => (
            <option key={t} value={t}>{ORG_TYPE_LABEL[t]}</option>
          ))}
        </select>
      </Field>
      <Field id="ao-biz" label="사업자등록번호" req>
        <input id="ao-biz" value={f.businessNo} onChange={set('businessNo')} placeholder="000-00-00000" inputMode="numeric" maxLength={12} />
      </Field>
      <Field id="ao-mail" label="기관 공식 이메일" req>
        <input id="ao-mail" type="email" value={f.contactEmail} onChange={set('contactEmail')} maxLength={255} />
      </Field>
      <Field id="ao-addr" label="기관 주소" req wide>
        <input id="ao-addr" value={f.address} onChange={set('address')} placeholder="예) 서울 마포구 배움길 34" maxLength={255} />
      </Field>
      <Field id="ao-intro" label="기관 소개" wide help="기관이 마이페이지에서 고칠 수 있습니다. ESG 경영 보고서 표지에 쓰입니다.">
        <textarea id="ao-intro" rows={3} value={f.intro} onChange={set('intro')} maxLength={1000} />
      </Field>
      {id && (
        <Field id="ao-status" label="이용 상태" help="이용 중지하면 기관 직원은 공고 등록·기록 승인·보고서 기능과 새 직원 가입을 할 수 없습니다.">
          <select id="ao-status" value={f.verificationStatus} onChange={(e) => setF({ ...f, verificationStatus: e.target.value as AdminOrgInput['verificationStatus'] })}>
            <option value="APPROVED">이용 중</option>
            <option value="REJECTED">이용 중지</option>
          </select>
        </Field>
      )}
      {error && <p className="form-error wide" role="alert">{error}</p>}
      <div className="wide flex gap-2">
        <button className="button primary" disabled={busy}>{busy ? '저장 중…' : id ? '저장' : '기관 등록하고 코드 키 발급'}</button>
        <Link className="button" to={id ? `/admin/orgs/${id}` : '/admin/orgs'}>취소</Link>
      </div>
    </form>
  );
}

/* ───────── 상세 ───────── */

function EsgData({ orgId }: { orgId: string }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const s = useAsync(() => api.admin.orgSummary(orgId, year), [orgId, year]);
  return (
    <section className="panel">
      <div className="panel-title">
        <h2>ESG 데이터</h2>
        <select className="w-auto" style={{ minHeight: 36, padding: '4px 28px 4px 10px', fontSize: 14 }} value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="연도">
          {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <option key={y} value={y}>{y}년</option>
          ))}
        </select>
      </div>
      {s.loading && !s.data && <Loading />}
      {s.error && <ErrorBox message={s.error} onRetry={s.reload} />}
      {s.data && (
        <div className="flex flex-col gap-6">
          <Kpis
            items={[
              { label: '창출 사회적 가치', value: won(s.data.totalValue), unit: '원' },
              { label: '봉사 시간', value: num(s.data.totalHours), unit: '시간' },
              { label: '참여 청년', value: num(s.data.youthCount), unit: '명' },
              { label: '기관 승인률', value: pct(s.data.approvalRate), unit: '', note: `승인 ${s.data.approvedCount} · 반려 ${s.data.rejectedCount} · 대기 ${s.data.pendingCount ?? 0}` },
            ]}
          />
          <BarChart data={s.data.monthly.map((m) => ({ label: `${m.month}월`, value: m.value }))} format={(v) => `${Math.round(v / 1000) / 10}만`} />
          {s.data.byActivity.length > 0 && (
            <table className="table">
              <thead>
                <tr>
                  <th>활동</th>
                  <th className="num">참여 청년</th>
                  <th className="num">승인 기록</th>
                  <th className="num">시간</th>
                  <th className="num">사회적 가치</th>
                </tr>
              </thead>
              <tbody>
                {s.data.byActivity.map((a) => (
                  <tr key={a.activityId ?? a.title}>
                    <td>{a.title}<span className="ml-2 text-[13px] text-muted">{CATEGORY_META[a.category].label} · 가중치 {(a.weight ?? 1).toFixed(1)}</span></td>
                    <td className="num">{a.youth}명</td>
                    <td className="num">{a.records ?? 0}건</td>
                    <td className="num">{num(a.hours)}h</td>
                    <td className="num">{won(a.value)}원</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}

function Applicants({ orgId, version }: { orgId: string; version: number }) {
  const list = useAsync(() => api.admin.orgApplicants(orgId), [orgId, version]);
  const open = (id: string) => openPopup(`/popup/admin/applicant/${orgId}/${id}`, `greenstep-applicant-${id}`, { width: 680, height: 640 });
  return (
    <section className="panel">
      <div className="panel-title">
        <h2>신청자 봉사 활동 확인</h2>
        <span className="text-[14px] text-muted">기관 대신 활동일·시간을 확인해 승인 / 반려</span>
      </div>
      {list.loading && !list.data && <Loading />}
      {list.data && list.data.length === 0 && <Empty title="유효한 신청이 없습니다" />}
      {list.data && list.data.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>청년</th>
              <th>활동</th>
              <th className="num">확인 현황</th>
              <th>마지막 활동일</th>
              <th className="num">처리</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((a) => (
              <tr key={a.applicationId}>
                <td className="font-bold">{a.userName}</td>
                <td>{a.activityTitle}</td>
                <td className="num whitespace-nowrap">승인 {a.approvedCount}회 · {num(a.approvedHours)}시간</td>
                <td>{a.lastDate ? dateDot(a.lastDate) : '—'}</td>
                <td className="num"><button className="button small primary" onClick={() => open(a.applicationId)}>활동 확인</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Detail({ id }: { id: string }) {
  const notify = useToast();
  const location = useLocation();
  const newKey = (location.state as { newKey?: string } | null)?.newKey;
  const { data, error, loading, reload, setData } = useAsync(() => api.admin.org(id), [id]);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<{ id: string; f: AdminMemberInput } | null>(null);

  useEffect(
    () =>
      onPopupMessage((msg) => {
        if (msg.type === 'greenstep:recorded') {
          notify(msg.approved ? '봉사 활동을 승인했습니다.' : '봉사 활동을 반려했습니다.');
          setVersion((v) => v + 1);
        }
        if (msg.type === 'greenstep:reviewed') reload();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? '기관을 찾을 수 없습니다.'} onRetry={reload} />;
  const { org } = data;

  const run = async (fn: () => Promise<AdminOrgDetail | void>, msg: string) => {
    try {
      const d = await fn();
      if (d) setData(d);
      else reload();
      notify(msg);
    } catch (e) {
      notify(errorMessage(e));
    }
  };
  const openEdit = (m: OrgMember) =>
    setEditing({ id: m.id, f: { name: m.name, email: m.email, phone: m.phone ?? '', department: m.department ?? '', position: m.position ?? '', role: m.role, newPassword: '' } });
  const saveEdit = () =>
    editing &&
    run(async () => {
      await api.admin.updateMember(editing.id, { ...editing.f, newPassword: editing.f.newPassword || undefined });
      setEditing(null);
    }, '직원 정보를 수정했습니다.');
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('기관 코드 키를 복사했습니다.');
    } catch {
      notify('복사하지 못했습니다. 직접 선택해 복사해 주세요.');
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <Link className="text-[14px] text-hover hover:underline" to="/admin/orgs">← 기관 목록</Link>
      {newKey && (
        <div className="alert ok">
          <Icon name="check" small />
          <p className="flex-1">기관을 등록했습니다. 아래 기관 코드 키 <strong>{newKey}</strong>를 기관 담당자에게 전달해 주세요.</p>
        </div>
      )}
      <div className="grid gap-6" style={{ gridTemplateColumns: 'minmax(0,1fr) 360px' }}>
        <section className="panel">
          <div className="panel-title">
            <h2>기관 정보</h2>
            <Link className="button small" to={`/admin/orgs/${org.id}/edit`}>수정</Link>
          </div>
          <dl className="detail-list" style={{ marginTop: 0 }}>
            <div><dt>기관명</dt><dd>{org.name}</dd></div>
            <div><dt>기관 유형</dt><dd>{ORG_TYPE_LABEL[org.organizationType]}</dd></div>
            <div><dt>사업자번호</dt><dd>{bizNo(org.businessNo)}</dd></div>
            <div><dt>주소</dt><dd>{org.address}</dd></div>
            <div><dt>공식 이메일</dt><dd>{org.contactEmail}</dd></div>
            <div><dt>등록일</dt><dd>{dateDot(org.createdAt)}</dd></div>
            <div><dt>이용 상태</dt><dd><OrgStatus status={org.verificationStatus} /></dd></div>
            <div><dt>기관 소개</dt><dd className="whitespace-pre-line">{org.intro || '—'}</dd></div>
          </dl>
        </section>
        <section className="panel">
          <div className="panel-title"><h2>기관 코드 키</h2></div>
          <p className="text-[26px] font-bold tracking-wider"><code>{data.keyCode ?? '없음'}</code></p>
          <p className="mt-1 text-[13px] text-muted">
            발급 {data.keyIssuedAt ? dateDot(data.keyIssuedAt) : '—'} · 처음 가입 {data.keyUsedAt ? dateDot(data.keyUsedAt) : '아직 없음'}
          </p>
          <p className="mt-3 text-[14px] text-body">이 기관 직원은 모두 이 키로 가입합니다. 키가 외부에 알려졌다면 재발급하세요 (이미 가입한 직원은 그대로).</p>
          <div className="mt-4 flex gap-2">
            {data.keyCode && <button className="button small" onClick={() => copy(data.keyCode!)}>복사</button>}
            <button
              className="button small danger"
              onClick={() => confirm('기관 코드 키를 새로 발급할까요? 예전 키로는 더 이상 가입할 수 없습니다.') && run(() => api.admin.reissueKey(org.id), '새 기관 코드 키를 발급했습니다.')}
            >
              키 재발급
            </button>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-title">
          <h2>기관 직원</h2>
          <span className="text-[14px] text-muted">{data.members.filter((m) => m.membershipStatus === 'ACTIVE').length}명 활성</span>
        </div>
        {data.members.length === 0 ? (
          <Empty title="가입한 직원이 없습니다"><p>기관 코드 키를 기관 담당자에게 전달해 주세요.</p></Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>이름</th>
                <th>이메일</th>
                <th>연락처</th>
                <th>부서 · 직책</th>
                <th>역할</th>
                <th>가입일</th>
                <th>상태</th>
                <th className="num">관리</th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((m) => (
                <tr key={m.id}>
                  <td className="font-bold">{m.name}</td>
                  <td>{m.email}</td>
                  <td className="whitespace-nowrap">{m.phone || '—'}</td>
                  <td>{[m.department, m.position].filter(Boolean).join(' · ') || '—'}</td>
                  <td>{ROLE_LABEL[m.role]}</td>
                  <td className="whitespace-nowrap">{dateDot(m.joinedAt)}</td>
                  <td>
                    {m.membershipStatus !== 'ACTIVE' ? <span className="st st-gray">해제</span> : <AccountBadge status={m.accountStatus ?? 'ACTIVE'} />}
                  </td>
                  <td className="num">
                    {m.membershipStatus === 'ACTIVE' && (
                      <div className="flex justify-end gap-2">
                        {(m.accountStatus ?? 'ACTIVE') !== 'WITHDRAWN' && <button className="button small" onClick={() => openEdit(m)}>수정</button>}
                        {(m.accountStatus ?? 'ACTIVE') !== 'WITHDRAWN' && (
                          <button
                            className="button small"
                            onClick={() =>
                              run(
                                () => api.admin.setUserStatus(m.userId, (m.accountStatus ?? 'ACTIVE') === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'),
                                (m.accountStatus ?? 'ACTIVE') === 'ACTIVE' ? '이용을 정지했습니다.' : '이용 정지를 해제했습니다.',
                              )
                            }
                          >
                            {(m.accountStatus ?? 'ACTIVE') === 'ACTIVE' ? '정지' : '정지 해제'}
                          </button>
                        )}
                        <button className="button small" onClick={() => confirm(`${m.name}님을 기관 직원에서 해제할까요? (계정은 남습니다)`) && run(() => api.admin.removeMember(m.id), '직원을 해제했습니다.')}>
                          해제
                        </button>
                        {(m.accountStatus ?? 'ACTIVE') !== 'WITHDRAWN' && (
                          <button
                            className="button small danger"
                            onClick={() =>
                              confirm(`${m.name}님의 계정을 삭제할까요? 개인정보는 지워지고 다시 로그인할 수 없습니다.`) && run(() => api.admin.deleteUser(m.userId), '계정을 삭제했습니다.')
                            }
                          >
                            삭제
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <Dialog
        open={editing !== null}
        title="기관 직원 정보 수정"
        onClose={() => setEditing(null)}
        actions={
          <>
            <button className="button" onClick={() => setEditing(null)}>취소</button>
            <button className="button primary" onClick={saveEdit}>저장</button>
          </>
        }
      >
        {editing && (
          <div className="flex flex-col gap-4">
            {(
              [
                ['name', '이름', 'text'],
                ['email', '이메일 (로그인 ID)', 'email'],
                ['phone', '연락처', 'tel'],
                ['department', '부서', 'text'],
                ['position', '직책', 'text'],
              ] as [keyof AdminMemberInput, string, string][]
            ).map(([k, label, type]) => (
              <div className="field" key={k}>
                <label htmlFor={`am-${k}`}>{label}</label>
                <input id={`am-${k}`} type={type} value={String(editing.f[k] ?? '')} onChange={(e) => setEditing({ ...editing, f: { ...editing.f, [k]: e.target.value } })} />
              </div>
            ))}
            <div className="field">
              <label htmlFor="am-role">역할</label>
              <select id="am-role" value={editing.f.role} onChange={(e) => setEditing({ ...editing, f: { ...editing.f, role: e.target.value as AdminMemberInput['role'] } })}>
                <option value="OWNER">기관 관리자</option>
                <option value="MANAGER">담당자</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="am-pw">새 비밀번호 (바꿀 때만)</label>
              <input id="am-pw" type="password" autoComplete="new-password" value={editing.f.newPassword ?? ''} onChange={(e) => setEditing({ ...editing, f: { ...editing.f, newPassword: e.target.value } })} />
              <p className="help">영문·숫자 포함 8자 이상. 비워 두면 그대로입니다.</p>
            </div>
          </div>
        )}
      </Dialog>

      <EsgData orgId={org.id} />

      <section className="panel">
        <div className="panel-title">
          <h2>공고</h2>
          <Link className="text-[14px] text-hover hover:underline" to="/admin/activities">공고 승인 →</Link>
        </div>
        {data.activities.length === 0 ? (
          <Empty title="등록한 공고가 없습니다" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>상태</th>
                <th>활동</th>
                <th>모집 마감</th>
                <th className="num">신청</th>
                <th>가중치</th>
              </tr>
            </thead>
            <tbody>
              {data.activities.map((a) => (
                <tr key={a.id}>
                  <td><ActivityStatusBadge status={a.status} /></td>
                  <td>
                    <Link className="font-bold hover:text-hover hover:underline" to={`/activities/${a.id}`}>{a.title}</Link>
                    <p className="text-[13px] text-muted">{CATEGORY_META[a.category].label} · {a.regionName}</p>
                  </td>
                  <td className="whitespace-nowrap">{dateDot(a.recruitEndDate)}</td>
                  <td className="num">{a.applicantCount} / {a.capacity}</td>
                  <td><WeightBadge status={a.weightStatus} weight={a.weight} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><h2>ESG 경영 보고서</h2></div>
        {data.reports.length === 0 ? (
          <Empty title="만든 보고서가 없습니다" />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>연도 · 버전</th>
                <th>상태</th>
                <th>확인번호</th>
                <th>발행일</th>
                <th className="num">보기</th>
              </tr>
            </thead>
            <tbody>
              {data.reports.map((r) => (
                <tr key={r.id}>
                  <td className="font-bold">{r.year}년 v{r.version}<span className="ml-2 text-[13px] font-normal text-muted">디자인 {r.theme}안</span></td>
                  <td><span className={`st ${REPORT_STATUS[r.status][1]}`}>{REPORT_STATUS[r.status][0]}</span></td>
                  <td>{r.confirmNo ?? '—'}</td>
                  <td>{r.publishedAt ? dateDot(r.publishedAt) : '—'}</td>
                  <td className="num"><button className="button small" onClick={() => openReport(r.id)}>보기</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <Applicants orgId={org.id} version={version} />
    </div>
  );
}

export default function AdminOrgs({ mode }: { mode?: 'new' | 'edit' }) {
  const { id } = useParams();
  const title = mode === 'new' ? '기관 등록' : mode === 'edit' ? '기관 정보 수정' : id ? '기관 상세' : '기관 관리';
  return (
    <SubPage section="adminOrgs" title={title} desc="기관 정보를 등록해 기관 코드 키를 발급하고, 기관 직원·공고·ESG 데이터·보고서를 관리합니다.">
      <RequireRole role="ADMIN">{mode === 'new' ? <OrgForm /> : mode === 'edit' ? <OrgForm id={id} /> : id ? <Detail id={id} /> : <List />}</RequireRole>
    </SubPage>
  );
}
