import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ORG_TYPE_LABEL, type Role } from '../data/types';
import { useAuth } from '../lib/auth';
import { Icon } from './Icon';

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state" style={{ marginTop: 8 }}>
      <h3 className="text-xl font-bold">{title}</h3>
      {children}
    </div>
  );
}

const LABEL: Record<Role, string> = { YOUTH: '청년 회원', ORG: '기관 회원', ADMIN: '관리자' };
const HOME: Record<Role, [string, string]> = { YOUTH: ['/me', '마이페이지로'], ORG: ['/org', '기관 대시보드로'], ADMIN: ['/admin', '관리자 홈으로'] };

/**
 * 화면 접근 제한(1원칙). 메뉴는 모두 노출하고, 권한이 없으면 여기서 안내합니다.
 * 실제 데이터 보호는 서버(목업 API 포함)가 권한을 검사해서 수행합니다.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { session, ready } = useAuth();
  const { pathname, search } = useLocation();
  const next = encodeURIComponent(pathname + search);
  const label = LABEL[role];

  if (!ready) return <p className="py-16 text-center text-muted">불러오는 중…</p>;
  // 기관·관리자 화면은 청년 포털과 완전히 분리 — 로그인 전에는 각 로그인 페이지로 바로 보냄
  if (!session && role === 'ORG') return <Navigate to={`/org/login?next=${next}`} replace />;
  if (!session && role === 'ADMIN') return <Navigate to={`/admin/login?next=${next}`} replace />;
  if (!session)
    return (
      <Notice title={`${label} 전용 화면입니다`}>
        <p>로그인 후 이용해 주세요.</p>
        <div className="flex justify-center gap-2">
          <Link className="button primary" to={`/login?next=${next}`}>로그인</Link>
          <Link className="button" to="/signup">회원가입</Link>
        </div>
      </Notice>
    );
  if (session.role !== role) {
    const [to, text] = HOME[session.role];
    return (
      <Notice title={`${label} 전용 화면입니다`}>
        <p>현재 {LABEL[session.role]} 계정으로 로그인되어 있습니다. {label} 계정으로 다시 로그인해 주세요.</p>
        <Link className="button" to={to}>{text}</Link>
      </Notice>
    );
  }
  return <>{children}</>;
}

/** 이용 중인 기관만 (관리자가 이용 중지한 기관이면 안내) */
export function RequireApprovedOrg({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const org = session?.org;
  if (!org) return <RequireRole role="ORG">{children}</RequireRole>;
  if (org.verificationStatus === 'APPROVED') return <>{children}</>;

  return (
    <div className="panel" style={{ marginTop: 8 }}>
      <div className="flex items-start gap-4">
        <span className="caption-check" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}>
          <Icon name="shield" />
        </span>
        <div className="flex-1">
          <h2 className="text-xl font-bold">{org.verificationStatus === 'REJECTED' ? '이용이 중지된 기관입니다' : '기관 등록을 확인하고 있습니다'}</h2>
          <p className="mt-2 text-body">
            {org.name}의 공고 등록·기록 승인·ESG 경영 보고서 기능을 지금은 이용할 수 없습니다. GreenStep 관리자에게 문의해 주세요. 마이페이지에서 내 정보는 확인할 수 있습니다.
          </p>
          <dl className="detail-list" style={{ maxWidth: 520 }}>
            <div><dt>기관 유형</dt><dd>{ORG_TYPE_LABEL[org.organizationType]}</dd></div>
            <div><dt>소재지</dt><dd>{org.address}</dd></div>
            <div><dt>공식 이메일</dt><dd>{org.contactEmail}</dd></div>
          </dl>
          <Link className="button small mt-2" to="/org/me">마이페이지</Link>
        </div>
      </div>
    </div>
  );
}
