import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Empty, ErrorBox, Loading } from '../../components/ui';
import { openForm } from '../popup/FormWindows';
import { openPerson } from '../popup/PersonWindow';
import { AccountBadge } from './AdminYouth';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { onPopupMessage } from '../../lib/popup';
import { dateDot } from '../../lib/format';

/** 관리자 — 전체 기관 직원 목록 (개인정보 보기 · 수정 · 삭제) */
function List() {
  const notify = useToast();
  const { data, error, loading, reload } = useAsync(() => api.admin.members(), []);
  const [q, setQ] = useState('');
  useEffect(
    () =>
      onPopupMessage((msg) => {
        if (msg.type === 'greenstep:saved' && msg.target === 'member') {
          notify(msg.message);
          reload();
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const remove = async (userId: string, name: string) => {
    if (!confirm(`${name}님의 계정을 삭제할까요? 개인정보는 지워지고 다시 로그인할 수 없습니다.`)) return;
    try {
      await api.admin.deleteUser(userId);
      notify('계정을 삭제했습니다.');
      reload();
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  const kw = q.trim().toLowerCase();
  const rows = (data ?? []).filter(
    (r) => !kw || `${r.member.name} ${r.member.email} ${r.orgName} ${r.member.phone} ${r.member.department}`.toLowerCase().includes(kw),
  );
  return (
    <>
      <div className="filter-row">
        <input className="w-auto" style={{ minWidth: 320, minHeight: 44 }} type="search" placeholder="이름 · 이메일 · 기관 · 연락처 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="기관 직원 검색" />
        <p className="text-[15px] text-muted"><strong className="text-ink">{rows.length}명</strong>의 기관 직원</p>
      </div>
      {rows.length === 0 ? (
        <Empty title="기관 직원이 없습니다" />
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>이름</th>
              <th>소속 기관</th>
              <th>이메일 · 연락처</th>
              <th>부서 · 직책</th>
              <th>가입일</th>
              <th>상태</th>
              <th className="num">관리</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ member: m, orgName }) => (
              <tr key={m.id}>
                <td className="font-bold">
                  {m.name}
                  <p className="text-[12px] font-normal text-muted">{m.role === 'OWNER' ? '기관 관리자' : '담당자'}</p>
                </td>
                <td><Link className="hover:text-hover hover:underline" to={`/admin/orgs/${m.organizationId}`}>{orgName}</Link></td>
                <td>
                  {m.email}
                  <p className="text-[13px] text-muted">{m.phone || '연락처 없음'}</p>
                </td>
                <td>{[m.department, m.position].filter(Boolean).join(' · ') || '—'}</td>
                <td className="whitespace-nowrap">{dateDot(m.joinedAt)}</td>
                <td>{m.membershipStatus !== 'ACTIVE' ? <span className="st st-gray">직원 해제</span> : <AccountBadge status={m.accountStatus ?? 'ACTIVE'} />}</td>
                <td className="num">
                  <div className="flex justify-end gap-2">
                    <button className="button small" onClick={() => openPerson.member(m.organizationId, m.id)}>보기</button>
                    <button className="button small" onClick={() => openForm.member(m.organizationId, m.id)}>수정</button>
                    <button className="button small danger" onClick={() => remove(m.userId, m.name)}>삭제</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

export default function AdminMembers() {
  return (
    <SubPage section="adminOrgs" title="기관 직원 목록" desc="모든 기관의 직원 개인정보를 보고, 고치고, 계정을 삭제합니다.">
      <RequireRole role="ADMIN">
        <List />
      </RequireRole>
    </SubPage>
  );
}
