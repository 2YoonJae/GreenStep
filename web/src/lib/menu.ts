import type { Role } from '../data/types';

/**
 * 메뉴 구조. 사이트를 포털로 나눕니다 (1365자원봉사포털 · 1365기부포털처럼 맨 위 탭으로 전환).
 *   Green청년 — 서비스 소개 · 봉사활동 찾기 · 봉사 이력서 · 고객지원
 *   Green기관 — 기관 대시보드 · 활동 관리 · ESG 경영 보고서 · 고객지원
 *   Green관리자 — 관리자 홈 · 청년 회원 · 기관 관리 · 심사 · 고객지원 관리 (관리자 로그인 후에만)
 * portals 가 빈 메뉴(마이페이지)는 상단에 보이지 않고 화면 제목 띠(SubPage)의 섹션 탭으로만 쓰입니다 (유틸바에서 진입).
 */
export type Portal = 'YOUTH' | 'ORG' | 'ADMIN';

export const PORTAL_LABEL: Record<Portal, string> = { YOUTH: 'Green청년', ORG: 'Green기관', ADMIN: 'Green관리자' };

export interface MenuItem {
  label: string;
  to: string;
}
export interface MenuSection {
  key:
    | 'about' | 'activities' | 'resume' | 'youthMy' | 'orgHome' | 'orgActivities' | 'orgReports' | 'orgMy' | 'support'
    | 'adminHome' | 'adminYouth' | 'adminOrgs' | 'adminReview' | 'adminSupport';
  label: string;
  to: string;
  portals: Portal[];
  role?: Role;
  items: MenuItem[];
}

export const MENU: MenuSection[] = [
  /* ───── Green청년 ───── */
  {
    key: 'about',
    label: '서비스 소개',
    to: '/about',
    portals: ['YOUTH'],
    items: [
      { label: '서비스 개요', to: '/about' },
      { label: '사회적 가치 산정', to: '/about?tab=sroi' },
      { label: '이용 가이드', to: '/about?tab=guide' },
    ],
  },
  {
    key: 'activities',
    label: '봉사활동 찾기',
    to: '/activities',
    portals: ['YOUTH'],
    items: [
      { label: '전체 활동', to: '/activities' },
      { label: '마감 임박', to: '/activities?sort=deadline&closing=7' },
      { label: '마감된 활동', to: '/activities?status=closed' },
      { label: '관심 활동', to: '/activities?saved=1' },
    ],
  },
  {
    key: 'resume',
    label: '봉사 이력서',
    to: '/me/resume',
    portals: ['YOUTH'],
    role: 'YOUTH',
    items: [
      { label: '이력서 발급', to: '/me/resume' },
      { label: '나의 활동 기록', to: '/me/records' },
      { label: '활동 기록 제출', to: '/me/records/new' },
    ],
  },
  /* 청년 마이페이지 — 봉사 이력서 메뉴와 분리, 유틸바에서만 진입 */
  {
    key: 'youthMy',
    label: '마이페이지',
    to: '/me',
    portals: [],
    role: 'YOUTH',
    items: [{ label: '마이페이지', to: '/me' }],
  },
  /* ───── Green기관 ───── */
  {
    key: 'orgHome',
    label: '기관 대시보드',
    to: '/org',
    portals: ['ORG'],
    role: 'ORG',
    items: [{ label: '대시보드 · 기록 승인', to: '/org' }],
  },
  {
    key: 'orgActivities',
    label: '활동 관리',
    to: '/org/activities',
    portals: ['ORG'],
    role: 'ORG',
    items: [
      { label: '활동 목록', to: '/org/activities' },
      { label: '새 활동 등록', to: '/org/activities/new' },
    ],
  },
  {
    key: 'orgReports',
    label: 'ESG 경영 보고서',
    to: '/org/reports',
    portals: ['ORG'],
    role: 'ORG',
    items: [{ label: '보고서 작성 · 발행', to: '/org/reports' }],
  },
  /* 기관 마이페이지 — 유틸바에서만 진입 */
  {
    key: 'orgMy',
    label: '마이페이지',
    to: '/org/me',
    portals: [],
    role: 'ORG',
    items: [{ label: '내 정보 · 기관 정보', to: '/org/me' }],
  },
  /* ───── 관리자 ───── */
  {
    key: 'adminHome',
    label: '관리자 홈',
    to: '/admin',
    portals: ['ADMIN'],
    role: 'ADMIN',
    items: [{ label: '운영 현황', to: '/admin' }],
  },
  {
    key: 'adminYouth',
    label: '청년 회원',
    to: '/admin/youth',
    portals: ['ADMIN'],
    role: 'ADMIN',
    items: [{ label: '청년 회원 목록', to: '/admin/youth' }],
  },
  {
    key: 'adminOrgs',
    label: '기관 관리',
    to: '/admin/orgs',
    portals: ['ADMIN'],
    role: 'ADMIN',
    items: [
      { label: '기관 목록', to: '/admin/orgs' },
      { label: '기관 등록 · 코드 키 발급', to: '/admin/orgs/new' },
    ],
  },
  {
    key: 'adminReview',
    label: '심사',
    to: '/admin/activities',
    portals: ['ADMIN'],
    role: 'ADMIN',
    items: [
      { label: '공고 승인', to: '/admin/activities' },
      { label: '1365 확인서 검증', to: '/admin/records' },
    ],
  },
  {
    key: 'adminSupport',
    label: '고객지원 관리',
    to: '/admin/support',
    portals: ['ADMIN'],
    role: 'ADMIN',
    items: [
      { label: '공지사항 관리', to: '/admin/support' },
      { label: '자주 묻는 질문 관리', to: '/admin/support?tab=faq' },
    ],
  },
  /* ───── 공통 ───── */
  {
    key: 'support',
    label: '고객지원',
    to: '/support',
    portals: ['YOUTH', 'ORG'],
    items: [
      { label: '공지사항', to: '/support?tab=notice' },
      { label: '자주 묻는 질문', to: '/support?tab=faq' },
      { label: '확인번호 조회', to: '/verify' },
    ],
  },
];

/** 경로로 포털을 정함. 고객지원·확인번호 조회처럼 공통 화면이면 null (직전 포털 유지) */
export function portalOfPath(pathname: string, search: string): Portal | null {
  const type = new URLSearchParams(search).get('type');
  if (pathname.startsWith('/admin')) return 'ADMIN';
  if (pathname.startsWith('/org')) return 'ORG';
  if ((pathname === '/login' || pathname === '/signup') && type === 'org') return 'ORG';
  // /org/login · /org/signup 도 '/org'로 시작하므로 ORG (위 줄은 옛 주소 ?type=org 용)
  if (pathname === '/' || pathname.startsWith('/activities') || pathname.startsWith('/me') || pathname === '/login' || pathname === '/signup') return 'YOUTH';
  return null;
}
