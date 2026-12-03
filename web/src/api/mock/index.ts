/**
 * 목업 API — FastAPI 서버가 할 일을 브라우저에서 흉내 냅니다.
 * 서버 권한 검사(역할, 자기 기관 데이터만, 관리자 전용)도 여기서 똑같이 수행합니다.
 * 백엔드가 준비되면 VITE_API_MODE=http 로 바꾸기만 하면 화면 코드는 그대로입니다.
 */
import type { Api, ActivityDetail } from '../types';
import {
  ApiError,
  REGION_CODE,
  REGIONS,
  nearRank,
  type Region,
  type Activity,
  type ActivityInput,
  type AdminOrgDetail,
  type AdminOrgInput,
  type CsrReport,
  type Organization,
  type OrgMember,
  type Page,
  type Participation,
  type PayMethod,
  type ResumeDoc,
  type Session,
  type User,
  type OrgApplicant,
  type WeightFlags,
} from '../../data/types';
import { db, getSession, nextId, save, setSession, sha256, type MockDb } from './db';
import { judgeDifficulty } from '../../lib/difficulty';
import { hoursBetween, PRICES, rateOf, REPORT_FREE_REVISIONS, RESUME_FREE_REISSUES, socialValue, weightOf } from '../../lib/sroi';
import { approvalRate, buildSnapshot, sumHours, sumValue, uniqueYouth } from '../../lib/aggregate';
import { daysUntil, maskName, today } from '../../lib/format';
import { buildResumeDoc } from '../../lib/resume';

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const fail = (status: number, msg: string): never => {
  throw new ApiError(status, msg);
};
const token = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rand4 = () => Array.from({ length: 4 }, () => ALNUM[Math.floor(Math.random() * ALNUM.length)]).join('');
const WITHDRAWN_NAME = '탈퇴회원';
/** 공개 공고 = 모집 중 + 마감 (임시저장·승인 대기·반려·취소 제외) */
const PUBLIC = ['RECRUITING', 'CLOSED'];

function paginate<T>(rows: T[], page = 1, pageSize = 12): Page<T> {
  const start = (page - 1) * pageSize;
  return { items: rows.slice(start, start + pageSize), total: rows.length, page, pageSize };
}

/** GreenStep 공고 기록 생성 (청년 제출 · 기관/관리자 직접 확인 공통, 서버 records.py new_participation 과 같은 검사) — PENDING */
function newParticipation(d: MockDb, a: Activity, user: User, date: string, startTime: string, endTime: string, note: string, allowFuture = false, applicationId?: string): Participation {
  if (date > today() && !allowFuture) fail(400, '미래 날짜의 기록은 만들 수 없습니다.');
  if (date < a.activityStartDate || date > a.activityEndDate) fail(400, `활동 기간(${a.activityStartDate} ~ ${a.activityEndDate}) 안의 날짜를 선택해 주세요.`);
  const hours = hoursBetween(startTime, endTime);
  if (hours <= 0 || hours > 12) fail(400, '활동 시간은 0.5~12시간이어야 합니다.');
  if (d.participations.some((p) => p.userId === user.id && p.activityId === a.id && p.date === date && p.status !== 'REJECTED')) fail(409, '같은 날짜의 기록이 이미 있습니다.');
  // 기록 시점 스냅샷
  const rate = rateOf(a.category);
  const p: Participation = {
    id: nextId(d, 'p'), userId: user.id, userName: user.name, activityId: a.id, orgId: a.organizationId, activityTitle: a.title, orgName: a.orgName,
    category: a.category, source: 'GREENSTEP', date, startTime, endTime, hours,
    rateSnapshot: rate, weightSnapshot: a.weight, valueKrw: socialValue(hours, rate, a.weight), status: 'PENDING', note: note.trim(),
    certificateName: null, rejectReason: null, submittedAt: now(), reviewedAt: null,
  };
  if (applicationId) (p as Participation & { applicationId?: string }).applicationId = applicationId;
  d.participations.push(p);
  return p;
}

const dot = (iso: string) => iso.replace(/-/g, '.');
/** 신청 날짜 변경 때 뺄 수 없는 날짜 = 기관이 이미 확인한 날짜 (이 청년 · 이 공고의 기록) */
const recordedDays = (d: MockDb, userId: string, activityId: string) =>
  new Set(d.participations.filter((p) => p.userId === userId && p.activityId === activityId).map((p) => p.date));
/** 공고 하루 활동 시간 (예전 공고는 10:00 + 회당 시간) */
function slotOf(a: Activity): [string, string] {
  if (a.dailyStartTime && a.dailyEndTime) return [a.dailyStartTime, a.dailyEndTime];
  const mins = 10 * 60 + Math.round(a.hoursPerSession * 60);
  return ['10:00', `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`];
}

/* ───────── 인증 · 권한 (서버 검사 흉내) ───────── */

function sessionOf(d: MockDb, role: Session['role'], subjectId: string, tok: string): Session {
  if (role === 'YOUTH') {
    const user = d.users.find((u) => u.id === subjectId && u.accountStatus === 'ACTIVE') ?? fail(401, '계정을 찾을 수 없습니다.');
    return { role, accessToken: tok, user };
  }
  if (role === 'ADMIN') {
    const admin = d.admins.find((a) => a.id === subjectId) ?? fail(401, '계정을 찾을 수 없습니다.');
    return { role, accessToken: tok, admin };
  }
  const member = d.org_members.find((m) => m.id === subjectId && m.membershipStatus === 'ACTIVE' && (m.accountStatus ?? 'ACTIVE') === 'ACTIVE') ?? fail(401, '계정을 찾을 수 없습니다.');
  const org = d.organizations.find((o) => o.id === member.organizationId) ?? fail(401, '기관을 찾을 수 없습니다.');
  return { role, accessToken: tok, member, org };
}

const PW_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
const checkPassword = (pw: string) => {
  if (!PW_RULE.test(pw)) fail(400, '비밀번호는 영문과 숫자를 포함해 8자 이상이어야 합니다.');
};
/** users.email 은 UNIQUE — 청년·기관 직원·관리자 모두 같은 users 테이블 */
const emailTaken = (d: MockDb, email: string) => d.credentials.some((c) => c.email === email);

async function login(role: Session['role'], email: string, password: string, msg: string) {
  await wait();
  const d = await db();
  const c = d.credentials.find((x) => x.subjectType === role && x.email === email.trim().toLowerCase());
  if (!c || c.passwordHash !== (await sha256(password))) fail(401, msg);
  if (role === 'YOUTH' && d.users.find((u) => u.id === c!.subjectId)?.accountStatus === 'SUSPENDED') fail(403, '이용이 제한된 계정입니다.');
  if (role === 'ORG' && d.org_members.find((m) => m.id === c!.subjectId)?.accountStatus === 'SUSPENDED') fail(403, '이용이 제한된 계정입니다.');
  const s = { role, subjectId: c!.subjectId, token: token() };
  const out = sessionOf(d, s.role, s.subjectId, s.token);
  setSession(s);
  return out;
}

async function auth() {
  const d = await db();
  const s = getSession() ?? fail(401, '로그인이 필요합니다.');
  return { d, s };
}

async function requireYouth() {
  const { d, s } = await auth();
  if (s.role !== 'YOUTH') fail(403, '청년 회원만 이용할 수 있습니다.');
  const user = d.users.find((u) => u.id === s.subjectId && u.accountStatus === 'ACTIVE') ?? fail(401, '계정을 찾을 수 없습니다.');
  return { d, user };
}

async function requireOrg(approved = true) {
  const { d, s } = await auth();
  if (s.role !== 'ORG') fail(403, '기관 회원만 이용할 수 있습니다.');
  const member = d.org_members.find((m) => m.id === s.subjectId && m.membershipStatus === 'ACTIVE') ?? fail(401, '계정을 찾을 수 없습니다.');
  const org = d.organizations.find((o) => o.id === member.organizationId) ?? fail(401, '기관을 찾을 수 없습니다.');
  if (approved && org.verificationStatus !== 'APPROVED') fail(403, '이용이 중지된 기관입니다. GreenStep 관리자에게 문의해 주세요.');
  return { d, member, org };
}

async function requireAdmin() {
  const { d, s } = await auth();
  if (s.role !== 'ADMIN') fail(403, '관리자만 이용할 수 있습니다.');
  const admin = d.admins.find((a) => a.id === s.subjectId) ?? fail(401, '계정을 찾을 수 없습니다.');
  return { d, admin };
}

/** 기관 API는 토큰의 기관 ID와 대상 데이터의 기관 ID가 같을 때만 허용 */
function ownActivity(d: MockDb, org: Organization, id: string): Activity {
  const a = d.activities.find((x) => x.id === id) ?? fail(404, '활동을 찾을 수 없습니다.');
  if (a.organizationId !== org.id) fail(403, '다른 기관의 활동입니다.');
  return a;
}

/* ───────── 활동 ───────── */

/** 서버(backend/app/routers/org.py)와 같은 검사 */
function validateActivity(i: ActivityInput) {
  const d = i.details;
  if (!i.title.trim()) fail(400, '활동명을 입력해 주세요.');
  if (!REGIONS.some((r) => REGION_CODE[r] === i.regionCode)) fail(400, '시·도를 선택해 주세요.');
  if (!i.regionName.trim()) fail(400, '지역명을 입력해 주세요.');
  if (!i.recruitStartDate || !i.recruitEndDate || i.recruitStartDate > i.recruitEndDate) fail(400, '모집 시작일은 모집 마감일 이전이어야 합니다.');
  if (!i.activityStartDate || !i.activityEndDate || i.activityStartDate > i.activityEndDate) fail(400, '활동 기간을 확인해 주세요.');
  if (i.recruitEndDate > i.activityEndDate) fail(400, '모집 마감일은 활동 종료일 이전이어야 합니다.');
  if (!(i.capacity >= 1 && i.capacity <= 500)) fail(400, '모집 정원은 1~500명입니다.');
  if (!d.dailyStartTime || !d.dailyEndTime) fail(400, '하루 활동 시간(시작 · 종료)을 입력해 주세요.');
  const slot = hoursBetween(d.dailyStartTime, d.dailyEndTime);
  if (!(slot >= 0.5 && slot <= 12)) fail(400, '하루 활동 시간은 0.5~12시간이어야 합니다. 종료 시간이 시작 시간보다 늦은지 확인해 주세요.');
  if (!d.targetGroup.trim() || !d.tasks.trim()) fail(400, '대상자와 수행 업무를 입력해 주세요.');
  const f = d.weightFlags;
  if ((f.difficulty || f.shortage || f.vulnerable) && !d.weightNote.trim()) fail(400, '가산 항목을 신청하려면 신청 사유를 입력해 주세요.');
}

/** 게시(RECRUITING) 요청은 이미 승인된 공고가 아니면 관리자 승인 대기(PENDING) */
const requested = (current: Activity['status'] | null, wanted: Activity['status']) => (wanted === 'RECRUITING' && current !== 'RECRUITING' ? 'PENDING' : wanted);

/** activities 컬럼 + activity_details 컬럼을 한 행으로. 가산 항목은 '신청' — 모집 중 공고도 바꿀 수 있고, 바꾸면 관리자가 다시 확정하기 전까지 1.0 (서버 org.py _apply) */
function applyInput(a: Activity, i: ActivityInput, status: Activity['status']) {
  const approved = a.status === 'RECRUITING';
  const { details, status: _ignored, ...rest } = i;
  Object.assign(a, {
    ...rest,
    title: i.title.trim(),
    regionName: i.regionName.trim(),
    summary: details.summary.trim(),
    dailyStartTime: details.dailyStartTime,
    dailyEndTime: details.dailyEndTime,
    hoursPerSession: hoursBetween(details.dailyStartTime, details.dailyEndTime),
    targetGroup: details.targetGroup.trim(),
    tasks: details.tasks.trim(),
    status,
    updatedAt: now(),
  });
  a.difficultyReason = judgeDifficulty(a).reason;
  const f = details.weightFlags;
  a.weightNote = details.weightNote.trim();
  const prev = a.weightFlags ?? { difficulty: false, shortage: false, vulnerable: false };
  const changed = prev.difficulty !== f.difficulty || prev.shortage !== f.shortage || prev.vulnerable !== f.vulnerable;
  if (approved && !changed) return; // 가산 항목이 그대로면 관리자가 확정한 가중치 유지
  a.weightFlags = { ...f };
  a.weightStatus = f.difficulty || f.shortage || f.vulnerable ? 'CANDIDATE' : 'NONE';
  a.weight = 1;
  if (status === 'PENDING' || approved) a.reviewReason = null;
}

/** 관리자 「승인 대기」 = 게시 요청 공고 + 모집 중 공고의 가중치 재확인(기관이 가산 항목을 바꿈) */
const needsReview = (a: Activity) => a.status === 'PENDING' || (a.status === 'RECRUITING' && a.weightStatus === 'CANDIDATE');
const isOpen = (a: Activity) => a.status === 'RECRUITING' && daysUntil(a.recruitEndDate) >= 0;
const expected = (a: Activity) => socialValue(a.hoursPerSession, rateOf(a.category), a.weight);

/* ───────── 기록 처리 (기관 · 관리자 공통) ───────── */

function decide(p: Participation, approve: boolean, reason?: string) {
  p.status = approve ? 'APPROVED' : 'REJECTED';
  p.rejectReason = approve ? null : (reason ?? '').trim();
  p.reviewedAt = now();
}

function applicantsOf(d: MockDb, orgId: string): OrgApplicant[] {
  const rows: OrgApplicant[] = [];
  for (const ap of d.applications) {
    if (ap.status !== 'APPLIED') continue;
    const a = d.activities.find((x) => x.id === ap.activityId);
    const u = d.users.find((x) => x.id === ap.userId);
    if (!a || !u || a.organizationId !== orgId || a.sourceType !== 'GREENSTEP') continue;
    const mine = d.participations.filter((p) => p.userId === u.id && p.activityId === a.id);
    const approved = mine.filter((p) => p.status === 'APPROVED');
    const live = mine.filter((p) => p.status !== 'REJECTED').map((p) => p.date).sort();
    // 신청 날짜 + 날짜별 기록 (같은 날 기록이 여러 개면 반려가 아닌 최근 기록)
    const byDay = new Map<string, Participation>();
    [...mine].sort((x, y) => Number(x.status !== 'REJECTED') - Number(y.status !== 'REJECTED') || x.submittedAt.localeCompare(y.submittedAt)).forEach((p) => byDay.set(p.date, p));
    const applied = new Map((ap.dates ?? []).map((x) => [x.date, x]));
    const days = [...new Set([...applied.keys(), ...byDay.keys()])].sort().map((date) => {
      const ad = applied.get(date);
      const p = byDay.get(date);
      return {
        date, applied: Boolean(ad), startTime: ad?.startTime ?? null, endTime: ad?.endTime ?? null,
        participationId: p?.id ?? null, status: p?.status ?? null, recordStart: p?.startTime ?? null, recordEnd: p?.endTime ?? null,
        hours: p?.hours ?? 0, rejectReason: p?.rejectReason ?? null,
      };
    });
    rows.push({
      applicationId: ap.id, activityId: a.id, activityTitle: a.title, category: a.category, userId: u.id, userName: u.name, appliedAt: ap.createdAt,
      activityStartDate: a.activityStartDate, activityEndDate: a.activityEndDate, hoursPerSession: a.hoursPerSession,
      approvedCount: approved.length, approvedHours: approved.reduce((sum, p) => sum + p.hours, 0),
      rejectedCount: mine.filter((p) => p.status === 'REJECTED').length, pendingCount: mine.filter((p) => p.status === 'PENDING').length,
      lastDate: live.at(-1) ?? null,
      dailyStartTime: a.dailyStartTime ?? null, dailyEndTime: a.dailyEndTime ?? null, days,
    });
  }
  return rows.sort((x, y) => y.appliedAt.localeCompare(x.appliedAt));
}

function recordFor(d: MockDb, applicationId: string, input: { date: string; startTime: string; endTime: string; approve: boolean; reason?: string; force?: boolean }, orgId: string | null, note: string) {
  const reason = (input.reason ?? '').trim();
  if (!input.approve && !reason) fail(400, '반려 사유를 입력해 주세요.');
  const ap = d.applications.find((x) => x.id === applicationId && x.status === 'APPLIED') ?? fail(404, '신청 내역을 찾을 수 없습니다.');
  const a = d.activities.find((x) => x.id === ap.activityId) ?? fail(404, '활동을 찾을 수 없습니다.');
  if (orgId !== null && a.organizationId !== orgId) fail(403, '다른 기관 공고의 신청입니다.');
  if (a.sourceType !== 'GREENSTEP') fail(400, 'GreenStep 공고의 신청만 확인할 수 있습니다.');
  const u = d.users.find((x) => x.id === ap.userId) ?? fail(404, '청년 회원을 찾을 수 없습니다.');
  const p = newParticipation(d, a, u, input.date, input.startTime, input.endTime, input.force ? `${note} (임의 처리)` : note, Boolean(input.force), ap.id);
  decide(p, input.approve, reason);
  save();
  return p;
}

/* ───────── 보고서 ───────── */

function confirmNo(year: number, orgId: string) {
  const seq = orgId.replace(/\D/g, '').padStart(4, '0').slice(-4);
  return `GS-${year}-${seq}-${rand4()}`;
}

function ownReport(d: MockDb, org: Organization, id: string): CsrReport {
  const r = d.csr_reports.find((x) => x.id === id) ?? fail(404, '보고서를 찾을 수 없습니다.');
  if (r.orgId !== org.id) fail(403, '다른 기관의 보고서입니다.');
  return normalizeReport(r);
}

/** 예전 저장분(테마 teal·green·navy, 인사말 제목·서명 없음)을 새 형식으로 보정 (제자리 수정) */
function normalizeReport(r: CsrReport): CsrReport {
  if (!['A', 'B', 'C'].includes(r.theme)) r.theme = 'A';
  r.sections = Object.assign({ headline: '', greeting: '', signer: '', intro: '', highlights: '', plan: '' }, r.sections);
  r.revision ??= 0;
  return r;
}

/** 봉사 이력서 무료 재발급 남은 횟수 (서버 youth.py _resume_free_left 와 같은 규칙) */
function resumeFreeLeft(d: MockDb, userId: string) {
  const paid = new Set(d.payments.filter((p) => p.userId === userId && p.kind === 'RESUME').map((p) => p.targetId));
  return d.resumes.filter((r) => r.userId === userId).reduce((left, r) => (paid.has(r.doc.confirmNo) ? RESUME_FREE_REISSUES : Math.max(0, left - 1)), 0);
}

function pay(d: MockDb, userId: string, orgId: string | null, kind: 'RESUME' | 'REPORT', targetId: string, method: PayMethod) {
  if (!['CARD', 'TRANSFER', 'EASY'].includes(method)) fail(400, '결제 수단을 선택해 주세요.');
  d.payments.push({ id: nextId(d, 'pay'), userId, orgId, kind, targetId, amountKrw: kind === 'RESUME' ? PRICES.resume : PRICES.report, method, paidAt: now() });
}

const AI_TEMPLATES = {
  greeting: [
    (org: string, memo: string) =>
      `안녕하십니까. ${org}입니다.\n{연도} 한 해 동안 지역 청년 {참여청년}이 저희 기관과 함께 {총시간}의 봉사활동에 참여해 주셨습니다. 이를 사회적 가치로 환산하면 {총가치}에 이릅니다.${memo ? `\n${memo}` : ''}\n함께해 주신 청년 봉사자와 후원자 여러분께 깊이 감사드립니다.`,
    (org: string, memo: string) =>
      `${org}를 아끼고 응원해 주시는 모든 분께 감사 인사를 드립니다.\n{연도}에는 {참여청년}의 청년이 {총시간} 동안 이웃 곁을 지켰고, 그 시간은 {총가치}의 사회적 가치로 남았습니다.${memo ? ` ${memo}` : ''}\n앞으로도 지역과 함께 성장하는 기관이 되겠습니다.`,
    (org: string, memo: string) =>
      `{연도} ESG 경영 보고서를 펴내며 인사드립니다.\n${org}의 활동은 청년 봉사자 {참여청년}의 참여로 완성되었습니다. 누적 {총시간}, 사회적 가치 {총가치}라는 결과는 모두 그분들의 손길 덕분입니다.${memo ? `\n${memo}` : ''}`,
  ],
  intro: [
    (org: string, memo: string, base: string) => `${org}는 ${base}${memo ? `\n${memo}` : ''}\n{연도}에는 GreenStep을 통해 청년 봉사자와 협력하며 활동 기록을 투명하게 관리했습니다.`,
    (org: string, memo: string, base: string) => `${base}\n${org}는 지역 청년의 참여를 기관 운영의 중요한 축으로 삼고 있습니다.${memo ? ` ${memo}` : ''}`,
    (org: string, memo: string, base: string) => `지역과 함께하는 ${org}\n${base}${memo ? `\n주요 내용: ${memo}` : ''}`,
  ],
} as const;

/* ───────── 관리자 ───────── */

function orgDetail(d: MockDb, org: Organization): AdminOrgDetail {
  const key = d.org_keys.find((k) => k.organizationId === org.id);
  return {
    org,
    keyCode: key?.keyCode ?? null,
    keyIssuedAt: key?.issuedAt ?? null,
    keyUsedAt: key?.usedAt ?? null,
    members: d.org_members.filter((m) => m.organizationId === org.id),
    activities: d.activities.filter((a) => a.organizationId === org.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    reports: d.csr_reports.filter((r) => r.orgId === org.id).map(normalizeReport).sort((a, b) => b.year - a.year || b.version - a.version),
  };
}

function orgFields(input: AdminOrgInput) {
  const biz = input.businessNo.replace(/\D/g, '');
  if (biz.length !== 10) fail(400, '사업자등록번호 10자리를 입력해 주세요.');
  if (!input.name.trim()) fail(400, '기관명을 입력해 주세요.');
  if (!input.address.trim()) fail(400, '기관 주소를 입력해 주세요.');
  if (!/^\S+@\S+\.\S+$/.test(input.contactEmail)) fail(400, '기관 공식 이메일 형식을 확인해 주세요.');
  return {
    name: input.name.trim(), organizationType: input.organizationType, businessNo: biz, address: input.address.trim(),
    contactEmail: input.contactEmail.trim().toLowerCase(), verificationStatus: input.verificationStatus,
  };
}

function issueKey(d: MockDb, orgId: string) {
  d.org_keys = d.org_keys.filter((k) => k.organizationId !== orgId);
  let code = '';
  do code = `GS-${rand4()}-${rand4()}`;
  while (d.org_keys.some((k) => k.keyCode === code));
  d.org_keys.push({ keyCode: code, organizationId: orgId, issuedAt: now(), usedAt: null });
}

/** 탈퇴 처리 (회원 탈퇴 · 관리자 계정 삭제 공통) — 서버 auth.py anonymize_user 와 같은 규칙 */
function anonymize(d: MockDb, role: 'YOUTH' | 'ORG', subjectId: string) {
  const anonymous = `withdrawn-${subjectId}@deleted.invalid`;
  if (role === 'YOUTH') {
    const user = d.users.find((u) => u.id === subjectId)!;
    d.applications.filter((a) => a.userId === user.id && a.status === 'APPLIED').forEach((a) => {
      a.status = 'CANCELLED';
      const act = d.activities.find((x) => x.id === a.activityId);
      if (act) act.applicantCount = Math.max(0, act.applicantCount - 1);
    });
    d.saved = d.saved.filter((x) => x.userId !== user.id);
    d.resumes.filter((r) => r.userId === user.id).forEach((r) => {
      r.doc.user = { name: WITHDRAWN_NAME, email: '', school: '' };
    });
    d.participations.filter((p) => p.userId === user.id).forEach((p) => (p.userName = WITHDRAWN_NAME));
    Object.assign(user, { name: WITHDRAWN_NAME, email: anonymous, school: '', residenceRegion: '', residenceCity: '', marketingConsent: false, accountStatus: 'WITHDRAWN', updatedAt: now() });
  } else {
    const m = d.org_members.find((x) => x.id === subjectId)!;
    Object.assign(m, { name: WITHDRAWN_NAME, email: anonymous, phone: '', department: '', position: '', membershipStatus: 'REMOVED', accountStatus: 'WITHDRAWN' });
  }
  d.credentials = d.credentials.filter((x) => !(x.subjectType === role && x.subjectId === subjectId));
}

const emailUsedByOther = (d: MockDb, email: string, role: 'YOUTH' | 'ORG', subjectId: string) =>
  d.credentials.some((c) => c.email === email && !(c.subjectType === role && c.subjectId === subjectId));

async function updateCredential(d: MockDb, role: 'YOUTH' | 'ORG', subjectId: string, email: string, newPassword?: string) {
  const c = d.credentials.find((x) => x.subjectType === role && x.subjectId === subjectId);
  if (!c) return;
  c.email = email;
  if (newPassword) {
    checkPassword(newPassword);
    c.passwordHash = await sha256(newPassword);
  }
}

/* ───────── 구현 ───────── */

export const mockApi: Api = {
  mode: 'mock',

  auth: {
    loginYouth: (email, password) => login('YOUTH', email, password, '이메일 또는 비밀번호가 올바르지 않습니다.'),
    loginOrg: (email, password) => login('ORG', email, password, '이메일 또는 비밀번호가 올바르지 않습니다.'),
    loginAdmin: (loginId, password) => login('ADMIN', loginId, password, '아이디 또는 비밀번호가 올바르지 않습니다.'),
    async signupYouth(input) {
      await wait();
      const d = await db();
      checkPassword(input.password);
      const email = input.email.trim().toLowerCase();
      if (emailTaken(d, email)) fail(409, '이미 가입된 이메일입니다.');
      const user: User = {
        id: nextId(d, 'u'), email, name: input.name.trim(), accountStatus: 'ACTIVE', createdAt: now(), updatedAt: now(),
        school: input.profile.school.trim(), residenceRegion: input.profile.residenceRegion, residenceCity: input.profile.residenceCity.trim(),
        marketingConsent: input.profile.marketingConsent,
      };
      d.users.push(user);
      d.credentials.push({ subjectType: 'YOUTH', subjectId: user.id, email, passwordHash: await sha256(input.password) });
      save();
      const s = { role: 'YOUTH' as const, subjectId: user.id, token: token() };
      setSession(s);
      return sessionOf(d, s.role, s.subjectId, s.token);
    },
    async checkOrgKey(orgKey) {
      await wait(150);
      const d = await db();
      const key = d.org_keys.find((k) => k.keyCode === orgKey.trim().toUpperCase());
      const org = key?.organizationId ? d.organizations.find((o) => o.id === key.organizationId) : undefined;
      if (!org) fail(404, '코드가 잘못되었거나 없는 코드입니다.');
      if (org!.verificationStatus !== 'APPROVED') fail(403, '이용이 중지된 기관입니다. GreenStep 관리자에게 문의해 주세요.');
      return { orgName: org!.name, needsIntro: !org!.intro.trim() };
    },
    async signupOrg(input) {
      await wait();
      const d = await db();
      const { manager } = input;
      checkPassword(manager.password);
      // 서버와 같은 검사: 관리자가 기관에 발급한 키만 통과 (키 1개 = 기관 1곳, 직원 여러 명)
      const key = d.org_keys.find((k) => k.keyCode === input.orgKey.trim().toUpperCase());
      if (!key || !key.organizationId) fail(400, '유효하지 않은 기관 코드 키입니다. GreenStep 관리자에게 발급받은 키를 확인해 주세요.');
      const org = d.organizations.find((o) => o.id === key!.organizationId);
      if (!org || org.verificationStatus !== 'APPROVED') fail(403, '이용이 중지된 기관입니다. GreenStep 관리자에게 문의해 주세요.');
      const needsIntro = !org!.intro.trim(); // 기관 소개가 없으면(첫 직원) 가입할 때 필수
      if (needsIntro && !input.intro?.trim()) fail(400, '기관 소개를 입력해 주세요.');
      if ((input.intro ?? '').length > 1000) fail(400, '기관 소개는 1,000자 이하로 입력해 주세요.');
      const phone = manager.phone.replace(/[^0-9-]/g, '');
      if (phone.replace(/\D/g, '').length < 9) fail(400, '연락처를 확인해 주세요. (예: 010-1234-5678)');
      if (!manager.name.trim()) fail(400, '이름을 입력해 주세요.');
      const email = manager.email.trim().toLowerCase();
      if (emailTaken(d, email)) fail(409, '이미 가입된 이메일입니다.');
      const hasMember = d.org_members.some((m) => m.organizationId === org!.id && m.membershipStatus === 'ACTIVE');
      const member: OrgMember = {
        id: nextId(d, 'm'), userId: nextId(d, 'mu'), organizationId: org!.id, role: hasMember ? 'MANAGER' : 'OWNER', membershipStatus: 'ACTIVE',
        joinedAt: now(), email, name: manager.name.trim(), phone, department: manager.department.trim(), position: manager.position.trim(), accountStatus: 'ACTIVE',
      };
      key!.usedAt ??= now();
      if (needsIntro) org!.intro = input.intro!.trim();
      d.org_members.push(member);
      d.credentials.push({ subjectType: 'ORG', subjectId: member.id, email, passwordHash: await sha256(manager.password) });
      save();
      const s = { role: 'ORG' as const, subjectId: member.id, token: token() };
      setSession(s);
      return sessionOf(d, s.role, s.subjectId, s.token);
    },
    async restore() {
      const d = await db();
      const s = getSession();
      if (!s) return null;
      try {
        return sessionOf(d, s.role, s.subjectId, s.token);
      } catch {
        setSession(null);
        return null;
      }
    },
    async logout() {
      await wait(50);
      setSession(null);
    },
    async changePassword(current, next) {
      await wait();
      const { d, s } = await auth();
      const c = d.credentials.find((x) => x.subjectType === s.role && x.subjectId === s.subjectId) ?? fail(401, '계정을 찾을 수 없습니다.');
      if (c.passwordHash !== (await sha256(current))) fail(400, '현재 비밀번호가 올바르지 않습니다.');
      checkPassword(next);
      if (current === next) fail(400, '현재 비밀번호와 다른 비밀번호를 입력해 주세요.');
      c.passwordHash = await sha256(next);
      save();
    },
    async withdraw(password) {
      await wait();
      const { d, s } = await auth();
      if (s.role === 'ADMIN') fail(400, '관리자 계정은 탈퇴할 수 없습니다.');
      const c = d.credentials.find((x) => x.subjectType === s.role && x.subjectId === s.subjectId) ?? fail(401, '계정을 찾을 수 없습니다.');
      if (c.passwordHash !== (await sha256(password))) fail(400, '비밀번호가 올바르지 않습니다.');
      anonymize(d, s.role as 'YOUTH' | 'ORG', s.subjectId);
      save();
      setSession(null);
    },
  },

  saved: {
    async list() {
      await wait(80);
      const { d, user } = await requireYouth();
      return d.saved
        .filter((x) => x.userId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((x) => d.activities.find((a) => a.id === x.activityId))
        .filter((a): a is Activity => !!a && [...PUBLIC, 'CANCELLED'].includes(a.status));
    },
    async add(activityId) {
      await wait(60);
      const { d, user } = await requireYouth();
      const a = d.activities.find((x) => x.id === activityId);
      if (!a || ![...PUBLIC, 'CANCELLED'].includes(a.status)) fail(404, '활동을 찾을 수 없습니다.');
      if (!d.saved.some((x) => x.userId === user.id && x.activityId === activityId)) d.saved.push({ userId: user.id, activityId, createdAt: now() });
      save();
    },
    async remove(activityId) {
      await wait(60);
      const { d, user } = await requireYouth();
      d.saved = d.saved.filter((x) => !(x.userId === user.id && x.activityId === activityId));
      save();
    },
  },

  activities: {
    async list(q) {
      await wait();
      const d = await db();
      const kw = (q.q ?? '').trim().toLowerCase();
      // 공개 목록 = 모집 중이고 마감일이 지나지 않은 공고만 (마감 공고는 목록에서 뺌 — 상세는 기록 창에서 열 수 있음)
      let rows = d.activities
        .filter(isOpen)
        .filter((a) => !q.region || a.regionCode === REGION_CODE[q.region])
        .filter((a) => !q.category || a.category === q.category)
        .filter((a) => !q.source || a.sourceType === q.source)
        .filter((a) => !q.bonus || a.weightStatus !== 'NONE')
        .filter((a) => q.closingWithinDays === undefined || (daysUntil(a.recruitEndDate) >= 0 && daysUntil(a.recruitEndDate) <= q.closingWithinDays))
        .filter((a) => !kw || `${a.title} ${a.orgName} ${a.summary} ${a.regionName} ${a.tasks}`.replace(/\s+/g, ' ').toLowerCase().includes(kw));
      // 가까운 순인데 거주 지역이 없으면 추천순
      const home = q.nearRegion && REGION_CODE[q.nearRegion as Region] ? q.nearRegion : '';
      const sort = q.sort === 'nearest' && !home ? 'recommended' : (q.sort ?? 'recommended');
      switch (sort) {
        case 'popular':
          rows = rows.sort((a, b) => b.views - a.views);
          break;
        case 'deadline':
          rows = rows.sort((a, b) => a.recruitEndDate.localeCompare(b.recruitEndDate));
          break;
        case 'value':
          rows = rows.sort((a, b) => expected(b) - expected(a));
          break;
        case 'latest':
          rows = rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          break;
        case 'nearest': {
          // 가까운 순: 같은 시·군·구 → 같은 시·도 → 시·도 중심 거리, 같으면 지역명 · 마감일 순
          const key = (a: Activity) => nearRank(a.regionCode, a.regionName, home, q.nearCity ?? '');
          rows = rows.sort((a, b) => {
            const [ta, da] = key(a);
            const [tb, db2] = key(b);
            return ta - tb || da - db2 || a.regionName.localeCompare(b.regionName) || a.recruitEndDate.localeCompare(b.recruitEndDate);
          });
          break;
        }
        default: {
          // 추천: 관심도(조회수) + 가산 조건 활동 보너스
          const score = (a: Activity) => a.views + (a.weightStatus !== 'NONE' ? 30 : 0);
          rows = rows.sort((a, b) => score(b) - score(a));
        }
      }
      return paginate(rows, q.page, q.pageSize);
    },
    async get(id) {
      await wait(80);
      const d = await db();
      const a = d.activities.find((x) => x.id === id) ?? fail(404, '활동을 찾을 수 없습니다.');
      const s = getSession();
      if (['DRAFT', 'PENDING', 'REJECTED'].includes(a.status)) {
        // 게시 전 공고는 작성 기관과 관리자에게만
        const member = s?.role === 'ORG' ? d.org_members.find((m) => m.id === s.subjectId) : undefined;
        if (s?.role !== 'ADMIN' && (!member || member.organizationId !== a.organizationId)) fail(404, '활동을 찾을 수 없습니다.');
      }
      a.views += 1;
      save();
      const app = s?.role === 'YOUTH' ? d.applications.find((p) => p.activityId === id && p.userId === s.subjectId && p.status === 'APPLIED') : undefined;
      return {
        ...a, applied: Boolean(app), appliedDates: app?.dates ?? [],
        recordedDates: app ? [...recordedDays(d, app.userId, id)].sort() : [],
      } as ActivityDetail;
    },
  },

  applications: {
    async mine() {
      await wait();
      const { d, user } = await requireYouth();
      return d.applications
        .filter((p) => p.userId === user.id && p.status === 'APPLIED')
        .map((p) => ({ ...p, activity: d.activities.find((a) => a.id === p.activityId)! }))
        .filter((p) => p.activity)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    /** 신청 또는 신청 날짜 변경 (서버 youth.py apply 와 같은 검사) */
    async apply(activityId, dates) {
      await wait();
      const { d, user } = await requireYouth();
      const a = d.activities.find((x) => x.id === activityId && PUBLIC.includes(x.status)) ?? fail(404, '활동을 찾을 수 없습니다.');
      if (a.sourceType === '1365') fail(400, '1365 공고는 1365 자원봉사포털에서 신청해 주세요.');
      if (!isOpen(a)) fail(400, '모집이 마감된 활동입니다.');
      const exist = d.applications.find((p) => p.activityId === activityId && p.userId === user.id);
      const active = exist?.status === 'APPLIED';
      if (!active && a.applicantCount >= a.capacity) fail(400, '모집 정원이 찼습니다.');
      const wanted = [...new Set(dates)].sort();
      if (wanted.length === 0) fail(400, '참여할 날짜를 하나 이상 선택해 주세요.');
      const old = new Map((active ? exist!.dates ?? [] : []).map((x) => [x.date, x]));
      const kept = active ? recordedDays(d, user.id, a.id) : new Set<string>();
      const added = wanted.filter((x) => !old.has(x));
      const removed = [...old.keys()].filter((x) => !wanted.includes(x));
      const lost = removed.filter((x) => kept.has(x)).sort()[0];
      if (lost) fail(400, `기관이 이미 확인한 날짜(${dot(lost)})는 뺄 수 없습니다.`);
      const t = today();
      for (const x of added) {
        if (x < a.activityStartDate || x > a.activityEndDate) fail(400, `활동 기간(${dot(a.activityStartDate)} ~ ${dot(a.activityEndDate)}) 안의 날짜를 선택해 주세요.`);
        if (x < t) fail(400, `지난 날짜(${dot(x)})는 신청할 수 없습니다.`);
      }
      const past = removed.filter((x) => x < t).sort()[0];
      if (past) fail(400, `지난 날짜(${dot(past)})는 뺄 수 없습니다.`);
      const [startTime, endTime] = slotOf(a);
      // 같은 날 시간이 겹치는 다른 공고 신청
      for (const other of d.applications) {
        if (other.userId !== user.id || other.status !== 'APPLIED' || other.activityId === a.id) continue;
        for (const od of other.dates ?? []) {
          if (added.includes(od.date) && od.startTime < endTime && startTime < od.endTime) {
            const title = d.activities.find((x) => x.id === other.activityId)?.title ?? '다른';
            fail(409, `${dot(od.date)} ${od.startTime}~${od.endTime}에 신청한 「${title}」 활동과 시간이 겹칩니다. 그 날짜를 빼고 신청해 주세요.`);
          }
        }
      }
      const next = [...[...old.values()].filter((x) => wanted.includes(x.date)), ...added.map((date) => ({ date, startTime, endTime }))].sort((x, y) => x.date.localeCompare(y.date));
      if (exist) {
        if (!active) {
          exist.status = 'APPLIED';
          exist.createdAt = now();
        }
        exist.dates = next;
      } else d.applications.push({ id: nextId(d, 'ap'), activityId, userId: user.id, status: 'APPLIED', createdAt: now(), dates: next });
      if (!active) a.applicantCount += 1;
      save();
    },
    async cancel(activityId) {
      await wait();
      const { d, user } = await requireYouth();
      const p = d.applications.find((x) => x.activityId === activityId && x.userId === user.id && x.status === 'APPLIED') ?? fail(404, '신청 내역이 없습니다.');
      const a = d.activities.find((x) => x.id === activityId);
      if (recordedDays(d, user.id, activityId).size > 0) fail(400, '기관이 활동을 확인한 신청은 취소할 수 없습니다. 남은 날짜만 빼려면 「신청 날짜 변경」을 이용해 주세요.');
      p.status = 'CANCELLED';
      p.dates = [];
      if (a) a.applicantCount = Math.max(0, a.applicantCount - 1);
      save();
    },
  },

  participations: {
    async mine() {
      await wait();
      const { d, user } = await requireYouth();
      return d.participations.filter((p) => p.userId === user.id).sort((a, b) => b.date.localeCompare(a.date));
    },
    async submit(input) {
      await wait();
      const { d, user } = await requireYouth();
      const a = d.activities.find((x) => x.id === input.activityId) ?? fail(404, '활동을 찾을 수 없습니다.');
      if (!d.applications.some((p) => p.activityId === a.id && p.userId === user.id && p.status === 'APPLIED')) fail(403, '신청한 활동만 기록을 제출할 수 있습니다.');
      const p = newParticipation(d, a, user, input.date, input.startTime, input.endTime, input.note);
      save();
      return p;
    },
    async submitExternal(input) {
      await wait();
      const { d, user } = await requireYouth();
      const files = input.certificates ?? [];
      if (files.length === 0) fail(400, '1365 활동확인서를 첨부해 주세요.');
      if (files.length > 5) fail(400, '활동확인서는 최대 5장까지 첨부할 수 있습니다.');
      for (const f of files) {
        if (!/\.(jpe?g|png)$/i.test(f.name)) fail(400, `활동확인서는 사진 파일(JPG·PNG)만 첨부할 수 있습니다. (${f.name})`);
        if (f.size > 5 * 1024 * 1024) fail(400, `첨부 파일은 한 장당 5MB 이하만 가능합니다. (${f.name})`);
      }
      if (!input.activityTitle.trim() || !input.orgName.trim()) fail(400, '활동명과 기관명을 입력해 주세요.');
      if (!(input.place ?? '').trim()) fail(400, '활동 장소를 입력해 주세요.');
      if (input.date > today()) fail(400, '미래 날짜의 기록은 제출할 수 없습니다.');
      const hours = hoursBetween(input.startTime, input.endTime);
      if (hours <= 0 || hours > 12) fail(400, '활동 시간은 0.5~12시간이어야 합니다.');
      const title = input.activityTitle.trim();
      if (d.participations.some((x) => x.userId === user.id && x.source === '1365' && x.status !== 'REJECTED' && x.date === input.date && x.activityTitle === title))
        fail(409, '같은 날짜에 같은 활동의 확인서를 이미 제출했습니다.');
      const rate = rateOf(input.category);
      const p: Participation = {
        id: nextId(d, 'p'), userId: user.id, userName: user.name, activityId: null, orgId: null, activityTitle: input.activityTitle.trim(), orgName: input.orgName.trim(),
        category: input.category, source: '1365', date: input.date, startTime: input.startTime, endTime: input.endTime, hours,
        rateSnapshot: rate, weightSnapshot: 1, valueKrw: socialValue(hours, rate, 1), status: 'EXTERNAL_PENDING', note: '',
        // 목업은 파일명만 보관. 실서버는 비공개 저장소에 업로드
        certificateName: files[0].name, rejectReason: null, submittedAt: now(), reviewedAt: null,
        certificates: files.map((f, i) => ({ id: `${i + 1}`, name: f.name })), place: input.place.trim(),
      };
      d.participations.push(p);
      save();
      return p;
    },
    /** 반려된 1365 기록을 고쳐 다시 제출 (서버 youth.py resubmit_external) — 같은 기록을 검증 대기로 */
    async resubmitExternal(id, input) {
      await wait();
      const { d, user } = await requireYouth();
      const p = d.participations.find((x) => x.id === id && x.userId === user.id) ?? fail(404, '기록을 찾을 수 없습니다.');
      if (p.source !== '1365') fail(400, 'GreenStep 공고 기록은 기관이 확인합니다. 1365 확인서 기록만 다시 제출할 수 있습니다.');
      if (p.status !== 'REJECTED') fail(400, '반려된 기록만 고쳐서 다시 제출할 수 있습니다.');
      const files = input.certificates ?? [];
      if (files.length > 5) fail(400, '활동확인서는 최대 5장까지 첨부할 수 있습니다.');
      for (const f of files) {
        if (!/\.(jpe?g|png)$/i.test(f.name)) fail(400, `활동확인서는 사진 파일(JPG·PNG)만 첨부할 수 있습니다. (${f.name})`);
        if (f.size > 5 * 1024 * 1024) fail(400, `첨부 파일은 한 장당 5MB 이하만 가능합니다. (${f.name})`);
      }
      const title = input.activityTitle.trim();
      if (!title || !input.orgName.trim()) fail(400, '활동명과 기관명을 입력해 주세요.');
      if (!(input.place ?? '').trim()) fail(400, '활동 장소를 입력해 주세요.');
      if (input.date > today()) fail(400, '미래 날짜의 기록은 제출할 수 없습니다.');
      const hours = hoursBetween(input.startTime, input.endTime);
      if (hours <= 0 || hours > 12) fail(400, '활동 시간은 0.5~12시간이어야 합니다.');
      if (!files.length && !(p.certificates?.length || p.certificateName)) fail(400, '1365 활동확인서를 첨부해 주세요.');
      if (d.participations.some((x) => x.id !== p.id && x.userId === user.id && x.source === '1365' && x.status !== 'REJECTED' && x.date === input.date && x.activityTitle === title))
        fail(409, '같은 날짜에 같은 활동의 확인서를 이미 제출했습니다.');
      const rate = rateOf(input.category);
      Object.assign(p, {
        activityTitle: title, orgName: input.orgName.trim(), category: input.category, date: input.date, startTime: input.startTime, endTime: input.endTime,
        hours, rateSnapshot: rate, weightSnapshot: 1, valueKrw: socialValue(hours, rate, 1), status: 'EXTERNAL_PENDING', place: input.place.trim(),
        rejectReason: null, reviewedAt: null, submittedAt: now(), verifiedWork: null, verifiedPlace: null, verifiedOrg: null,
      });
      if (files.length) {
        p.certificateName = files[0].name;
        p.certificates = files.map((f, i) => ({ id: `${i + 1}`, name: f.name }));
      }
      save();
      return p;
    },
  },

  resume: {
    async latest() {
      await wait(80);
      const { d, user } = await requireYouth();
      const r = d.resumes.filter((x) => x.userId === user.id).at(-1);
      // 예전 형식(items) 발급본은 새 이력서 양식으로 그릴 수 없음 → 미발급으로 취급
      return r && Array.isArray(r.doc.activities) ? r.doc : null;
    },
    async quota() {
      await wait(60);
      const { d, user } = await requireYouth();
      return { freeLeft: resumeFreeLeft(d, user.id), price: PRICES.resume };
    },
    async issue(input) {
      await wait();
      const { d, user } = await requireYouth();
      const free = resumeFreeLeft(d, user.id) > 0;
      if (!free && !input.paymentMethod) fail(402, '무료 재발급 3번을 모두 사용했습니다. 결제(3,000원) 후 발급할 수 있습니다.');
      const records = d.participations.filter((p) => p.userId === user.id);
      if (!records.some((p) => p.status === 'APPROVED')) fail(400, '기관 승인을 받은 활동 기록이 없어 봉사 이력서를 발급할 수 없습니다.');
      // 확인번호 GSR-연도-순번(그해 발급 순서)-코드 (서버와 같은 형식)
      const year = new Date().getFullYear();
      const seq = d.resumes.filter((x) => x.doc.confirmNo.startsWith(`GSR-${year}-`)).length + 1;
      const doc: ResumeDoc = buildResumeDoc({
        confirmNo: `GSR-${year}-${String(Math.min(seq, 9999)).padStart(4, '0')}-${rand4()}`,
        issuedAt: now(),
        user: { name: user.name, email: user.email, school: user.school },
        records,
        activities: d.activities,
        organizations: d.organizations,
        featured: input.featured,
      });
      if (!free) pay(d, user.id, null, 'RESUME', doc.confirmNo, input.paymentMethod!); // 결제 발급 → 이후 재발급 3번 무료
      d.resumes.push({ userId: user.id, doc });
      save();
      return doc;
    },
  },

  me: {
    async update(input) {
      await wait();
      const { user } = await requireYouth();
      if (input.name !== undefined) {
        if (!input.name.trim()) fail(400, '이름을 입력해 주세요.');
        user.name = input.name.trim();
      }
      if (input.profile) Object.assign(user, { ...input.profile, school: input.profile.school.trim() });
      user.updatedAt = now();
      save();
      return user;
    },
  },

  org: {
    async me() {
      await wait(60);
      return (await requireOrg(false)).org;
    },
    async updateProfile(input) {
      await wait();
      const { org } = await requireOrg(false);
      if (input.intro !== undefined) {
        if (input.intro.length > 1000) fail(400, '기관 소개는 1,000자 이하로 입력해 주세요.');
        org.intro = input.intro.trim();
      }
      if (input.address !== undefined) {
        if (!input.address.trim()) fail(400, '기관 주소를 입력해 주세요.');
        org.address = input.address.trim();
      }
      if (input.contactEmail !== undefined) {
        if (!/^\S+@\S+\.\S+$/.test(input.contactEmail)) fail(400, '기관 공식 이메일 형식을 확인해 주세요.');
        org.contactEmail = input.contactEmail.trim().toLowerCase();
      }
      save();
      return org;
    },
    async updateMember(input) {
      await wait();
      const { member } = await requireOrg(false);
      if (!input.name.trim()) fail(400, '이름을 입력해 주세요.');
      Object.assign(member, { name: input.name.trim(), phone: input.phone.trim(), department: input.department.trim(), position: input.position.trim() });
      save();
      return member;
    },
    async dashboard() {
      await wait();
      const { d, org } = await requireOrg();
      const mine = d.participations.filter((p) => p.orgId === org.id);
      return {
        totalValue: sumValue(mine),
        totalHours: sumHours(mine),
        youthCount: uniqueYouth(mine),
        pendingCount: mine.filter((p) => p.status === 'PENDING').length,
        approvalRate: approvalRate(mine),
        activeActivities: d.activities.filter((a) => a.organizationId === org.id && a.status === 'RECRUITING').length,
      };
    },
    async activities() {
      await wait();
      const { d, org } = await requireOrg();
      return d.activities.filter((a) => a.organizationId === org.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async activity(id) {
      await wait(60);
      const { d, org } = await requireOrg();
      return ownActivity(d, org, id);
    },
    async createActivity(input) {
      await wait();
      const { d, org } = await requireOrg();
      validateActivity(input);
      const a = {
        id: nextId(d, 'a'), organizationId: org.id, sourceType: 'GREENSTEP', externalActivityId: null, externalUrl: null, externalOrgName: null,
        sourceCategory: null, applicantCount: 0, createdAt: now(), updatedAt: now(), orgName: org.name, status: 'DRAFT',
        difficultyReason: null, weight: 1, weightStatus: 'NONE', weightFlags: { difficulty: false, shortage: false, vulnerable: false }, views: 0,
        weightNote: '', reviewReason: null, reviewedAt: null,
      } as unknown as Activity;
      applyInput(a, input, requested(null, input.status));
      d.activities.push(a);
      save();
      return a;
    },
    async updateActivity(id, input) {
      await wait();
      const { d, org } = await requireOrg();
      const a = ownActivity(d, org, id);
      if (a.status === 'CLOSED' || a.status === 'CANCELLED') fail(400, '마감·취소된 활동은 수정할 수 없습니다.');
      validateActivity(input);
      if (input.capacity < a.applicantCount) fail(400, `이미 ${a.applicantCount}명이 신청했습니다. 정원을 그보다 적게 줄일 수 없습니다.`);
      if (input.status === 'DRAFT' && a.status === 'RECRUITING' && a.applicantCount > 0) fail(400, '신청자가 있는 공고는 임시저장으로 내릴 수 없습니다.');
      const outside = d.applications
        .filter((x) => x.activityId === a.id && x.status === 'APPLIED')
        .flatMap((x) => (x.dates ?? []).map((y) => y.date))
        .filter((x) => x < input.activityStartDate || x > input.activityEndDate)
        .sort()[0];
      if (outside) fail(400, `청년이 신청한 날짜(${dot(outside)})가 활동 기간 밖이 됩니다. 활동 기간을 그 날짜가 포함되게 정해 주세요.`);
      applyInput(a, input, requested(a.status, input.status));
      save();
      return a;
    },
    async setActivityStatus(id, status) {
      await wait();
      const { d, org } = await requireOrg();
      const a = ownActivity(d, org, id);
      const target = requested(a.status, status);
      const moves: Record<string, string[]> = {
        DRAFT: ['DRAFT', 'PENDING'], REJECTED: ['DRAFT', 'PENDING'], PENDING: ['DRAFT', 'PENDING'], RECRUITING: ['DRAFT', 'RECRUITING', 'CLOSED', 'CANCELLED'],
      };
      if (!(moves[a.status] ?? []).includes(target)) fail(400, '지금 상태에서는 바꿀 수 없습니다.');
      if (target === 'DRAFT' && a.applicantCount > 0) fail(400, '신청자가 있는 공고는 임시저장으로 내릴 수 없습니다.');
      if (target === 'DRAFT' && a.status === 'RECRUITING') {
        a.weight = 1; // 다시 게시하면 심사를 다시 받음
        if (a.weightStatus === 'CONFIRMED') a.weightStatus = 'CANDIDATE';
      }
      if (target === 'PENDING') a.reviewReason = null;
      a.status = target;
      a.updatedAt = now();
      save();
      return a;
    },
    async deleteActivity(id) {
      await wait();
      const { d, org } = await requireOrg();
      const a = ownActivity(d, org, id);
      if (!['DRAFT', 'PENDING', 'REJECTED'].includes(a.status)) fail(400, '게시 전(임시저장·승인 대기·반려) 공고만 삭제할 수 있습니다. 게시된 활동은 마감 처리해 주세요.');
      d.activities = d.activities.filter((x) => x.id !== id);
      save();
    },
    async participations(status) {
      await wait();
      const { d, org } = await requireOrg();
      return d.participations.filter((p) => p.orgId === org.id && (!status || p.status === status)).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    },
    async approve(id) {
      await wait();
      const { d, org } = await requireOrg();
      const p = d.participations.find((x) => x.id === id) ?? fail(404, '기록을 찾을 수 없습니다.');
      if (p.orgId !== org.id) fail(403, '다른 기관의 기록입니다.');
      if (p.status !== 'PENDING') fail(400, '승인 대기 중인 기록만 처리할 수 있습니다.');
      decide(p, true);
      save();
      return p;
    },
    async reject(id, reason) {
      await wait();
      const { d, org } = await requireOrg();
      const p = d.participations.find((x) => x.id === id) ?? fail(404, '기록을 찾을 수 없습니다.');
      if (p.orgId !== org.id) fail(403, '다른 기관의 기록입니다.');
      if (p.status !== 'PENDING') fail(400, '승인 대기 중인 기록만 처리할 수 있습니다.');
      if (!reason.trim()) fail(400, '반려 사유를 입력해 주세요.');
      decide(p, false, reason);
      save();
      return p;
    },
    async applicants() {
      await wait();
      const { d, org } = await requireOrg();
      return applicantsOf(d, org.id);
    },
    async recordForApplicant(applicationId, input) {
      await wait();
      const { d, org } = await requireOrg();
      return recordFor(d, applicationId, input, org.id, '기관 담당자 확인 기록');
    },
  },

  reports: {
    async summary(year) {
      await wait();
      const { d, org } = await requireOrg();
      return buildSnapshot(org, d.participations, year);
    },
    async list() {
      await wait();
      const { d, org } = await requireOrg();
      return d.csr_reports
        .filter((r) => r.orgId === org.id)
        .map(normalizeReport)
        .sort((a, b) => b.year - a.year || b.version - a.version);
    },
    async create(year) {
      await wait();
      const { d, org } = await requireOrg();
      if (d.csr_reports.some((r) => r.orgId === org.id && r.year === year && r.status !== 'PUBLISHED')) fail(409, `${year}년 작성 중인 보고서가 이미 있습니다.`);
      const versions = d.csr_reports.filter((r) => r.orgId === org.id && r.year === year).length;
      const r: CsrReport = {
        id: nextId(d, 'r'), orgId: org.id, year, version: versions + 1, theme: 'A', status: 'DRAFT', revision: 0,
        // 기관 소개는 기관 기본 소개로 시작 (보고서마다 고칠 수 있음)
        sections: { headline: '', greeting: '', signer: `${org.name}장`, intro: org.intro, highlights: '', plan: '' }, aiUsage: { greeting: 0, intro: 0 },
        snapshot: null, confirmNo: null, paidAt: null, publishedAt: null, createdAt: now(), updatedAt: now(),
      };
      d.csr_reports.push(r);
      save();
      return r;
    },
    async update(id, patch) {
      await wait(80);
      const { d, org } = await requireOrg();
      const r = ownReport(d, org, id);
      if (r.status === 'PUBLISHED') fail(400, '발행된 보고서는 수정할 수 없습니다. 새 버전을 만들어 주세요.');
      if (patch.theme) r.theme = patch.theme;
      if (patch.sections) r.sections = { ...r.sections, ...patch.sections };
      r.updatedAt = now();
      save();
      return r;
    },
    async markPaid(id, method) {
      await wait(300);
      const { d, member, org } = await requireOrg();
      const r = ownReport(d, org, id);
      if (r.status !== 'DRAFT') fail(400, '이미 결제된 보고서입니다.');
      pay(d, member.userId, org.id, 'REPORT', r.id, method);
      r.status = 'PAID';
      r.paidAt = now();
      r.revision = 0;
      save();
      return r;
    },
    async publish(id) {
      await wait(300);
      const { d, org } = await requireOrg();
      const r = ownReport(d, org, id);
      if (r.status !== 'PAID') fail(400, '결제 후 발행할 수 있습니다.');
      const snap = buildSnapshot(org, d.participations, r.year);
      if (snap.approvedCount === 0) fail(400, `${r.year}년 승인된 활동 기록이 없어 발행할 수 없습니다.`);
      r.snapshot = snap; // 집계 스냅샷 고정
      r.confirmNo = confirmNo(r.year, org.id);
      r.status = 'PUBLISHED';
      r.publishedAt = now();
      save();
      return r;
    },
    async newVersion(id) {
      await wait();
      const { d, org } = await requireOrg();
      const base = ownReport(d, org, id);
      if (base.status !== 'PUBLISHED') fail(400, '발행된 보고서만 새 버전을 만들 수 있습니다.');
      if (d.csr_reports.some((r) => r.orgId === org.id && r.year === base.year && r.status !== 'PUBLISHED')) fail(409, '작성 중인 새 버전이 이미 있습니다.');
      const versions = d.csr_reports.filter((r) => r.orgId === org.id && r.year === base.year).length;
      const free = base.revision < REPORT_FREE_REVISIONS; // 한 번 결제로 발행 후 3번까지 무료 수정
      const r: CsrReport = {
        ...JSON.parse(JSON.stringify(base)), id: nextId(d, 'r'), version: versions + 1, status: free ? 'PAID' : 'DRAFT', revision: free ? base.revision + 1 : 0,
        paidAt: free ? base.paidAt : null, snapshot: null, confirmNo: null, publishedAt: null, aiUsage: { greeting: 0, intro: 0 }, createdAt: now(), updatedAt: now(),
      };
      d.csr_reports.push(r);
      save();
      return r;
    },
    async aiDraft(id, section, memo) {
      await wait(700);
      const { d, org } = await requireOrg();
      const r = ownReport(d, org, id);
      if (r.status === 'PUBLISHED') fail(400, '발행된 보고서는 수정할 수 없습니다.');
      const used = r.aiUsage[section];
      if (used >= 3) fail(429, 'AI 초안은 섹션당 3회까지 만들 수 있습니다.');
      // 입력: 기관 DB 정보 + 담당자 메모만. 청년 개인정보는 보내지 않음. 숫자는 자리 표시로만.
      const m = memo.trim().slice(0, 300);
      const text = section === 'greeting' ? AI_TEMPLATES.greeting[used](org.name, m) : AI_TEMPLATES.intro[used](org.name, m, org.intro || '지역 주민을 위한 다양한 프로그램을 운영합니다.');
      r.aiUsage[section] = used + 1;
      r.sections[section] = text;
      r.updatedAt = now();
      save();
      return { text, report: r };
    },
  },

  verify: {
    async lookup(no) {
      await wait();
      const d = await db();
      const key = no.trim().toUpperCase();
      const r = d.csr_reports.find((x) => x.status === 'PUBLISHED' && x.confirmNo === key);
      if (r && r.snapshot) {
        return { kind: 'CSR', confirmNo: key, title: r.snapshot.orgName, year: r.year, totalValue: r.snapshot.totalValue, totalHours: r.snapshot.totalHours, issuedAt: r.publishedAt!, version: r.version };
      }
      const res = d.resumes.find((x) => x.doc.confirmNo === key);
      if (res) {
        return { kind: 'RESUME', confirmNo: key, title: maskName(res.doc.user.name), year: Number(res.doc.issuedAt.slice(0, 4)), totalValue: res.doc.totalValue, totalHours: res.doc.totalHours, issuedAt: res.doc.issuedAt };
      }
      return fail(404, '일치하는 확인번호가 없습니다. 번호를 다시 확인해 주세요.');
    },
  },

  support: {
    async notices() {
      await wait(60);
      // 상단 고정 먼저, 그다음 최근 게시일 순 (서버와 같음)
      return [...(await db()).notices].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date.localeCompare(a.date));
    },
    async faqs() {
      await wait(60);
      return [...(await db()).faqs].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    },
  },

  stats: {
    async platform() {
      await wait(60);
      const d = await db();
      const approved = d.participations.filter((p) => p.status === 'APPROVED');
      return {
        youthCount: new Set(approved.map((p) => p.userId)).size,
        orgCount: d.organizations.filter((o) => o.verificationStatus === 'APPROVED').length,
        totalHours: sumHours(approved),
        totalValue: sumValue(approved),
      };
    },
  },

  admin: {
    async overview() {
      await wait();
      const { d } = await requireAdmin();
      const approved = d.participations.filter((p) => p.status === 'APPROVED');
      return {
        youthCount: d.users.filter((u) => u.accountStatus !== 'WITHDRAWN').length,
        orgCount: d.organizations.length,
        memberCount: d.org_members.filter((m) => m.membershipStatus === 'ACTIVE').length,
        pendingActivities: d.activities.filter(needsReview).length,
        pendingExternal: d.participations.filter((p) => p.status === 'EXTERNAL_PENDING').length,
        totalHours: sumHours(approved),
        totalValue: sumValue(approved),
        paymentCount: d.payments.length,
        paymentTotal: d.payments.reduce((s, p) => s + p.amountKrw, 0),
      };
    },
    async youths() {
      await wait();
      const { d } = await requireAdmin();
      return d.users
        .filter((u) => u.accountStatus !== 'WITHDRAWN')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((user) => {
          const recs = d.participations.filter((p) => p.userId === user.id);
          return {
            user, approvedHours: sumHours(recs), approvedValue: sumValue(recs), recordCount: recs.length,
            pendingExternal: recs.filter((p) => p.status === 'EXTERNAL_PENDING').length, resumeCount: d.resumes.filter((r) => r.userId === user.id).length,
          };
        });
    },
    async youth(userId) {
      await wait();
      const { d } = await requireAdmin();
      const user = d.users.find((u) => u.id === userId) ?? fail(404, '청년 회원을 찾을 수 없습니다.');
      return {
        user,
        applications: d.applications
          .filter((a) => a.userId === user.id)
          .map((a) => ({ ...a, activity: d.activities.find((x) => x.id === a.activityId)! }))
          .filter((a) => a.activity)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        participations: d.participations.filter((p) => p.userId === user.id).sort((a, b) => b.date.localeCompare(a.date)),
        resumes: d.resumes
          .filter((r) => r.userId === user.id)
          .map((r) => ({ confirmNo: r.doc.confirmNo, issuedAt: r.doc.issuedAt, totalHours: r.doc.totalHours, totalValue: r.doc.totalValue }))
          .reverse(),
        savedCount: d.saved.filter((x) => x.userId === user.id).length,
        payments: d.payments.filter((p) => p.userId === user.id).map(({ id, kind, amountKrw, method, paidAt }) => ({ id, kind, amountKrw, method, paidAt })).reverse(),
      };
    },
    async setUserStatus(userId, status) {
      await wait();
      const { d } = await requireAdmin();
      const user = d.users.find((u) => u.id === userId);
      const member = d.org_members.find((m) => m.userId === userId);
      if (user && user.accountStatus !== 'WITHDRAWN') user.accountStatus = status;
      else if (member && member.accountStatus !== 'WITHDRAWN') member.accountStatus = status;
      else fail(404, '회원을 찾을 수 없습니다.');
      save();
    },
    async resume(no) {
      await wait(80);
      const { d } = await requireAdmin();
      return (d.resumes.find((r) => r.doc.confirmNo === no.trim().toUpperCase()) ?? fail(404, '발급본을 찾을 수 없습니다.')).doc;
    },
    async members() {
      await wait();
      const { d } = await requireAdmin();
      return d.org_members
        .filter((m) => m.accountStatus !== 'WITHDRAWN')
        .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
        .map((member) => ({ member, orgName: d.organizations.find((o) => o.id === member.organizationId)?.name ?? '' }));
    },
    async orgs() {
      await wait();
      const { d } = await requireAdmin();
      return [...d.organizations]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((org) => ({
          org,
          keyCode: d.org_keys.find((k) => k.organizationId === org.id)?.keyCode ?? null,
          memberCount: d.org_members.filter((m) => m.organizationId === org.id && m.membershipStatus === 'ACTIVE').length,
          activityCount: d.activities.filter((a) => a.organizationId === org.id).length,
          pendingActivities: d.activities.filter((a) => a.organizationId === org.id && a.status === 'PENDING').length,
          reportCount: d.csr_reports.filter((r) => r.orgId === org.id).length,
        }));
    },
    async org(orgId) {
      await wait(80);
      const { d } = await requireAdmin();
      return orgDetail(d, d.organizations.find((o) => o.id === orgId) ?? fail(404, '기관을 찾을 수 없습니다.'));
    },
    async createOrg(input) {
      await wait();
      const { d } = await requireAdmin();
      const f = orgFields(input);
      if (d.organizations.some((o) => o.businessNo === f.businessNo)) fail(409, '이미 등록된 사업자등록번호입니다.');
      const org: Organization = { id: nextId(d, 'o'), createdAt: now(), shortage: false, difficulty: false, vulnerable: false, ...f, intro: '' }; // 기관 소개는 첫 직원이 가입할 때
      d.organizations.push(org);
      issueKey(d, org.id);
      save();
      return orgDetail(d, org);
    },
    async updateOrg(orgId, input) {
      await wait();
      const { d } = await requireAdmin();
      const org = d.organizations.find((o) => o.id === orgId) ?? fail(404, '기관을 찾을 수 없습니다.');
      const f = orgFields(input);
      if (d.organizations.some((o) => o.businessNo === f.businessNo && o.id !== orgId)) fail(409, '이미 등록된 사업자등록번호입니다.');
      Object.assign(org, f);
      if (input.intro !== undefined) {
        if (input.intro.length > 1000) fail(400, '기관 소개는 1,000자 이하로 입력해 주세요.');
        org.intro = input.intro.trim();
      }
      d.activities.filter((a) => a.organizationId === org.id).forEach((a) => (a.orgName = org.name));
      save();
      return orgDetail(d, org);
    },
    async reissueKey(orgId) {
      await wait();
      const { d } = await requireAdmin();
      const org = d.organizations.find((o) => o.id === orgId) ?? fail(404, '기관을 찾을 수 없습니다.');
      issueKey(d, org.id);
      save();
      return orgDetail(d, org);
    },
    async removeMember(memberId) {
      await wait();
      const { d } = await requireAdmin();
      const m = d.org_members.find((x) => x.id === memberId) ?? fail(404, '직원을 찾을 수 없습니다.');
      m.membershipStatus = 'REMOVED';
      save();
    },
    async orgSummary(orgId, year) {
      await wait();
      const { d } = await requireAdmin();
      const org = d.organizations.find((o) => o.id === orgId) ?? fail(404, '기관을 찾을 수 없습니다.');
      return buildSnapshot(org, d.participations, year);
    },
    async report(reportId) {
      await wait(80);
      const { d } = await requireAdmin();
      return normalizeReport(d.csr_reports.find((r) => r.id === reportId) ?? fail(404, '보고서를 찾을 수 없습니다.'));
    },
    async orgApplicants(orgId) {
      await wait();
      const { d } = await requireAdmin();
      return applicantsOf(d, orgId);
    },
    async recordForApplicant(applicationId, input) {
      await wait();
      const { d } = await requireAdmin();
      return recordFor(d, applicationId, input, null, 'GreenStep 관리자 확인 기록');
    },
    async activities(status) {
      await wait();
      const { d } = await requireAdmin();
      return d.activities
        .filter((a) => a.sourceType === 'GREENSTEP' && a.status !== 'DRAFT' && (!status || (status === 'PENDING' ? needsReview(a) : a.status === status)))
        .sort((a, b) => (status === 'PENDING' ? a.updatedAt.localeCompare(b.updatedAt) : b.updatedAt.localeCompare(a.updatedAt)));
    },
    async reviewActivity(id, input) {
      await wait();
      const { d } = await requireAdmin();
      const a = d.activities.find((x) => x.id === id && x.sourceType === 'GREENSTEP') ?? fail(404, '공고를 찾을 수 없습니다.');
      if (a.status === 'RECRUITING' && a.weightStatus === 'CANDIDATE') {
        // 가중치 재확인 — 공고는 계속 게시. 승인 = 가산 항목 확정, 반려 = 가산 신청 반려(1.0)
        if (input.approve) {
          a.weightFlags = { ...input.flags };
          a.weight = weightOf(a.weightFlags);
          a.weightStatus = a.weight > 1 ? 'CONFIRMED' : 'NONE';
          a.reviewReason = null;
        } else {
          if (!(input.reason ?? '').trim()) fail(400, '반려 사유를 입력해 주세요.');
          a.weightFlags = { difficulty: false, shortage: false, vulnerable: false };
          a.weight = 1;
          a.weightStatus = 'NONE';
          a.reviewReason = `[가중치 신청 반려] ${input.reason!.trim()}`;
        }
        a.reviewedAt = now();
        a.updatedAt = now();
        save();
        return a;
      }
      if (a.status !== 'PENDING') fail(400, '승인 대기 중인 공고만 처리할 수 있습니다.');
      if (input.approve) {
        const f: WeightFlags = { ...input.flags };
        a.weightFlags = f;
        a.weight = weightOf(f);
        a.weightStatus = a.weight > 1 ? 'CONFIRMED' : 'NONE';
        a.reviewReason = null;
        a.status = daysUntil(a.recruitEndDate) < 0 ? 'CLOSED' : 'RECRUITING';
      } else {
        if (!(input.reason ?? '').trim()) fail(400, '반려 사유를 입력해 주세요.');
        a.reviewReason = input.reason!.trim();
        a.status = 'REJECTED';
      }
      a.reviewedAt = now();
      a.updatedAt = now();
      save();
      return a;
    },
    async externalRecords(status) {
      await wait();
      const { d } = await requireAdmin();
      const st = status === 'PENDING' ? 'EXTERNAL_PENDING' : status;
      return d.participations
        .filter((p) => p.source === '1365' && (!st || p.status === st))
        .sort((a, b) => (status === 'PENDING' ? a.submittedAt.localeCompare(b.submittedAt) : b.submittedAt.localeCompare(a.submittedAt)));
    },
    async reviewRecord(id, input) {
      await wait();
      const { d } = await requireAdmin();
      const p = d.participations.find((x) => x.id === id) ?? fail(404, '기록을 찾을 수 없습니다.');
      if (p.source !== '1365') fail(400, '1365 확인서 기록만 여기서 처리합니다.');
      if (p.status !== 'EXTERNAL_PENDING') fail(400, '검증 대기 중인 기록만 처리할 수 있습니다.');
      if (!input.approve && !(input.reason ?? '').trim()) fail(400, '반려 사유를 입력해 주세요.');
      const place = (input.place ?? '').trim(), org = (input.org ?? '').trim();
      if (input.approve && !(place && org)) fail(400, '활동 장소 · 확인 기관을 모두 입력해 주세요.');
      if (input.approve) {
        // 관리자가 고친 청년 제출 정보 (서버 admin.py _apply_record_edits 와 같은 규칙). 목업은 수요처를 따로 두지 않고 확인 기관으로 표시
        const title = (input.title ?? p.activityTitle).trim();
        if (!title || !(input.orgName ?? p.orgName).trim()) fail(400, '봉사 제목과 수요처(기관명)를 입력해 주세요.');
        const category = input.category ?? p.category;
        const date = input.date ?? p.date, startTime = input.startTime ?? p.startTime, endTime = input.endTime ?? p.endTime;
        if (date > today()) fail(400, '미래 날짜의 기록은 승인할 수 없습니다.');
        const hours = hoursBetween(startTime, endTime);
        if (hours <= 0 || hours > 12) fail(400, '활동 시간은 0.5~12시간이어야 합니다.');
        const dup = d.participations.some(
          (x) => x.id !== p.id && x.userId === p.userId && x.source === '1365' && x.status !== 'REJECTED' && x.date === date && x.activityTitle === title,
        );
        if (dup) fail(409, '같은 날짜에 같은 봉사 제목의 확인서 기록이 이미 있습니다.');
        const rate = category !== p.category ? rateOf(category) : p.rateSnapshot;
        Object.assign(p, {
          activityTitle: title, category, date, startTime, endTime, hours, rateSnapshot: rate, weightSnapshot: 1, valueKrw: socialValue(hours, rate, 1),
          verifiedWork: null, verifiedPlace: place, verifiedOrg: org, orgName: org, place,
        });
      }
      decide(p, input.approve, input.reason);
      save();
      return p;
    },
    async certificate() {
      await wait(60);
      await requireAdmin();
      return null; // 목업은 파일명만 보관
    },
    async updateYouth(userId, input) {
      await wait();
      const { d } = await requireAdmin();
      const user = d.users.find((u) => u.id === userId && u.accountStatus !== 'WITHDRAWN') ?? fail(404, '청년 회원을 찾을 수 없습니다.');
      const email = input.email.trim().toLowerCase();
      if (!input.name.trim()) fail(400, '이름을 입력해 주세요.');
      if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, '이메일 형식을 확인해 주세요.');
      if (emailUsedByOther(d, email, 'YOUTH', user.id)) fail(409, '이미 다른 회원이 쓰는 이메일입니다.');
      await updateCredential(d, 'YOUTH', user.id, email, input.newPassword);
      Object.assign(user, { name: input.name.trim(), email, school: input.school.trim(), residenceRegion: input.residenceRegion, residenceCity: input.residenceCity.trim(), updatedAt: now() });
      d.participations.filter((p) => p.userId === user.id).forEach((p) => (p.userName = user.name));
      save();
      return user;
    },
    async updateMember(memberId, input) {
      await wait();
      const { d } = await requireAdmin();
      const m = d.org_members.find((x) => x.id === memberId && x.accountStatus !== 'WITHDRAWN') ?? fail(404, '직원을 찾을 수 없습니다.');
      const email = input.email.trim().toLowerCase();
      if (!input.name.trim()) fail(400, '이름을 입력해 주세요.');
      if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, '이메일 형식을 확인해 주세요.');
      if (emailUsedByOther(d, email, 'ORG', m.id)) fail(409, '이미 다른 회원이 쓰는 이메일입니다.');
      await updateCredential(d, 'ORG', m.id, email, input.newPassword);
      Object.assign(m, { name: input.name.trim(), email, phone: input.phone.trim(), department: input.department.trim(), position: input.position.trim(), role: input.role });
      save();
      return m;
    },
    async deleteUser(userId) {
      await wait();
      const { d } = await requireAdmin();
      const user = d.users.find((u) => u.id === userId && u.accountStatus !== 'WITHDRAWN');
      const member = d.org_members.find((m) => m.userId === userId && m.accountStatus !== 'WITHDRAWN');
      if (user) anonymize(d, 'YOUTH', user.id);
      else if (member) anonymize(d, 'ORG', member.id);
      else fail(404, '회원을 찾을 수 없습니다.');
      save();
    },
    async createNotice(input) {
      await wait();
      const { d } = await requireAdmin();
      if (!input.title.trim()) fail(400, '제목을 입력해 주세요.');
      const n = { ...input, id: nextId(d, 'n'), title: input.title.trim(), body: input.body.trim() };
      d.notices.push(n);
      save();
      return n;
    },
    async updateNotice(id, input) {
      await wait();
      const { d } = await requireAdmin();
      const n = d.notices.find((x) => x.id === id) ?? fail(404, '공지사항을 찾을 수 없습니다.');
      if (!input.title.trim()) fail(400, '제목을 입력해 주세요.');
      Object.assign(n, { ...input, title: input.title.trim(), body: input.body.trim() });
      save();
      return n;
    },
    async deleteNotice(id) {
      await wait();
      const { d } = await requireAdmin();
      d.notices = d.notices.filter((x) => x.id !== id);
      save();
    },
    async createFaq(input) {
      await wait();
      const { d } = await requireAdmin();
      if (!input.q.trim()) fail(400, '질문을 입력해 주세요.');
      const f = { ...input, id: nextId(d, 'f'), q: input.q.trim(), a: input.a.trim() };
      d.faqs.push(f);
      save();
      return f;
    },
    async updateFaq(id, input) {
      await wait();
      const { d } = await requireAdmin();
      const f = d.faqs.find((x) => x.id === id) ?? fail(404, '질문을 찾을 수 없습니다.');
      if (!input.q.trim()) fail(400, '질문을 입력해 주세요.');
      Object.assign(f, { ...input, q: input.q.trim(), a: input.a.trim() });
      save();
      return f;
    },
    async deleteFaq(id) {
      await wait();
      const { d } = await requireAdmin();
      d.faqs = d.faqs.filter((x) => x.id !== id);
      save();
    },
  },
};
