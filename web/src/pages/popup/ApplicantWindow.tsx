import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../api';
import type { OrgRecordInput } from '../../api/types';
import type { ApplicantDay, OrgApplicant } from '../../data/types';
import { PopupShell } from '../../components/PopupShell';
import { ErrorBox, Loading, RecordStatus } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { closePopup, notifyOpener } from '../../lib/popup';
import { dateDot, num, today } from '../../lib/format';
import { dayLabel } from '../../lib/dates';
import { CATEGORY_META, hoursBetween } from '../../lib/sroi';

/**
 * 기관 대시보드 「신청자 봉사 활동 확인」 — 새 창(/popup/org/applicant/:applicationId).
 * 청년이 신청한 날짜마다 실제 활동 시간을 적고 승인(바로 봉사 이력서·집계·ESG 경영 보고서 반영) 또는 반려(사유 필수).
 * 위쪽 요약에서 어느 날 몇 시간, 몇 번 활동했는지 한눈에 봅니다.
 * 아직 오지 않은 날짜는 원래 처리할 수 없지만, 아래 줄 왼쪽 「임의 승인 · 임의 반려」로 남은 날짜를 한꺼번에 처리할 수 있습니다.
 * 처리할 때마다 연 창(기관 대시보드 · 관리자 기관 상세)에 알려 목록을 새로고침합니다.
 * 관리자는 /popup/admin/applicant/:orgId/:applicationId 로 같은 화면을 열어 기관 대신 처리합니다.
 */
const addHours = (hhmm: string, h: number) => {
  const [hh, mm] = hhmm.split(':').map(Number);
  const t = Math.min(23 * 60 + 59, hh * 60 + mm + Math.round(h * 60));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

type Times = Record<string, { start: string; end: string }>;

type ListState = ReturnType<typeof useAsync<OrgApplicant[]>>;

/** 기본 시간 = 신청한 시간대 → 공고 하루 활동 시간 → 10:00 + 회당 시간 */
const slotOf = (ap: OrgApplicant, d?: ApplicantDay) => {
  const start = d?.startTime ?? ap.dailyStartTime ?? '10:00';
  const end = d?.endTime ?? ap.dailyEndTime ?? addHours(start, ap.hoursPerSession || 2);
  return { start, end };
};
/** 아직 확인하지 않은 신청 날짜 */
const openDays = (ap: OrgApplicant) => ap.days.filter((d) => d.applied && d.status === null);

function Body({ list, ap, orgId, reason, setReason }: { list: ListState; ap?: OrgApplicant; orgId?: string; reason: string; setReason: (v: string) => void }) {
  const notify = useToast();
  const [times, setTimes] = useState<Times>({});
  const [extra, setExtra] = useState<{ date: string; start: string; end: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (list.loading && !list.data) return <Loading />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  if (!ap) return <ErrorBox message="신청 내역을 찾을 수 없습니다. 신청이 취소되었을 수 있습니다." />;

  const now = today();
  const t = (d: ApplicantDay) => times[d.date] ?? slotOf(ap, d);
  const record = async (input: OrgRecordInput) => {
    if (orgId) await api.admin.recordForApplicant(ap.applicationId, input);
    else await api.org.recordForApplicant(ap.applicationId, input);
    notifyOpener({ type: 'greenstep:recorded', approved: input.approve });
  };
  const decideDay = async (date: string, start: string, end: string, approve: boolean) => {
    if (busy) return;
    if (!approve && !reason.trim()) return notify('반려 사유를 아래에 입력해 주세요.');
    setBusy(true);
    try {
      await record({ date, startTime: start, endTime: end, approve, reason });
      notify(`${dateDot(date)} 활동을 ${approve ? '승인' : '반려'}했습니다.`);
      setExtra(null);
      list.reload();
    } catch (err) {
      notify(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const approved = ap.days.filter((d) => d.status === 'APPROVED');
  const pend = openDays(ap);
  const minDate = ap.activityStartDate ?? undefined;
  const maxDate = ap.activityEndDate && ap.activityEndDate < now ? ap.activityEndDate : now;
  const ex = extra ?? { date: maxDate, ...slotOf(ap) };

  return (
    <div className="flex flex-col gap-5">
      <div className="panel" style={{ padding: '16px 20px' }}>
        <p>
          <strong>{ap.userName}</strong> · {ap.activityTitle} <span className="st st-blue ml-1">{CATEGORY_META[ap.category].label}</span>
        </p>
        <p className="mt-1 text-[14px] text-muted">
          활동 기간 {ap.activityStartDate ? dateDot(ap.activityStartDate) : '—'} ~ {ap.activityEndDate ? dateDot(ap.activityEndDate) : '—'}
          {ap.dailyStartTime && ` · 매일 ${ap.dailyStartTime} ~ ${ap.dailyEndTime}`} · 회당 {ap.hoursPerSession}시간
        </p>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          {[
            ['신청 날짜', `${ap.days.filter((d) => d.applied).length}일`],
            ['승인', `${approved.length}회 · ${num(ap.approvedHours)}시간`],
            ['반려', `${ap.rejectedCount}회`],
            ['미확인', `${pend.length}일`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-md bg-surface px-2 py-2">
              <p className="text-[12px] text-muted">{k}</p>
              <p className="font-bold">{v}</p>
            </div>
          ))}
        </div>
        {approved.length > 0 && (
          <p className="mt-3 text-[14px]">
            <span className="font-bold">활동한 날</span> · {approved.map((d) => `${dateDot(d.date).slice(5)} ${num(d.hours)}시간`).join(' · ')}
          </p>
        )}
      </div>

      <section>
        <h2 className="mb-2 text-[16px] font-bold">날짜별 활동 확인</h2>
        {ap.days.length === 0 ? (
          <p className="text-[14px] text-muted">신청한 날짜가 없는 예전 신청입니다. 아래 「다른 날짜 기록」으로 활동일을 직접 적어 확인해 주세요.</p>
        ) : (
          <table className="table" style={{ marginTop: 0 }}>
            <thead>
              <tr>
                <th>활동일</th>
                <th>신청 시간</th>
                <th>상태</th>
                <th>실제 활동 시간</th>
                <th className="num">처리</th>
              </tr>
            </thead>
            <tbody>
              {ap.days.map((d) => {
                const tt = t(d);
                const future = d.date > now;
                const hours = hoursBetween(tt.start, tt.end);
                return (
                  <tr key={d.date}>
                    <td className="whitespace-nowrap font-bold">{dayLabel(d.date)}</td>
                    <td className="whitespace-nowrap text-[14px]">{d.applied ? `${d.startTime} ~ ${d.endTime}` : <span className="text-muted">신청 날짜 외</span>}</td>
                    <td className="whitespace-nowrap">
                      {d.status ? <RecordStatus status={d.status} /> : future ? <span className="st st-gray">활동 전</span> : <span className="st st-warn">확인 필요</span>}
                      {d.rejectReason && <p className="mt-1 text-[12px] text-danger">{d.rejectReason}</p>}
                    </td>
                    <td className="whitespace-nowrap text-[14px]">
                      {d.status ? (
                        <>{d.recordStart} ~ {d.recordEnd} · <strong>{num(d.hours)}시간</strong></>
                      ) : (
                        <span className="flex items-center gap-1">
                          <input aria-label={`${d.date} 시작 시간`} type="time" step={1800} value={tt.start} disabled={future} style={{ minHeight: 36, width: 140, padding: '4px 8px', fontSize: 14 }}
                            onChange={(e) => setTimes({ ...times, [d.date]: { ...tt, start: e.target.value } })} />
                          ~
                          <input aria-label={`${d.date} 종료 시간`} type="time" step={1800} value={tt.end} disabled={future} style={{ minHeight: 36, width: 140, padding: '4px 8px', fontSize: 14 }}
                            onChange={(e) => setTimes({ ...times, [d.date]: { ...tt, end: e.target.value } })} />
                          <span className="ml-1 text-muted">{hours}시간</span>
                        </span>
                      )}
                    </td>
                    <td className="num whitespace-nowrap">
                      {!d.status && (
                        <span className="inline-flex gap-1">
                          <button className="button small primary" disabled={busy || future} onClick={() => decideDay(d.date, tt.start, tt.end, true)}>승인</button>
                          <button className="button small danger" disabled={busy || future} onClick={() => decideDay(d.date, tt.start, tt.end, false)}>반려</button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <p className="mt-2 text-[13px] text-muted">
          인정 시간은 0.5시간 단위로 내림(0.5~12시간). 승인하면 바로 청년의 봉사 이력서와 기관 집계 · ESG 경영 보고서에 반영됩니다.
          {pend.some((d) => d.date > now) && ' 「활동 전」 날짜는 아래 왼쪽 「임의 승인 · 임의 반려」로 처리할 수 있습니다.'}
        </p>
      </section>

      <details className="rounded-lg border border-line px-4 py-3" open={ap.days.length === 0}>
        <summary className="cursor-pointer text-[15px] font-bold">다른 날짜 기록 (신청 날짜 외)</summary>
        <div className="mt-3 grid grid-cols-4 items-end gap-3">
          <div className="field">
            <label htmlFor="ex-date">활동일</label>
            <input id="ex-date" type="date" value={ex.date} min={minDate} max={maxDate} onChange={(e) => setExtra({ ...ex, date: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="ex-start">시작</label>
            <input id="ex-start" type="time" step={1800} value={ex.start} onChange={(e) => setExtra({ ...ex, start: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="ex-end">종료</label>
            <input id="ex-end" type="time" step={1800} value={ex.end} onChange={(e) => setExtra({ ...ex, end: e.target.value })} />
          </div>
          <div className="flex gap-2 pb-1">
            <button className="button small primary" disabled={busy || !minDate || minDate > now} onClick={() => decideDay(ex.date, ex.start, ex.end, true)}>승인</button>
            <button className="button small danger" disabled={busy || !minDate || minDate > now} onClick={() => decideDay(ex.date, ex.start, ex.end, false)}>반려</button>
          </div>
        </div>
        {minDate && minDate > now && <p className="mt-2 text-[13px] text-muted">아직 활동 기간이 시작되지 않았습니다.</p>}
      </details>

      <div className="field">
        <label htmlFor="ap-reason">반려 사유 (반려할 때 필수 · 청년에게 표시됩니다)</label>
        <textarea id="ap-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예) 해당 날짜에 출석하지 않았습니다." />
      </div>
    </div>
  );
}

/** 아래 줄 왼쪽 — 아직 시작하지 않아 처리할 수 없는 날짜를 임의로 한꺼번에 승인 · 반려 */
function ForceActions({ list, ap, orgId, reason }: { list: ListState; ap?: OrgApplicant; orgId?: string; reason: string }) {
  const notify = useToast();
  const [busy, setBusy] = useState(false);
  if (!ap) return null;
  const now = today();
  const pend = openDays(ap);
  const notStarted = !ap.activityStartDate || ap.activityStartDate > now;
  // 활동 전 날짜가 남아 있을 때 (예전 신청은 활동이 시작되기 전일 때 시작일 하루)
  const legacy = ap.days.length === 0 && notStarted && ap.activityStartDate ? [{ date: ap.activityStartDate, ...slotOf(ap) }] : [];
  const targets = pend.some((d) => d.date > now) ? pend.map((d) => ({ date: d.date, ...slotOf(ap, d) })) : legacy;
  if (targets.length === 0) return null;

  const run = async (approve: boolean) => {
    if (!approve && !reason.trim()) return notify('반려 사유를 입력해 주세요.');
    const label = targets.map((x) => dateDot(x.date).slice(5)).join(', ');
    if (!confirm(`아직 활동 전인 날짜를 포함해 ${targets.length}일(${label})을 신청 시간대로 임의 ${approve ? '승인' : '반려'}할까요?`)) return;
    setBusy(true);
    let done = 0;
    try {
      for (const x of targets) {
        const input = { date: x.date, startTime: x.start, endTime: x.end, approve, reason, force: true };
        if (orgId) await api.admin.recordForApplicant(ap.applicationId, input);
        else await api.org.recordForApplicant(ap.applicationId, input);
        done += 1;
      }
      notify(`${done}일을 임의 ${approve ? '승인' : '반려'}했습니다.`);
    } catch (err) {
      notify(`${done}일 처리 후 멈췄습니다: ${errorMessage(err)}`);
    } finally {
      if (done > 0) notifyOpener({ type: 'greenstep:recorded', approved: approve });
      setBusy(false);
      list.reload();
    }
  };

  return (
    <>
      <button className="button" disabled={busy} onClick={() => run(true)} title="아직 활동 전인 날짜도 신청 시간대로 승인합니다">임의 승인 ({targets.length}일)</button>
      <button className="button danger" disabled={busy} onClick={() => run(false)} title="아직 활동 전인 날짜도 반려합니다 (반려 사유 필수)">임의 반려</button>
    </>
  );
}

const TITLE = '신청자 봉사 활동 확인';
const closeTo = (orgId?: string) => closePopup(orgId ? `/admin/orgs/${orgId}` : '/org');

/** 로그인 확인 뒤 목록을 한 번 읽어 본문과 아래 줄 왼쪽 버튼이 같이 씀 */
function Loaded({ id, orgId }: { id: string; orgId?: string }) {
  const list = useAsync(() => (orgId ? api.admin.orgApplicants(orgId) : api.org.applicants()), [id, orgId]);
  const ap = list.data?.find((x) => x.applicationId === id);
  const [reason, setReason] = useState('');
  return (
    <PopupShell
      title={TITLE}
      leftActions={<ForceActions list={list} ap={ap} orgId={orgId} reason={reason} />}
      actions={<button className="button" onClick={() => closeTo(orgId)}>닫기</button>}
    >
      <Body list={list} ap={ap} orgId={orgId} reason={reason} setReason={setReason} />
    </PopupShell>
  );
}

export default function ApplicantWindow() {
  const { id = '', orgId } = useParams();
  const { session, ready } = useAuth();
  const ok = ready && (orgId ? session?.role === 'ADMIN' : session?.role === 'ORG');
  if (ok) return <Loaded id={id} orgId={orgId} />;
  return (
    <PopupShell title={TITLE} actions={<button className="button" onClick={() => closeTo(orgId)}>닫기</button>}>
      {!ready ? <Loading /> : <ErrorBox message={orgId ? '관리자로 로그인한 창에서 다시 열어 주세요.' : '기관 회원으로 로그인한 창에서 다시 열어 주세요.'} />}
    </PopupShell>
  );
}
