import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { errorMessage } from '../lib/useAsync';
import { Icon } from '../components/Icon';
import { ResidenceFields } from '../components/ResidenceFields';

const pwRule = (pw: string) => pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
const EMAIL = /^\S+@\S+\.\S+$/;

function Field({ id, label, req, help, children, wide }: { id: string; label: string; req?: boolean; help?: string; children: ReactNode; wide?: boolean }) {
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

/* 청년 가입 → users(이메일·비밀번호·이름) + user_profiles(학교·현재 거주 지역·마케팅 동의) */
function YouthForm() {
  const { signupYouth } = useAuth();
  const navigate = useNavigate();
  const notify = useToast();
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '', school: '', residenceRegion: '', residenceCity: '', agree: false, marketing: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string; checked?: boolean; type?: string } }) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!f.name.trim()) return setError('이름을 입력해 주세요.');
    if (!EMAIL.test(f.email)) return setError('이메일 형식을 확인해 주세요.');
    if (!pwRule(f.password)) return setError('비밀번호는 영문과 숫자를 포함해 8자 이상이어야 합니다.');
    if (f.password !== f.confirm) return setError('비밀번호 확인이 일치하지 않습니다.');
    if (!f.residenceRegion || !f.residenceCity.trim()) return setError('현재 거주 지역(시·도와 시·군·구)을 입력해 주세요.');
    if (!f.agree) return setError('이용약관 및 개인정보 수집·이용에 동의해 주세요.');
    setBusy(true);
    try {
      await signupYouth({
        email: f.email,
        password: f.password,
        name: f.name,
        profile: { school: f.school, residenceRegion: f.residenceRegion, residenceCity: f.residenceCity, marketingConsent: f.marketing },
      });
      notify('가입을 환영합니다. 관심 있는 활동을 찾아보세요.');
      navigate('/me');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-grid" onSubmit={submit} noValidate>
      <h2 className="wide text-lg font-bold">계정 정보</h2>
      <Field id="s-name" label="이름" req>
        <input id="s-name" value={f.name} onChange={set('name')} autoComplete="name" maxLength={100} />
      </Field>
      <Field id="s-email" label="이메일 (로그인 ID)" req>
        <input id="s-email" type="email" value={f.email} onChange={set('email')} autoComplete="email" maxLength={255} />
      </Field>
      <Field id="s-pw" label="비밀번호" req help="영문·숫자 포함 8자 이상">
        <input id="s-pw" type="password" value={f.password} onChange={set('password')} autoComplete="new-password" />
      </Field>
      <Field id="s-pw2" label="비밀번호 확인" req>
        <input id="s-pw2" type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" />
      </Field>

      <h2 className="wide mt-4 text-lg font-bold">회원 정보</h2>
      <ResidenceFields idPrefix="s-home" region={f.residenceRegion} city={f.residenceCity} onChange={(p) => setF({ ...f, ...p })} req />
      <Field id="s-school" label="학교 · 전공" help="선택 입력 · 봉사 이력서에 표시됩니다" wide>
        <input id="s-school" value={f.school} onChange={set('school')} placeholder="예) 한국대학교 사회복지학과" maxLength={200} />
      </Field>
      <div className="wide flex flex-col gap-3 rounded-lg bg-surface p-5">
        <label className="check">
          <input type="checkbox" checked={f.agree} onChange={set('agree')} />
          <span><strong>[필수]</strong> 이용약관 및 개인정보 수집·이용(이메일·이름·거주 지역·학교)에 동의합니다.</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={f.marketing} onChange={set('marketing')} />
          [선택] 새 활동 소식을 이메일로 받겠습니다.
        </label>
      </div>
      {error && <p className="form-error wide" role="alert">{error}</p>}
      <button className="button primary wide" style={{ minHeight: 56 }} disabled={busy}>
        {busy ? '가입 중…' : '청년 회원가입'}
      </button>
    </form>
  );
}

/*
 * 기관 직원 가입 → users + org_members (기관 정보는 관리자가 미리 등록)
 *   「확인」 버튼으로 키가 맞는 기관인지 확인해야 가입 가능 (키를 고치면 다시 확인)
 *   기관 소개   : 기관에 소개가 아직 없으면(첫 직원) 가입할 때 입력 — 필수
 *   기관 코드 키 : 기관이 GreenStep 에 연락 → 관리자가 기관 정보를 등록하며 발급. 키 1개 = 기관 1곳, 직원 여러 명
 *   직원 정보   : 이름 · 이메일(로그인 ID) · 비밀번호 · 연락처 · 부서 · 직책
 */
function OrgForm() {
  const { signupOrg } = useAuth();
  const navigate = useNavigate();
  const notify = useToast();
  const [f, setF] = useState({ orgKey: '', name: '', email: '', password: '', confirm: '', phone: '', department: '', position: '', intro: '', agree: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string; checked?: boolean; type?: string } }) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  // 「확인」 버튼 결과 — 키를 고치면 다시 확인
  const [keyCheck, setKeyCheck] = useState<{ ok: boolean; text: string; orgName?: string; needsIntro?: boolean } | null>(null);
  const [checking, setChecking] = useState(false);

  const checkKey = async () => {
    if (!f.orgKey.trim()) return setKeyCheck({ ok: false, text: '기관 코드 키를 입력해 주세요.' });
    setChecking(true);
    try {
      const { orgName, needsIntro } = await api.auth.checkOrgKey(f.orgKey);
      setKeyCheck({ ok: true, text: ' 확인되었습니다.', orgName, needsIntro });
    } catch (err) {
      const status = (err as { status?: number }).status;
      setKeyCheck({ ok: false, text: status === 404 || status === 400 || status === 422 ? '코드가 잘못되었거나 없는 코드입니다.' : errorMessage(err) });
    } finally {
      setChecking(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!f.orgKey.trim()) return setError('GreenStep 관리자에게 발급받은 기관 코드 키를 입력해 주세요.');
    if (!keyCheck?.ok) return setError('기관 코드 키 오른쪽의 「확인」 버튼으로 기관을 확인해 주세요. 확인된 키로만 가입할 수 있습니다.');
    if (keyCheck.needsIntro && !f.intro.trim()) return setError('기관 소개를 입력해 주세요.');
    if (!f.name.trim()) return setError('이름을 입력해 주세요.');
    if (!EMAIL.test(f.email)) return setError('이메일 형식을 확인해 주세요.');
    if (!pwRule(f.password)) return setError('비밀번호는 영문과 숫자를 포함해 8자 이상이어야 합니다.');
    if (f.password !== f.confirm) return setError('비밀번호 확인이 일치하지 않습니다.');
    if (f.phone.replace(/\D/g, '').length < 9) return setError('연락처를 확인해 주세요. (예: 010-1234-5678)');
    if (!f.agree) return setError('이용약관 및 개인정보 수집·이용에 동의해 주세요.');
    setBusy(true);
    try {
      const s = await signupOrg({
        orgKey: f.orgKey,
        intro: keyCheck.needsIntro ? f.intro : undefined,
        manager: { name: f.name, email: f.email, password: f.password, phone: f.phone, department: f.department, position: f.position },
      });
      notify(`${s.org?.name} 직원으로 가입했습니다.`);
      navigate('/org');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-grid" onSubmit={submit} noValidate>
      <h2 className="wide text-lg font-bold">기관 코드 키</h2>
      <Field id="o-key" label="기관 코드 키" req wide help="GreenStep 관리자가 기관을 등록하며 발급한 키입니다. 같은 기관 직원은 같은 키로 가입합니다.">
        <input
          id="o-key"
          value={f.orgKey}
          onChange={(e) => {
            set('orgKey')(e);
            setKeyCheck(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              checkKey();
            }
          }}
          placeholder="예) GS-XXXX-XXXX"
          maxLength={20}
          autoComplete="off"
          spellCheck={false}
          style={{ textTransform: 'uppercase' }}
        />
        <div className="mt-2 flex items-start justify-between gap-3">
          <p className="text-[15px]" role="status" aria-live="polite">
            {keyCheck?.ok && (
              <span className="font-bold text-green">
                {keyCheck.orgName}
                {keyCheck.text}
              </span>
            )}
            {keyCheck && !keyCheck.ok && <span className="font-bold text-danger">{keyCheck.text}</span>}
          </p>
          <button type="button" className="button small" onClick={checkKey} disabled={checking}>
            {checking ? '확인 중…' : '확인'}
          </button>
        </div>
      </Field>
      {api.mode === 'mock' && (
        <div className="alert info wide">
          <Icon name="info" small />
          <p className="flex-1 text-[14px]">
            데모 기관 코드 키: <strong>GS-DEMO-0001</strong>(성남 이웃돌봄복지관) · <strong>GS-DEMO-0002</strong>(마포 청년배움센터) · <strong>GS-DEMO-0003</strong>(우리동네 환경모임)
          </p>
        </div>
      )}

      {keyCheck?.ok && keyCheck.needsIntro && (
        <>
          <h2 className="wide mt-4 text-lg font-bold">기관 소개</h2>
          <Field id="o-intro" label="기관 소개" req wide help="이 기관의 첫 가입 직원이 입력합니다. ESG 경영 보고서 표지에 쓰이며, 가입 후 기관 마이페이지에서 고칠 수 있습니다.">
            <textarea id="o-intro" rows={4} value={f.intro} onChange={set('intro')} maxLength={1000} placeholder="예) 지역 아동과 어르신을 위한 돌봄·교육 프로그램을 운영하는 종합사회복지관입니다." />
          </Field>
        </>
      )}
      {keyCheck?.ok && !keyCheck.needsIntro && (
        <p className="wide text-[14px] text-muted">기관 소개는 이미 등록되어 있습니다. 가입 후 기관 마이페이지에서 고칠 수 있습니다.</p>
      )}

      <h2 className="wide mt-4 text-lg font-bold">직원 정보</h2>
      <Field id="o-mgr" label="이름" req>
        <input id="o-mgr" value={f.name} onChange={set('name')} autoComplete="name" maxLength={100} />
      </Field>
      <Field id="o-phone" label="연락처" req help="기관 업무 연락용 (관리자에게만 보입니다)">
        <input id="o-phone" value={f.phone} onChange={set('phone')} placeholder="010-1234-5678" inputMode="tel" maxLength={20} />
      </Field>
      <Field id="o-dept" label="부서">
        <input id="o-dept" value={f.department} onChange={set('department')} placeholder="예) 지역복지팀" maxLength={100} />
      </Field>
      <Field id="o-pos" label="직책">
        <input id="o-pos" value={f.position} onChange={set('position')} placeholder="예) 사회복지사" maxLength={100} />
      </Field>

      <h2 className="wide mt-4 text-lg font-bold">계정 정보</h2>
      <Field id="o-email" label="이메일 (로그인 ID)" req wide>
        <input id="o-email" type="email" value={f.email} onChange={set('email')} autoComplete="email" maxLength={255} />
      </Field>
      <Field id="o-pw" label="비밀번호" req help="영문·숫자 포함 8자 이상">
        <input id="o-pw" type="password" value={f.password} onChange={set('password')} autoComplete="new-password" />
      </Field>
      <Field id="o-pw2" label="비밀번호 확인" req>
        <input id="o-pw2" type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" />
      </Field>
      <div className="wide rounded-lg bg-surface p-5">
        <label className="check">
          <input type="checkbox" checked={f.agree} onChange={set('agree')} />
          <span><strong>[필수]</strong> 이용약관 및 개인정보 수집·이용(이메일·이름·연락처·부서·직책)에 동의합니다.</span>
        </label>
      </div>
      {error && <p className="form-error wide" role="alert">{error}</p>}
      <button className="button primary wide" style={{ minHeight: 56 }} disabled={busy || !keyCheck?.ok} title={keyCheck?.ok ? undefined : '기관 코드 키를 먼저 확인해 주세요'}>
        {busy ? '가입 중…' : keyCheck?.ok ? '기관 직원 가입' : '기관 코드 키를 확인하면 가입할 수 있습니다'}
      </button>
    </form>
  );
}

/**
 * 회원가입 화면. 청년(/signup)과 기관(/org/signup)을 서로 다른 페이지로 나눕니다 (전환 탭 없음).
 * 기관 회원가입 페이지에서는 헤더의 상단 메뉴를 숨깁니다 (Layout 참고).
 */
export default function Signup({ type }: { type: 'youth' | 'org' }) {
  const [params] = useSearchParams();
  // 예전 주소(/signup?type=org)로 들어오면 기관 회원가입 페이지로 보냄
  if (type === 'youth' && params.get('type') === 'org') return <Navigate to="/org/signup" replace />;
  const org = type === 'org';
  return (
    <div className="bg-hero py-16">
      <div className="container">
        <div className="mx-auto max-w-[760px] rounded-lg border border-line bg-white p-10">
          <p className="inline-flex items-center gap-2 text-[14px] font-bold text-hover">
            <Icon name={org ? 'building' : 'user'} small />
            {org ? 'Green기관 · 기관 회원' : 'Green청년 · 개인 회원'}
          </p>
          <h1 className="mt-2 text-[28px] font-bold">{org ? '기관 회원가입' : '청년 회원가입'}</h1>
          <p className="mt-1 mb-8 text-muted">
            {org ? '기관 등록은 GreenStep에 먼저 문의해 주세요. 관리자가 기관 정보를 등록하고 기관 코드 키를 발급하면, 직원은 그 키와 본인 정보로 가입합니다.' : '활동을 신청하고 승인된 기록으로 봉사 이력서를 발급받으세요.'}
          </p>
          {org ? <OrgForm /> : <YouthForm />}
          <p className="mt-6 text-center text-[15px] text-muted">
            이미 회원이신가요?{' '}
            <Link className="font-bold text-hover hover:underline" to={org ? '/org/login' : '/login'}>
              로그인
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
