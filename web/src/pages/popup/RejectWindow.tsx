import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../api';
import { PopupShell } from '../../components/PopupShell';
import { ErrorBox, Loading } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { closePopup, notifyOpener } from '../../lib/popup';
import { dateDot } from '../../lib/format';

/**
 * 기관 대시보드 「반려」 — 새 창(/popup/org/reject/:id).
 * 반려하면 연 창(기관 대시보드)에 알려 목록을 새로고침하고 이 창은 닫습니다.
 */
function Body({ id }: { id: string }) {
  const notify = useToast();
  const pending = useAsync(() => api.org.participations('PENDING'), [id]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  if (pending.loading) return <Loading />;
  if (pending.error) return <ErrorBox message={pending.error} onRetry={pending.reload} />;
  const p = pending.data?.find((x) => x.id === id);
  if (!p) return <ErrorBox message="승인 대기 중인 기록을 찾을 수 없습니다. 이미 처리했을 수 있습니다." />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!reason.trim()) {
      notify('반려 사유를 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      await api.org.reject(p.id, reason);
      notifyOpener({ type: 'greenstep:rejected', id: p.id });
      closePopup('/org');
    } catch (err) {
      notify(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form id="reject-form" onSubmit={submit}>
      <p>
        <strong>{p.userName}</strong> · {p.activityTitle} · {dateDot(p.date)} ({p.hours}시간)
      </p>
      <div className="field mt-4">
        <label htmlFor="rj-reason">반려 사유 (청년에게 표시됩니다)<span className="req">*</span></label>
        <textarea id="rj-reason" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예) 출석 명단과 활동 시간이 다릅니다." autoFocus />
      </div>
      <button type="submit" hidden disabled={busy} />
    </form>
  );
}

export default function RejectWindow() {
  const { id = '' } = useParams();
  const { session, ready } = useAuth();
  const ok = ready && session?.role === 'ORG';
  return (
    <PopupShell
      title="기록 반려"
      actions={
        <>
          <button className="button" onClick={() => closePopup('/org')}>취소</button>
          {ok && <button className="button danger" form="reject-form">반려하기</button>}
        </>
      }
    >
      {!ready ? <Loading /> : ok ? <Body id={id} /> : <ErrorBox message="기관 회원으로 로그인한 창에서 다시 열어 주세요." />}
    </PopupShell>
  );
}
