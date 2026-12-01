import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../api';
import { PopupShell } from '../../components/PopupShell';
import { ErrorBox, Loading } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { closePopup, notifyOpener } from '../../lib/popup';
import { dateDot, today } from '../../lib/format';
import { CATEGORY_META, hoursBetween } from '../../lib/sroi';

/**
 * 기관 대시보드 「신청자 활동 확인」 — 새 창(/popup/org/applicant/:applicationId).
 * 기관 담당자가 신청한 청년의 활동일·시간을 적고 승인(바로 봉사 이력서·집계 반영) 또는 반려(사유 필수).
 * 처리하면 연 창(기관 대시보드)에 알려 목록을 새로고침하고 이 창은 닫습니다.
 * 관리자는 /popup/admin/applicant/:orgId/:applicationId 로 같은 화면을 열어 기관 대신 처리합니다.
 */
const addHours = (hhmm: string, h: number) => {
  const [hh, mm] = hhmm.split(':').map(Number);
  const t = Math.min(23 * 60 + 59, hh * 60 + mm + Math.round(h * 60));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

function Body({ id, orgId }: { id: string; orgId?: string }) {
  const notify = useToast();
  const list = useAsync(() => (orgId ? api.admin.orgApplicants(orgId) : api.org.applicants()), [id, orgId]);
  const [form, setForm] = useState<{ date: string; startTime: string; endTime: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  const ap = list.data?.find((x) => x.applicationId === id);
  if (!ap) return <ErrorBox message="신청 내역을 찾을 수 없습니다. 신청이 취소되었을 수 있습니다." />;

  const now = today();
  const max = ap.activityEndDate && ap.activityEndDate < now ? ap.activityEndDate : now;
  const min = ap.activityStartDate ?? undefined;
  const started = !min || min <= now;
  const f = form ?? { date: max, startTime: '10:00', endTime: addHours('10:00', ap.hoursPerSession || 2), reason: '' };
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setForm({ ...f, [k]: e.target.value });
  const hours = hoursBetween(f.startTime, f.endTime);

  const submit = async (approve: boolean) => {
    if (busy) return;
    if (!approve && !f.reason.trim()) {
      notify('반려 사유를 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      const input = { date: f.date, startTime: f.startTime, endTime: f.endTime, approve, reason: f.reason };
      if (orgId) await api.admin.recordForApplicant(ap.applicationId, input);
      else await api.org.recordForApplicant(ap.applicationId, input);
      notifyOpener({ type: 'greenstep:recorded', approved: approve });
      closePopup(orgId ? `/admin/orgs/${orgId}` : '/org');
    } catch (err) {
      notify(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form
      id="applicant-form"
      className="flex flex-col gap-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'reject');
      }}
    >
      <div className="panel" style={{ padding: '16px 20px' }}>
        <p>
          <strong>{ap.userName}</strong> · {ap.activityTitle} <span className="st st-blue ml-1">{CATEGORY_META[ap.category].label}</span>
        </p>
        <p className="mt-1 text-[14px] text-muted">
          활동 기간 {ap.activityStartDate ? dateDot(ap.activityStartDate) : '—'} ~ {ap.activityEndDate ? dateDot(ap.activityEndDate) : '—'} · 회당 {ap.hoursPerSession}시간
          {' · '}지금까지 승인 {ap.approvedCount}회({ap.approvedHours}시간){ap.rejectedCount > 0 ? ` · 반려 ${ap.rejectedCount}회` : ''}
        </p>
      </div>
      {!started ? (
        <ErrorBox message="아직 활동이 시작되지 않았습니다. 활동한 뒤에 확인해 주세요." />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <div className="field">
              <label htmlFor="ap-date">활동일<span className="req">*</span></label>
              <input id="ap-date" type="date" value={f.date} min={min} max={max} onChange={set('date')} required />
            </div>
            <div className="field">
              <label htmlFor="ap-start">시작 시간<span className="req">*</span></label>
              <input id="ap-start" type="time" step={1800} value={f.startTime} onChange={set('startTime')} required />
            </div>
            <div className="field">
              <label htmlFor="ap-end">종료 시간<span className="req">*</span></label>
              <input id="ap-end" type="time" step={1800} value={f.endTime} onChange={set('endTime')} required />
            </div>
          </div>
          <p className="text-[14px] text-muted">
            인정 시간 <strong className="text-ink">{hours}시간</strong> (0.5시간 단위 내림, 0.5~12시간) · 승인하면 바로 청년의 봉사 이력서와 기관 집계에 반영됩니다.
          </p>
          <div className="field">
            <label htmlFor="ap-reason">반려 사유 (반려할 때만 · 청년에게 표시됩니다)</label>
            <textarea id="ap-reason" rows={3} value={f.reason} onChange={set('reason')} placeholder="예) 해당 날짜에 출석하지 않았습니다." />
          </div>
        </>
      )}
    </form>
  );
}

export default function ApplicantWindow() {
  const { id = '', orgId } = useParams();
  const { session, ready } = useAuth();
  const ok = ready && (orgId ? session?.role === 'ADMIN' : session?.role === 'ORG');
  return (
    <PopupShell
      title="신청자 봉사 활동 확인"
      actions={
        <>
          <button className="button" onClick={() => closePopup('/org')}>취소</button>
          {ok && (
            <>
              <button className="button danger" form="applicant-form" type="submit" value="reject">반려</button>
              <button className="button primary" form="applicant-form" type="submit" value="approve">승인</button>
            </>
          )}
        </>
      }
    >
      {!ready ? <Loading /> : ok ? <Body id={id} orgId={orgId} /> : <ErrorBox message={orgId ? '관리자로 로그인한 창에서 다시 열어 주세요.' : '기관 회원으로 로그인한 창에서 다시 열어 주세요.'} />}
    </PopupShell>
  );
}
