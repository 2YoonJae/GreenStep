import { useParams } from 'react-router-dom';
import { api } from '../../api';
import type { AccountStatus } from '../../data/types';
import { PopupShell } from '../../components/PopupShell';
import { residenceText } from '../../components/ResidenceFields';
import { ErrorBox, Loading } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useAsync } from '../../lib/useAsync';
import { closePopup, openPopup } from '../../lib/popup';
import { dateDot } from '../../lib/format';

/**
 * 관리자 — 회원 개인정보 보기 새 창 (보기 전용. 수정 · 삭제는 목록의 버튼으로)
 * 청년 /popup/admin/person/youth/:id · 기관 직원 /popup/admin/person/member/:orgId/:memberId
 */

const SIZE = { width: 560, height: 640 };
export const openPerson = {
  youth: (userId: string) => openPopup(`/popup/admin/person/youth/${userId}`, `greenstep-person-${userId}`, SIZE),
  member: (orgId: string, memberId: string) => openPopup(`/popup/admin/person/member/${orgId}/${memberId}`, `greenstep-person-${memberId}`, SIZE),
};

const ACCOUNT: Record<AccountStatus, string> = { ACTIVE: '이용 중', SUSPENDED: '이용 정지', WITHDRAWN: '탈퇴' };

function YouthInfo({ id }: { id: string }) {
  const { data, error, loading, reload } = useAsync(() => api.admin.youth(id), [id]);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? '회원을 찾을 수 없습니다.'} onRetry={reload} />;
  const u = data.user;
  return (
    <dl className="detail-list" style={{ marginTop: 0 }}>
      <div><dt>구분</dt><dd>청년 회원</dd></div>
      <div><dt>이름</dt><dd>{u.name}</dd></div>
      <div><dt>이메일 (로그인 ID)</dt><dd>{u.email}</dd></div>
      <div><dt>현재 거주 지역</dt><dd>{residenceText(u) || '—'}</dd></div>
      <div><dt>학교 · 전공</dt><dd>{u.school || '—'}</dd></div>
      <div><dt>새 활동 소식 수신</dt><dd>{u.marketingConsent ? '동의' : '동의 안 함'}</dd></div>
      <div><dt>가입일</dt><dd>{dateDot(u.createdAt)}</dd></div>
      <div><dt>계정 상태</dt><dd>{ACCOUNT[u.accountStatus]}</dd></div>
    </dl>
  );
}

function MemberInfo({ orgId, memberId }: { orgId: string; memberId: string }) {
  const { data, error, loading, reload } = useAsync(() => api.admin.org(orgId), [orgId]);
  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? '기관을 찾을 수 없습니다.'} onRetry={reload} />;
  const m = data.members.find((x) => x.id === memberId);
  if (!m) return <ErrorBox message="직원을 찾을 수 없습니다." />;
  return (
    <dl className="detail-list" style={{ marginTop: 0 }}>
      <div><dt>구분</dt><dd>기관 회원 (직원)</dd></div>
      <div><dt>소속 기관</dt><dd>{data.org.name}</dd></div>
      <div><dt>이름</dt><dd>{m.name}</dd></div>
      <div><dt>이메일 (로그인 ID)</dt><dd>{m.email}</dd></div>
      <div><dt>연락처</dt><dd>{m.phone || '—'}</dd></div>
      <div><dt>부서 · 직책</dt><dd>{[m.department, m.position].filter(Boolean).join(' · ') || '—'}</dd></div>
      <div><dt>역할</dt><dd>{m.role === 'OWNER' ? '기관 관리자' : '담당자'}</dd></div>
      <div><dt>가입일</dt><dd>{dateDot(m.joinedAt)}</dd></div>
      <div><dt>직원 상태</dt><dd>{m.membershipStatus === 'ACTIVE' ? '활성' : m.membershipStatus === 'REMOVED' ? '해제' : '대기'}</dd></div>
      <div><dt>계정 상태</dt><dd>{ACCOUNT[m.accountStatus ?? 'ACTIVE']}</dd></div>
    </dl>
  );
}

export default function PersonWindow() {
  const { kind, id = '', orgId = '', memberId = '' } = useParams();
  const { session, ready } = useAuth();
  return (
    <PopupShell title="회원 개인정보" actions={<button className="button" onClick={() => closePopup()}>닫기</button>}>
      {!ready ? (
        <Loading />
      ) : session?.role !== 'ADMIN' ? (
        <ErrorBox message="관리자로 로그인한 창에서 다시 열어 주세요." />
      ) : kind === 'youth' ? (
        <YouthInfo id={id} />
      ) : (
        <MemberInfo orgId={orgId} memberId={memberId} />
      )}
    </PopupShell>
  );
}
