import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { errorMessage } from '../lib/useAsync';
import { Dialog } from './Dialog';

const pwRule = (pw: string) => pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);

/** 마이페이지 공통 — 비밀번호 변경 + 회원 탈퇴 (청년 · 기관 직원) */
export function AccountSecurity({ withdrawNote }: { withdrawNote: string }) {
  const notify = useToast();
  const navigate = useNavigate();
  const { withdraw } = useAuth();
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirmPw, setConfirmPw] = useState('');
  const [agree, setAgree] = useState(false);
  const [wdError, setWdError] = useState('');

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError('');
    if (!pw.current) return setPwError('현재 비밀번호를 입력해 주세요.');
    if (!pwRule(pw.next)) return setPwError('새 비밀번호는 영문과 숫자를 포함해 8자 이상이어야 합니다.');
    if (pw.next !== pw.confirm) return setPwError('새 비밀번호 확인이 일치하지 않습니다.');
    setBusy(true);
    try {
      await api.auth.changePassword(pw.current, pw.next);
      setPw({ current: '', next: '', confirm: '' });
      notify('비밀번호를 변경했습니다.');
    } catch (err) {
      setPwError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const doWithdraw = async () => {
    setWdError('');
    if (!agree) return setWdError('안내 내용을 확인하고 동의해 주세요.');
    if (!confirmPw) return setWdError('비밀번호를 입력해 주세요.');
    setBusy(true);
    try {
      await withdraw(confirmPw);
      setOpen(false);
      notify('회원 탈퇴가 완료되었습니다. 그동안 GreenStep을 이용해 주셔서 감사합니다.');
      navigate('/', { replace: true });
    } catch (err) {
      setWdError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
      <section className="panel">
        <div className="panel-title">
          <h2>비밀번호 변경</h2>
        </div>
        <form className="flex flex-col gap-4" onSubmit={changePassword} noValidate>
          <div className="field">
            <label htmlFor="pw-cur">현재 비밀번호</label>
            <input id="pw-cur" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="pw-new">새 비밀번호</label>
            <input id="pw-new" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            <p className="help">영문·숫자 포함 8자 이상</p>
          </div>
          <div className="field">
            <label htmlFor="pw-new2">새 비밀번호 확인</label>
            <input id="pw-new2" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </div>
          {pwError && <p className="form-error" role="alert">{pwError}</p>}
          <div>
            <button className="button primary" disabled={busy}>비밀번호 변경</button>
          </div>
        </form>
      </section>
      <section className="panel">
        <div className="panel-title">
          <h2>회원 탈퇴</h2>
        </div>
        <p className="text-body">{withdrawNote}</p>
        <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-[14px] text-muted">
          <li>이름·이메일·연락처 등 개인정보는 바로 지워지고 다시 로그인할 수 없습니다.</li>
          <li>같은 이메일로 새로 가입할 수 있지만 이전 기록은 이어지지 않습니다.</li>
          <li>기관 집계와 발급된 확인번호의 수치는 개인을 알아볼 수 없는 형태로 남습니다.</li>
        </ul>
        <button className="button danger mt-5" onClick={() => setOpen(true)}>회원 탈퇴</button>
      </section>
      <Dialog
        open={open}
        title="회원 탈퇴"
        onClose={() => setOpen(false)}
        actions={
          <>
            <button className="button" onClick={() => setOpen(false)}>취소</button>
            <button className="button danger" disabled={busy} onClick={doWithdraw}>탈퇴하기</button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-body">탈퇴하면 되돌릴 수 없습니다. 본인 확인을 위해 비밀번호를 입력해 주세요.</p>
          <div className="field">
            <label htmlFor="wd-pw">비밀번호</label>
            <input id="wd-pw" type="password" autoComplete="current-password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
          </div>
          <label className="check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            안내 내용을 확인했으며 탈퇴에 동의합니다.
          </label>
          {wdError && <p className="form-error" role="alert">{wdError}</p>}
        </div>
      </Dialog>
    </div>
  );
}
