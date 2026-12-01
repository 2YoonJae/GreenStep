import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import { MENU, PORTAL_LABEL, portalOfPath, type MenuSection, type Portal } from '../lib/menu';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { useTheme } from '../lib/theme';
import { api, resetMockDb } from '../api';
import { openPopup } from '../lib/popup';
import type { InfoKind } from '../lib/info';

/* ───────── 라이트/다크 스위치 ───────── */

function ThemeSwitch() {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button type="button" className="theme-switch" role="switch" aria-checked={dark} aria-label="다크 모드" title={dark ? '라이트 모드로 전환' : '다크 모드로 전환'} onClick={toggle}>
      <span className="theme-switch-icon sun" aria-hidden="true">
        <Icon name="sun" small />
      </span>
      <span className="theme-switch-icon moon" aria-hidden="true">
        <Icon name="moon" small />
      </span>
      <span className="theme-switch-knob" aria-hidden="true" />
    </button>
  );
}

/* ───────── 포털 (Green청년 / Green기관 / Green관리자) ─────────
 * 경로로 정해지고, 고객지원처럼 공통 화면에서는 직전 포털을 유지합니다.
 * 단, 그 포털의 회원(기관·관리자)으로 로그인하지 않았으면 공통 화면은 항상 Green청년으로 봅니다. */

const PORTAL_KEY = 'greenstep-portal';

function usePortal(role: Portal | null): Portal {
  const { pathname, search } = useLocation();
  const fromPath = portalOfPath(pathname, search);
  const [last, setLast] = useState<Portal>(() => {
    try {
      const v = sessionStorage.getItem(PORTAL_KEY);
      return v === 'ORG' || v === 'ADMIN' ? v : 'YOUTH';
    } catch {
      return 'YOUTH';
    }
  });
  useEffect(() => {
    if (!fromPath) return;
    setLast(fromPath);
    try {
      sessionStorage.setItem(PORTAL_KEY, fromPath);
    } catch {
      /* 무시 */
    }
  }, [fromPath]);
  return fromPath ?? (role && role !== 'YOUTH' && last === role ? last : 'YOUTH');
}

/** 로고 — 라벨 이미지 + 이름. 누르면 홈으로 (이미 홈이면 맨 위로) */
function Brand({ tagline }: { tagline?: string }) {
  const { pathname } = useLocation();
  return (
    <Link className="brand" to="/" aria-label="GreenStep 홈으로" onClick={() => pathname === '/' && window.scrollTo({ top: 0, behavior: 'smooth' })}>
      <img className="brand-logo" src="/brand/greenstep-mark.png" alt="" aria-hidden="true" />
      <span className="brand-name">
        GreenStep{tagline && <small>{tagline}</small>}
      </span>
    </Link>
  );
}

/* ───────── 상단 유틸리티 바 ───────── */

function UtilityBar({ portal }: { portal: Portal }) {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const notify = useToast();

  const doLogout = async () => {
    await logout();
    notify('로그아웃했습니다.');
    navigate('/');
  };

  return (
    <div className="utility">
      <div className="container utility-inner">
        {/* 1365자원봉사포털 · 1365기부포털처럼 두 포털을 탭으로 전환 */}
        <nav className="portal-tabs" aria-label="포털 선택">
          <Link className="portal-tab" to="/" aria-current={portal === 'YOUTH' ? 'page' : undefined}>
            {PORTAL_LABEL.YOUTH}
          </Link>
          <Link
            className="portal-tab org"
            to={session?.role === 'ORG' ? '/org' : '/org/login'}
            aria-current={portal === 'ORG' ? 'page' : undefined}
            title={session?.role === 'ORG' ? '기관 대시보드로 이동합니다' : '기관 회원 로그인'}
          >
            {PORTAL_LABEL.ORG}
          </Link>
          {/* 관리자 로그인 입구 — Green기관 오른쪽 탭 (예전 푸터 「관리자」 링크 대체) */}
          <Link
            className="portal-tab"
            to={session?.role === 'ADMIN' ? '/admin' : '/admin/login'}
            aria-current={portal === 'ADMIN' ? 'page' : undefined}
            title={session?.role === 'ADMIN' ? '관리자 홈으로 이동합니다' : '관리자 로그인'}
          >
            {PORTAL_LABEL.ADMIN}
          </Link>
        </nav>
        <div className="utility-actions">
          <ThemeSwitch />
          {!session && (
            <>
              <Link className="text-button login" to={portal === 'ORG' ? '/org/login' : '/login'}>로그인</Link>
              <Link className="text-button join" to={portal === 'ORG' ? '/org/signup' : '/signup'}>회원가입</Link>
            </>
          )}
          {session?.role === 'YOUTH' && (
            <>
              <span className="utility-user">
                <span className="role-chip">청년</span>
                {session.user?.name}님
                <span className="sep" aria-hidden="true">·</span>
                <Link className="text-button" to="/me">마이페이지</Link>
              </span>
              <button className="text-button" onClick={doLogout}>로그아웃</button>
            </>
          )}
          {session?.role === 'ORG' && (
            <>
              <span className="utility-user">
                <span className="role-chip org">기관</span>
                {session.member?.name}님
                {session.org?.verificationStatus === 'REJECTED' && <span className="st st-danger">이용 중지</span>}
                <span className="sep" aria-hidden="true">·</span>
                <Link className="text-button" to="/org/me">마이페이지</Link>
              </span>
              <button className="text-button" onClick={doLogout}>로그아웃</button>
            </>
          )}
          {session?.role === 'ADMIN' && (
            <>
              <span className="utility-user">
                <span className="role-chip org">관리자</span>
                {session.admin?.name}
                <span className="sep" aria-hidden="true">·</span>
                <Link className="text-button" to="/admin">관리자 홈</Link>
              </span>
              <button className="text-button" onClick={doLogout}>로그아웃</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────── 헤더 + 드롭다운 메가메뉴 ─────────
 * 상단 메뉴에 마우스를 올리면 전체 하위 메뉴가 한 번에 내려오고,
 * 각 하위 메뉴 열은 해당 상단 메뉴 바로 아래에 정렬됩니다. 헤더 밖으로 나가면 닫힙니다. */

function Header({ portal, role }: { portal: Portal; role: Portal | null }) {
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState<MenuSection['key'] | null>(null);
  const [mobile, setMobile] = useState(false);
  const closeTimer = useRef<number>();
  const { pathname, search } = useLocation();

  useEffect(() => {
    setOpen(false);
    setHot(null);
    setMobile(false);
  }, [pathname, search]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const show = (key?: MenuSection['key']) => {
    window.clearTimeout(closeTimer.current);
    setOpen(true);
    if (key) setHot(key);
  };
  const hide = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setHot(null);
    }, 120);
  };

  // Green기관·관리자 상단 메뉴는 그 회원으로 로그인한 뒤에만 보임.
  // 로그인 전의 기관·관리자 화면(/org/login · /org/signup · /admin/login)은 메뉴 없이 로고만 표시
  const bare = portal !== 'YOUTH' && role !== portal;
  const menu = bare ? [] : MENU.filter((m) => m.portals.includes(portal));

  // 홈(/)에서는 어떤 메뉴도 선택하지 않음. 마이페이지(/me)는 봉사 이력서 메뉴가 아님
  const sectionOf = (key: MenuSection['key']) => {
    if (key === 'about') return pathname.startsWith('/about');
    if (key === 'activities') return pathname.startsWith('/activities');
    if (key === 'resume') return pathname.startsWith('/me/');
    if (key === 'orgHome') return pathname === '/org';
    if (key === 'orgActivities') return pathname.startsWith('/org/activities');
    if (key === 'orgReports') return pathname.startsWith('/org/reports');
    if (key === 'adminHome') return pathname === '/admin';
    if (key === 'adminYouth') return pathname.startsWith('/admin/youth');
    if (key === 'adminOrgs') return pathname.startsWith('/admin/orgs');
    if (key === 'adminReview') return pathname.startsWith('/admin/activities') || pathname.startsWith('/admin/records');
    if (key === 'adminSupport') return pathname.startsWith('/admin/support');
    if (key === 'support') return pathname.startsWith('/support') || pathname.startsWith('/verify');
    return false;
  };

  return (
    <header
      className={`header${open ? ' mega-open' : ''}`}
      onMouseLeave={hide}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hide();
      }}
    >
      <div className="container header-inner">
        <Brand tagline={portal === 'ORG' ? '기관의 실천을 ESG경영으로' : portal === 'ADMIN' ? 'GreenStep 관리자' : '청년의 실천을, 사회적 가치로'} />
        {!bare && (
        <>
        <nav className={`main-nav${mobile ? ' open' : ''}`} aria-label="주 메뉴">
          {menu.map((m) => (
            <NavLink
              key={m.key}
              to={m.to}
              className={`${sectionOf(m.key) ? 'current' : ''}${hot === m.key ? ' hot' : ''}`}
              aria-current={sectionOf(m.key) ? 'page' : undefined}
              aria-haspopup="true"
              aria-expanded={open}
              onMouseEnter={() => show(m.key)}
              onFocus={() => show(m.key)}
              end
            >
              {m.label}
            </NavLink>
          ))}
        </nav>
        <button
          className="icon-button mobile-menu"
          aria-label={mobile ? '전체 메뉴 닫기' : '전체 메뉴 열기'}
          aria-expanded={mobile}
          onClick={() => setMobile((v) => !v)}
        >
          <Icon name="menu" />
        </button>
        </>
        )}
      </div>

      {!bare && (
      <div className={`mega no-print${open ? ' open' : ''}`} onMouseEnter={() => show()} aria-hidden={!open}>
        <div className="container mega-inner">
          {menu.map((m) => (
            <div key={m.key} className={`mega-col${hot === m.key ? ' hot' : ''}`} onMouseEnter={() => setHot(m.key)}>
              {m.items.map((i) => (
                <Link key={i.to + i.label} to={i.to} tabIndex={open ? 0 : -1}>
                  {i.label}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      )}
    </header>
  );
}

/* ───────── 푸터 ───────── */

/** 이용약관 · 개인정보 안내는 새 브라우저 창으로 */
const openInfo = (k: InfoKind) => openPopup(`/popup/info/${k}`, 'greenstep-info', { width: 760, height: 760 });

function Footer() {
  const notify = useToast();
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-top">
          <Brand />
          <div className="footer-links">
            <Link className="text-button" to="/about">서비스 소개</Link>
            <button onClick={() => openInfo('terms')}>이용약관</button>
            <button onClick={() => openInfo('privacy')}>
              <strong>개인정보처리방침</strong>
            </button>
            <Link className="text-button" to="/support">고객지원</Link>
            {api.mode === 'mock' && (
              <button
                onClick={async () => {
                  if (!confirm('데모 데이터(가입·신청·기록·보고서)를 처음 상태로 되돌릴까요?')) return;
                  await resetMockDb();
                  notify('데모 데이터를 처음 상태로 되돌렸습니다.');
                  setTimeout(() => window.location.assign('/'), 600);
                }}
              >
                데모 데이터 초기화
              </button>
            )}
          </div>
        </div>
        <div className="footer-bottom">
          <p>팀 아이스볼 · 청년 사회공헌 및 ESG 활동 플랫폼 기획 프로젝트</p>
          <p>© GreenStep. 함께하는 시간, 남겨지는 가치.</p>
        </div>
      </div>
    </footer>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { session } = useAuth();
  const role = (session?.role ?? null) as Portal | null;
  const portal = usePortal(role);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <a className="skip" href="#main">본문 바로가기</a>
      <UtilityBar portal={portal} />
      <Header portal={portal} role={role} />
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}
