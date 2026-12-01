import { useState, type FormEvent, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../api';
import type { AdminMemberInput, AdminYouthInput, FaqInput, NoticeInput } from '../../api/types';
import { TARGET_FIELDS, type Faq, type Role } from '../../data/types';
import { PopupShell } from '../../components/PopupShell';
import { ErrorBox, Loading } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { closePopup, notifyOpener, openPopup, type SavedTarget } from '../../lib/popup';
import { today } from '../../lib/format';

/**
 * 입력 창 — 예전 화면 위 모달(Dialog)을 진짜 브라우저 창으로 옮긴 것.
 * 저장하면 연 창에 알리고(greenstep:saved) 이 창은 닫습니다. 연 창은 목록·세션을 새로 불러옵니다.
 */

const FORM_SIZE = { width: 620, height: 720 };

/** 연 창 쪽에서 쓰는 열기 함수 */
export const openForm = {
  profile: () => openPopup('/popup/me/profile', 'greenstep-profile', FORM_SIZE),
  withdraw: () => openPopup('/popup/me/withdraw', 'greenstep-withdraw', { width: 560, height: 600 }),
  youth: (userId: string) => openPopup(`/popup/admin/youth/${userId}/edit`, `greenstep-youth-${userId}`, FORM_SIZE),
  member: (orgId: string, memberId: string) => openPopup(`/popup/admin/member/${orgId}/${memberId}`, `greenstep-member-${memberId}`, { width: 620, height: 820 }),
  notice: (id?: string) => openPopup(`/popup/admin/notice/${id ?? 'new'}`, `greenstep-notice-${id ?? 'new'}`, { width: 720, height: 760 }),
  faq: (id?: string) => openPopup(`/popup/admin/faq/${id ?? 'new'}`, `greenstep-faq-${id ?? 'new'}`, { width: 720, height: 720 }),
};

const ROLE_TEXT: Record<Role, string> = { YOUTH: '청년 회원', ORG: '기관 회원', ADMIN: '관리자' };

/** 역할 확인 — 그 역할로 로그인한 창에서만 */
function Only({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { session, ready } = useAuth();
  if (!ready) return <Loading />;
  if (!session || !roles.includes(session.role)) return <ErrorBox message={`${roles.map((r) => ROLE_TEXT[r]).join(' · ')}으로 로그인한 창에서 다시 열어 주세요.`} />;
  return <>{children}</>;
}

/** 저장 공통 — 성공하면 연 창에 알리고 닫기 */
function useSave(target: SavedTarget, fallback: string) {
  const notify = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, message: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      notifyOpener({ type: 'greenstep:saved', target, message });
      closePopup(fallback);
    } catch (e) {
      notify(errorMessage(e));
      setBusy(false);
    }
  };
  return { busy, run };
}

function Actions({ form, busy, label = '저장', danger }: { form: string; busy: boolean; label?: string; danger?: boolean }) {
  return (
    <>
      <button className="button" onClick={() => closePopup()}>취소</button>
      <button className={`button ${danger ? 'danger' : 'primary'}`} form={form} disabled={busy}>{label}</button>
    </>
  );
}

/* ───────── 청년 회원정보 수정 (/popup/me/profile) ───────── */

function ProfileBody() {
  const { session } = useAuth();
  const user = session!.user!;
  const [form, setForm] = useState({ name: user.name, school: user.school, targetField: user.targetField });
  const { busy, run } = useSave('profile', '/me');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    // users.name + user_profiles
    run(() => api.me.update({ name: form.name, profile: { school: form.school, targetField: form.targetField, marketingConsent: user.marketingConsent } }), '프로필을 저장했습니다.');
  };
  return (
    <form id="profile-form" className="flex flex-col gap-4" onSubmit={submit}>
      <div className="field">
        <label htmlFor="p-name">이름</label>
        <input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
      </div>
      <div className="field">
        <label htmlFor="p-school">학교 · 전공</label>
        <input id="p-school" value={form.school} onChange={(e) => setForm({ ...form, school: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="p-target">희망 분야</label>
        <select id="p-target" value={form.targetField} onChange={(e) => setForm({ ...form, targetField: e.target.value })}>
          {TARGET_FIELDS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
      <button type="submit" hidden disabled={busy} />
    </form>
  );
}

export function ProfileWindow() {
  return (
    <PopupShell title="회원정보 수정" actions={<Actions form="profile-form" busy={false} />}>
      <Only roles={['YOUTH']}>
        <ProfileBody />
      </Only>
    </PopupShell>
  );
}

/* ───────── 회원 탈퇴 (/popup/me/withdraw) — 청년 · 기관 직원 ───────── */

function WithdrawBody({ onBusy }: { onBusy: (b: boolean) => void }) {
  const { withdraw } = useAuth();
  const [pw, setPw] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!agree) return setError('안내 내용을 확인하고 동의해 주세요.');
    if (!pw) return setError('비밀번호를 입력해 주세요.');
    onBusy(true);
    try {
      await withdraw(pw);
      notifyOpener({ type: 'greenstep:withdrawn' });
      closePopup('/');
    } catch (err) {
      setError(errorMessage(err));
      onBusy(false);
    }
  };
  return (
    <form id="withdraw-form" className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <p className="text-body">탈퇴하면 되돌릴 수 없습니다. 본인 확인을 위해 비밀번호를 입력해 주세요.</p>
      <div className="field">
        <label htmlFor="wd-pw">비밀번호</label>
        <input id="wd-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      </div>
      <label className="check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        안내 내용을 확인했으며 탈퇴에 동의합니다.
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}

export function WithdrawWindow() {
  const [busy, setBusy] = useState(false);
  return (
    <PopupShell title="회원 탈퇴" actions={<Actions form="withdraw-form" busy={busy} label="탈퇴하기" danger />}>
      <Only roles={['YOUTH', 'ORG']}>
        <WithdrawBody onBusy={setBusy} />
      </Only>
    </PopupShell>
  );
}

/* ───────── 관리자 · 청년 회원 정보 수정 (/popup/admin/youth/:id/edit) ───────── */

function YouthEditBody({ id }: { id: string }) {
  const detail = useAsync(() => api.admin.youth(id), [id]);
  const [f, setF] = useState<AdminYouthInput | null>(null);
  const { busy, run } = useSave('youth', `/admin/youth/${id}`);
  if (detail.loading) return <Loading />;
  if (detail.error || !detail.data) return <ErrorBox message={detail.error ?? '회원을 찾을 수 없습니다.'} onRetry={detail.reload} />;
  const u = detail.data.user;
  const v = f ?? { name: u.name, email: u.email, school: u.school, targetField: u.targetField, newPassword: '' };
  const set = (patch: Partial<AdminYouthInput>) => setF({ ...v, ...patch });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => api.admin.updateYouth(u.id, { ...v, newPassword: v.newPassword || undefined }), v.newPassword ? '회원 정보와 비밀번호를 변경했습니다.' : '회원 정보를 수정했습니다.');
  };
  return (
    <form id="youth-form" className="flex flex-col gap-4" onSubmit={submit}>
      <div className="field">
        <label htmlFor="ay-name">이름</label>
        <input id="ay-name" maxLength={100} value={v.name} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="ay-email">이메일 (로그인 ID)</label>
        <input id="ay-email" type="email" maxLength={255} value={v.email} onChange={(e) => set({ email: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="ay-school">학교 · 전공</label>
        <input id="ay-school" maxLength={200} value={v.school} onChange={(e) => set({ school: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="ay-target">희망 분야</label>
        <select id="ay-target" value={v.targetField} onChange={(e) => set({ targetField: e.target.value })}>
          <option value="">선택 안 함</option>
          {TARGET_FIELDS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="ay-pw">새 비밀번호 (바꿀 때만)</label>
        <input id="ay-pw" type="password" autoComplete="new-password" value={v.newPassword ?? ''} onChange={(e) => set({ newPassword: e.target.value })} />
        <p className="help">영문·숫자 포함 8자 이상. 비워 두면 그대로입니다.</p>
      </div>
      <button type="submit" hidden disabled={busy} />
    </form>
  );
}

export function AdminYouthEditWindow() {
  const { id = '' } = useParams();
  return (
    <PopupShell title="청년 회원 정보 수정" actions={<Actions form="youth-form" busy={false} />}>
      <Only roles={['ADMIN']}>
        <YouthEditBody id={id} />
      </Only>
    </PopupShell>
  );
}

/* ───────── 관리자 · 기관 직원 정보 수정 (/popup/admin/member/:orgId/:memberId) ───────── */

function MemberEditBody({ orgId, memberId }: { orgId: string; memberId: string }) {
  const detail = useAsync(() => api.admin.org(orgId), [orgId]);
  const [f, setF] = useState<AdminMemberInput | null>(null);
  const { busy, run } = useSave('member', `/admin/orgs/${orgId}`);
  if (detail.loading) return <Loading />;
  if (detail.error || !detail.data) return <ErrorBox message={detail.error ?? '기관을 찾을 수 없습니다.'} onRetry={detail.reload} />;
  const m = detail.data.members.find((x) => x.id === memberId);
  if (!m) return <ErrorBox message="직원을 찾을 수 없습니다." />;
  const v = f ?? { name: m.name, email: m.email, phone: m.phone ?? '', department: m.department ?? '', position: m.position ?? '', role: m.role, newPassword: '' };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => api.admin.updateMember(m.id, { ...v, newPassword: v.newPassword || undefined }), '직원 정보를 수정했습니다.');
  };
  return (
    <form id="member-form" className="flex flex-col gap-4" onSubmit={submit}>
      <p className="text-[14px] text-muted">{detail.data.org.name}</p>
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
          <input id={`am-${k}`} type={type} value={String(v[k] ?? '')} onChange={(e) => setF({ ...v, [k]: e.target.value })} />
        </div>
      ))}
      <div className="field">
        <label htmlFor="am-role">역할</label>
        <select id="am-role" value={v.role} onChange={(e) => setF({ ...v, role: e.target.value as AdminMemberInput['role'] })}>
          <option value="OWNER">기관 관리자</option>
          <option value="MANAGER">담당자</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="am-pw">새 비밀번호 (바꿀 때만)</label>
        <input id="am-pw" type="password" autoComplete="new-password" value={v.newPassword ?? ''} onChange={(e) => setF({ ...v, newPassword: e.target.value })} />
        <p className="help">영문·숫자 포함 8자 이상. 비워 두면 그대로입니다.</p>
      </div>
      <button type="submit" hidden disabled={busy} />
    </form>
  );
}

export function AdminMemberEditWindow() {
  const { orgId = '', memberId = '' } = useParams();
  return (
    <PopupShell title="기관 직원 정보 수정" actions={<Actions form="member-form" busy={false} />}>
      <Only roles={['ADMIN']}>
        <MemberEditBody orgId={orgId} memberId={memberId} />
      </Only>
    </PopupShell>
  );
}

/* ───────── 관리자 · 공지사항 등록/수정 (/popup/admin/notice/:id, 새 글은 new) ───────── */

function NoticeBody({ id }: { id: string | null }) {
  const notify = useToast();
  const list = useAsync(() => api.support.notices(), []);
  const [f, setF] = useState<NoticeInput | null>(null);
  const { busy, run } = useSave('notice', '/admin/support');
  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  const n = id ? list.data?.find((x) => x.id === id) : null;
  if (id && !n) return <ErrorBox message="공지사항을 찾을 수 없습니다. 이미 삭제했을 수 있습니다." />;
  const v = f ?? (n ? { title: n.title, body: n.body, date: n.date, pinned: n.pinned } : { title: '', body: '', date: today(), pinned: false });
  const set = (patch: Partial<NoticeInput>) => setF({ ...v, ...patch });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!v.title.trim()) return notify('제목을 입력해 주세요.');
    run(() => (id ? api.admin.updateNotice(id, v) : api.admin.createNotice(v)), id ? '공지사항을 수정했습니다.' : '공지사항을 등록했습니다.');
  };
  return (
    <form id="notice-form" className="flex flex-col gap-4" onSubmit={submit}>
      <div className="field">
        <label htmlFor="nt-title">제목<span className="req">*</span></label>
        <input id="nt-title" maxLength={200} value={v.title} onChange={(e) => set({ title: e.target.value })} autoFocus />
      </div>
      <div className="field">
        <label htmlFor="nt-body">내용</label>
        <textarea id="nt-body" rows={10} maxLength={5000} value={v.body} onChange={(e) => set({ body: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 items-end gap-3">
        <div className="field">
          <label htmlFor="nt-date">게시일</label>
          <input id="nt-date" type="date" value={v.date} onChange={(e) => set({ date: e.target.value })} />
        </div>
        <label className="check">
          <input type="checkbox" checked={v.pinned} onChange={(e) => set({ pinned: e.target.checked })} />
          상단 고정 (「공지」 표시)
        </label>
      </div>
      <button type="submit" hidden disabled={busy} />
    </form>
  );
}

export function NoticeWindow() {
  const { id = 'new' } = useParams();
  const isNew = id === 'new';
  return (
    <PopupShell title={isNew ? '공지사항 등록' : '공지사항 수정'} actions={<Actions form="notice-form" busy={false} />}>
      <Only roles={['ADMIN']}>
        <NoticeBody id={isNew ? null : id} />
      </Only>
    </PopupShell>
  );
}

/* ───────── 관리자 · 자주 묻는 질문 등록/수정 (/popup/admin/faq/:id) ───────── */

const FAQ_CATS: Faq['category'][] = ['청년', '기관', '사회적 가치', '기타'];

function FaqBody({ id }: { id: string | null }) {
  const notify = useToast();
  const list = useAsync(() => api.support.faqs(), []);
  const [f, setF] = useState<FaqInput | null>(null);
  const { busy, run } = useSave('faq', '/admin/support?tab=faq');
  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  const q = id ? list.data?.find((x) => x.id === id) : null;
  if (id && !q) return <ErrorBox message="질문을 찾을 수 없습니다. 이미 삭제했을 수 있습니다." />;
  const nextOrder = Math.max(0, ...(list.data ?? []).map((x) => x.sortOrder ?? 0)) + 1;
  const v = f ?? (q ? { category: q.category, q: q.q, a: q.a, sortOrder: q.sortOrder ?? 0 } : { category: '청년' as Faq['category'], q: '', a: '', sortOrder: nextOrder });
  const set = (patch: Partial<FaqInput>) => setF({ ...v, ...patch });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!v.q.trim()) return notify('질문을 입력해 주세요.');
    run(() => (id ? api.admin.updateFaq(id, v) : api.admin.createFaq(v)), id ? '질문을 수정했습니다.' : '질문을 등록했습니다.');
  };
  return (
    <form id="faq-form" className="flex flex-col gap-4" onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <div className="field">
          <label htmlFor="fq-cat">분류</label>
          <select id="fq-cat" value={v.category} onChange={(e) => set({ category: e.target.value as Faq['category'] })}>
            {FAQ_CATS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="fq-order">순서</label>
          <input id="fq-order" type="number" min={0} max={9999} value={v.sortOrder ?? 0} onChange={(e) => set({ sortOrder: Number(e.target.value) })} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="fq-q">질문<span className="req">*</span></label>
        <input id="fq-q" maxLength={300} value={v.q} onChange={(e) => set({ q: e.target.value })} autoFocus />
      </div>
      <div className="field">
        <label htmlFor="fq-a">답변</label>
        <textarea id="fq-a" rows={8} maxLength={3000} value={v.a} onChange={(e) => set({ a: e.target.value })} />
      </div>
      <button type="submit" hidden disabled={busy} />
    </form>
  );
}

export function FaqWindow() {
  const { id = 'new' } = useParams();
  const isNew = id === 'new';
  return (
    <PopupShell title={isNew ? '질문 등록' : '질문 수정'} actions={<Actions form="faq-form" busy={false} />}>
      <Only roles={['ADMIN']}>
        <FaqBody id={isNew ? null : id} />
      </Only>
    </PopupShell>
  );
}
