import { useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../api';
import type { Category, WeightFlags } from '../../data/types';
import { PopupShell } from '../../components/PopupShell';
import { ErrorBox, Loading, RecordStatus, weightFlagText } from '../../components/ui';
import { ReportDocument } from '../../components/ReportDocument';
import { ResumeSheets } from '../youth/Resume';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { closePopup, notifyOpener } from '../../lib/popup';
import { judgeDifficulty } from '../../lib/difficulty';
import { CATEGORIES, CATEGORY_META, hoursBetween, rateOf, socialValue, WEIGHT_RULES, weightOf } from '../../lib/sroi';
import { dateDot, period, today, won } from '../../lib/format';

/** 관리자 전용 새 창 공통 — 관리자로 로그인한 창에서만 */
function AdminOnly({ children }: { children: ReactNode }) {
  const { session, ready } = useAuth();
  if (!ready) return <Loading />;
  if (session?.role !== 'ADMIN') return <ErrorBox message="관리자로 로그인한 창에서 다시 열어 주세요." />;
  return <>{children}</>;
}

/* ───────── 공고 검토 (/popup/admin/activity/:id) ───────── */

function ActivityReview({ id, onBusy }: { id: string; onBusy: (b: boolean) => void }) {
  const notify = useToast();
  const list = useAsync(() => api.admin.activities(''), [id]);
  const [flags, setFlags] = useState<WeightFlags | null>(null);
  const [reason, setReason] = useState('');

  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  const a = list.data?.find((x) => x.id === id);
  if (!a) return <ErrorBox message="공고를 찾을 수 없습니다." />;
  const f = flags ?? a.weightFlags;
  const w = weightOf(f);
  const judge = judgeDifficulty(a);

  const submit = async (approve: boolean) => {
    if (!approve && !reason.trim()) return notify('반려 사유를 입력해 주세요.');
    onBusy(true);
    try {
      await api.admin.reviewActivity(a.id, { approve, flags: f, reason });
      notifyOpener({ type: 'greenstep:reviewed', target: 'activity', approved: approve });
      closePopup('/admin/activities');
    } catch (e) {
      notify(errorMessage(e));
      onBusy(false);
    }
  };

  return (
    <form
      id="review-form"
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'reject');
      }}
    >
      <div>
        <div className="mb-2 flex flex-wrap gap-2">
          <span className="st st-blue">{CATEGORY_META[a.category].label}</span>
          <span className="st st-warn">{a.status === 'PENDING' ? '승인 대기' : a.status === 'RECRUITING' ? '모집 중 · 가중치 재확인' : a.status}</span>
        </div>
        <h2 className="text-[22px] font-bold">{a.title}</h2>
        {a.summary && <p className="mt-1 text-body">{a.summary}</p>}
      </div>
      <dl className="detail-list" style={{ marginTop: 0 }}>
        <div><dt>기관</dt><dd>{a.orgName}</dd></div>
        <div><dt>장소</dt><dd>{a.address ? `${a.regionName} · ${a.address}` : a.regionName}</dd></div>
        <div><dt>모집 기간</dt><dd>{dateDot(a.recruitStartDate)} ~ {dateDot(a.recruitEndDate)} · 정원 {a.capacity}명</dd></div>
        <div><dt>활동 기간</dt><dd>{period(a.activityStartDate, a.activityEndDate)}{a.dailyStartTime ? ` · 매일 ${a.dailyStartTime}~${a.dailyEndTime}` : ''} · 회당 {a.hoursPerSession}시간</dd></div>
        <div><dt>대상자</dt><dd>{a.targetGroup || '—'}</dd></div>
        <div><dt>수행 업무</dt><dd>{a.tasks || '—'}</dd></div>
      </dl>
      {a.description && <p className="whitespace-pre-line rounded-lg bg-surface p-4 text-[14px] text-body">{a.description}</p>}

      <section className="panel" style={{ padding: '16px 20px' }}>
        {a.status === 'RECRUITING' && (
          <p className="mb-3 text-[14px] text-body">모집 중인 공고의 가산 항목을 기관이 바꿨습니다. 승인하면 가중치가 확정되고, 반려하면 가중치 1.0으로 유지됩니다. 공고는 어느 쪽이든 계속 게시됩니다.</p>
        )}
        <p className="font-bold">기관 신청 가산 항목: {weightFlagText(a.weightFlags)}</p>
        <p className="mt-1 whitespace-pre-line text-[14px] text-body">신청 사유: {a.weightNote || '—'}</p>
        <p className="mt-1 text-[13px] text-muted">직무 난이도 자동 분류(참고): {judge.candidate ? '해당' : '해당 없음'} — {judge.reason}</p>
        <p className="mt-4 text-[15px] font-bold">확정할 가산 항목</p>
        <div className="mt-2 flex flex-col gap-2">
          {(Object.keys(WEIGHT_RULES) as (keyof WeightFlags)[]).map((k) => (
            <label key={k} className="check">
              <input type="checkbox" checked={f[k]} onChange={(e) => setFlags({ ...f, [k]: e.target.checked })} />
              <span>
                {WEIGHT_RULES[k].label} +{WEIGHT_RULES[k].add}
                <span className="ml-2 text-[13px] text-muted">{WEIGHT_RULES[k].desc}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="calc-formula mt-3">
          확정 가중치 <strong>{w.toFixed(1)}</strong> · 1회 예상 가치 {a.hoursPerSession}시간 × {won(rateOf(a.category))}원 × {w.toFixed(1)} = {won(socialValue(a.hoursPerSession, rateOf(a.category), w))}원
        </p>
      </section>
      <div className="field">
        <label htmlFor="rv-reason">{a.status === 'RECRUITING' ? '가중치 신청 반려 사유' : '반려 사유'} (반려할 때만 · 기관에 표시됩니다)</label>
        <textarea id="rv-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예) 활동 장소 주소를 구체적으로 적어 주세요." />
      </div>
    </form>
  );
}

export function ActivityReviewWindow() {
  const { id = '' } = useParams();
  const [busy, setBusy] = useState(false);
  return (
    <PopupShell
      title="공고 승인 검토"
      actions={
        <>
          <button className="button" onClick={() => closePopup('/admin/activities')}>닫기</button>
          <button className="button danger" form="review-form" type="submit" value="reject" disabled={busy}>반려</button>
          <button className="button primary" form="review-form" type="submit" value="approve" disabled={busy}>승인 · 가중치 확정</button>
        </>
      }
    >
      <AdminOnly>
        <ActivityReview id={id} onBusy={setBusy} />
      </AdminOnly>
    </PopupShell>
  );
}

/* ───────── 1365 확인서 검증 (/popup/admin/record/:id) ───────── */

function Certificate({ id, fileId, name }: { id: string; fileId?: string; name: string | null }) {
  const [state, setState] = useState<{ url: string; type: string } | 'none' | 'loading' | string>('loading');
  useEffect(() => {
    let url = '';
    api.admin
      .certificate(id, fileId)
      .then((b) => {
        if (!b) return setState('none');
        url = URL.createObjectURL(b);
        setState({ url, type: b.type });
      })
      .catch((e) => setState(errorMessage(e)));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, fileId]);
  if (state === 'loading') return <Loading />;
  if (state === 'none') return <p className="rounded-lg bg-surface p-4 text-[14px] text-muted">목업 모드에서는 파일을 저장하지 않습니다.</p>;
  if (typeof state === 'string') return <ErrorBox message={state} />;
  return (
    <div>
      {state.type.startsWith('image/') ? (
        <img src={state.url} alt={`${name ?? '확인서'} 미리보기`} style={{ maxWidth: '100%', border: '1px solid var(--line)' }} />
      ) : (
        <iframe title="1365 활동확인서" src={state.url} style={{ width: '100%', height: 520, border: '1px solid var(--line)' }} />
      )}
      <a className="text-button mt-2 inline-block text-hover underline" href={state.url} download={name ?? 'certificate'}>{name ? `${name} 내려받기` : '파일 내려받기'}</a>
    </div>
  );
}

type RecordForm = { title: string; category: Category; orgName: string; date: string; startTime: string; endTime: string; place: string; org: string };

function RecordReview({ id, onBusy, onPending }: { id: string; onBusy: (b: boolean) => void; onPending: (p: boolean) => void }) {
  const notify = useToast();
  const list = useAsync(() => api.admin.externalRecords(''), [id]);
  const [reason, setReason] = useState('');
  const [info, setInfo] = useState<RecordForm | null>(null);
  const p = list.data?.find((x) => x.id === id);
  useEffect(() => onPending(p?.status === 'EXTERNAL_PENDING'), [p?.status, onPending]);

  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  if (!p) return <ErrorBox message="기록을 찾을 수 없습니다." />;

  // 청년이 제출한 정보로 채워 시작 → 관리자가 확인서를 보고 고침. 활동 장소 기본값 = 청년이 적은 장소, 확인 기관 기본값 = 수요처
  const v: RecordForm = info ?? {
    title: p.activityTitle, category: p.category, orgName: p.orgName, date: p.date, startTime: p.startTime, endTime: p.endTime,
    place: p.verifiedPlace || p.place || '', org: p.verifiedOrg ?? p.orgName,
  };
  const files = p.certificates ?? [];
  const setV = (k: keyof RecordForm) => (e: { target: { value: string } }) => setInfo({ ...v, [k]: e.target.value });
  const pending = p.status === 'EXTERNAL_PENDING';
  // 분야가 바뀌면 새 분야 단가, 그대로면 제출 시점 단가 (가중치 1.0)
  const rate = v.category === p.category ? p.rateSnapshot : rateOf(v.category);
  const hours = hoursBetween(v.startTime, v.endTime);

  const submit = async (approve: boolean) => {
    if (!approve && !reason.trim()) return notify('반려 사유를 입력해 주세요.');
    if (approve) {
      if (!(v.title.trim() && v.orgName.trim())) return notify('봉사 제목과 수요처(기관명)를 입력해 주세요.');
      if (!(v.place.trim() && v.org.trim())) return notify('활동 장소 · 확인 기관을 모두 입력해 주세요.');
      if (!v.date || v.date > today()) return notify('활동일을 확인해 주세요. 미래 날짜는 승인할 수 없습니다.');
      if (hours <= 0 || hours > 12) return notify('활동 시간은 0.5~12시간이어야 합니다.');
    }
    onBusy(true);
    try {
      await api.admin.reviewRecord(p.id, { approve, reason, ...v });
      notifyOpener({ type: 'greenstep:reviewed', target: 'record', approved: approve });
      closePopup('/admin/records');
    } catch (e) {
      notify(errorMessage(e));
      onBusy(false);
    }
  };

  return (
    <form
      id="record-form"
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'reject');
      }}
    >
      <dl className="detail-list" style={{ marginTop: 0 }}>
        <div><dt>제출자</dt><dd>{p.userName}</dd></div>
        {!pending && (
          <>
            <div><dt>봉사 제목</dt><dd>{p.activityTitle}</dd></div>
            <div><dt>활동 분야</dt><dd>{CATEGORY_META[p.category].label} · 단가 {won(p.rateSnapshot)}원</dd></div>
            <div><dt>수요처(기관)</dt><dd>{p.orgName}</dd></div>
            {p.status !== 'APPROVED' && <div><dt>활동 장소</dt><dd>{p.place || '—'}</dd></div>}
            <div><dt>활동일 · 시간</dt><dd>{dateDot(p.date)} {p.startTime}~{p.endTime} (인정 {p.hours}시간 · {won(p.valueKrw)}원)</dd></div>
          </>
        )}
        <div><dt>제출일</dt><dd>{dateDot(p.submittedAt)}</dd></div>
        <div><dt>상태</dt><dd><RecordStatus status={p.status} />{p.rejectReason && <span className="ml-2 text-danger">{p.rejectReason}</span>}</dd></div>
        {p.status === 'APPROVED' && (
          <>
            {p.verifiedWork && <div><dt>봉사 종류</dt><dd>{p.verifiedWork}</dd></div>}
            <div><dt>활동 장소</dt><dd>{p.verifiedPlace || '—'}</dd></div>
            <div><dt>확인 기관</dt><dd>{p.verifiedOrg || '—'} · GreenStep 확인 · 승인</dd></div>
          </>
        )}
      </dl>
      <section>
        <p className="mb-2 font-bold">첨부한 1365 활동확인서{files.length > 1 && ` (${files.length}장)`}</p>
        {files.length === 0 ? (
          <Certificate id={p.id} name={p.certificateName} />
        ) : (
          <div className="flex flex-col gap-5">
            {files.map((f, i) => (
              <div key={f.id}>
                <p className="mb-1 text-[14px] text-muted">{i + 1}. {f.name}</p>
                <Certificate id={p.id} fileId={api.mode === 'http' ? f.id : undefined} name={f.name} />
              </div>
            ))}
          </div>
        )}
      </section>
      {pending && (
        <section className="panel" style={{ padding: '16px 20px' }}>
          <p className="font-bold">봉사 이력서에 들어갈 정보</p>
          <p className="mt-1 text-[13px] text-muted">청년이 제출한 값으로 채워져 있습니다. 확인서와 다르면 고쳐 주세요. 승인하면 이력서 카드에 그대로 표시되고, 확인 주체는 「GreenStep 확인 · 승인」으로 나옵니다.</p>
          <div className="mt-3 flex flex-col gap-3">
            <div className="field">
              <label htmlFor="rr-title">봉사 제목<span className="req">*</span></label>
              <input id="rr-title" maxLength={255} value={v.title} onChange={setV('title')} placeholder="예) 어르신 점심 배식 보조" />
            </div>
            <div className="field">
              <label htmlFor="rr-cat">활동 분야<span className="req">*</span></label>
              <select id="rr-cat" value={v.category} onChange={setV('category')}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{CATEGORY_META[c].label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="rr-place">활동 장소<span className="req">*</span></label>
              <input id="rr-place" maxLength={255} value={v.place} onChange={setV('place')} placeholder="예) 서울 강동구 ○○노인종합복지관 식당" />
              <p className="help">청년이 적은 장소: {p.place || '없음(예전 제출)'} — 확인서와 다르면 고쳐 주세요.</p>
            </div>
            <div className="field">
              <label htmlFor="rr-org">확인 기관<span className="req">*</span></label>
              <input id="rr-org" maxLength={200} value={v.org} onChange={setV('org')} placeholder="예) 강동 노인종합복지관" />
            </div>
          </div>
        </section>
      )}
      {pending && (
        <section className="panel" style={{ padding: '16px 20px' }}>
          <p className="font-bold">청년이 제출한 활동 정보</p>
          <p className="mt-1 text-[13px] text-muted">확인서의 수요처 · 활동일 · 시간과 다르면 고쳐 주세요. 승인할 때 고친 값으로 저장되고 인정 시간 · 사회적 가치도 다시 계산됩니다.</p>
          <div className="mt-3 flex flex-col gap-3">
            <div className="field">
              <label htmlFor="rr-orgname">수요처(기관명)<span className="req">*</span></label>
              <input id="rr-orgname" maxLength={200} value={v.orgName} onChange={setV('orgName')} />
            </div>
            <div className="grid gap-3" style={{ gridTemplateColumns: '1.4fr 1fr 1fr' }}>
              <div className="field">
                <label htmlFor="rr-date">활동일<span className="req">*</span></label>
                <input id="rr-date" type="date" max={today()} value={v.date} onChange={setV('date')} />
              </div>
              <div className="field">
                <label htmlFor="rr-start">시작<span className="req">*</span></label>
                <input id="rr-start" type="time" step={1800} value={v.startTime} onChange={setV('startTime')} />
              </div>
              <div className="field">
                <label htmlFor="rr-end">종료<span className="req">*</span></label>
                <input id="rr-end" type="time" step={1800} value={v.endTime} onChange={setV('endTime')} />
              </div>
            </div>
            <p className="text-[14px]">
              인정 <strong>{hours}시간</strong> × 단가 {won(rate)}원 = <strong className="text-hover">{won(socialValue(hours, rate, 1))}원</strong>
              {hours <= 0 || hours > 12 ? <span className="ml-2 text-danger">활동 시간은 0.5~12시간이어야 합니다.</span> : null}
            </p>
          </div>
        </section>
      )}
      {pending && (
        <div className="field">
          <label htmlFor="rr-reason">반려 사유 (반려할 때만 · 청년에게 표시됩니다)</label>
          <textarea id="rr-reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예) 확인서의 활동 시간과 입력한 시간이 다릅니다." />
        </div>
      )}
    </form>
  );
}

export function RecordReviewWindow() {
  const { id = '' } = useParams();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <PopupShell
      title="1365 활동확인서 검증"
      actions={
        <>
          <button className="button" onClick={() => closePopup('/admin/records')}>닫기</button>
          {pending && (
            <>
              <button className="button danger" form="record-form" type="submit" value="reject" disabled={busy}>반려</button>
              <button className="button primary" form="record-form" type="submit" value="approve" disabled={busy}>승인</button>
            </>
          )}
        </>
      }
    >
      <AdminOnly>
        <RecordReview id={id} onBusy={setBusy} onPending={setPending} />
      </AdminOnly>
    </PopupShell>
  );
}

/* ───────── 발급본 보기 ───────── */

function ResumeView({ no }: { no: string }) {
  const doc = useAsync(() => api.admin.resume(no), [no]);
  if (doc.loading) return <Loading />;
  if (doc.error || !doc.data) return <ErrorBox message={doc.error ?? '발급본을 찾을 수 없습니다.'} />;
  return <ResumeSheets doc={doc.data} />;
}

export function AdminResumeWindow() {
  const { no = '' } = useParams();
  return (
    <PopupShell title={`봉사 이력서 · ${no}`} wide>
      <AdminOnly>
        <ResumeView no={no} />
      </AdminOnly>
    </PopupShell>
  );
}

function ReportView({ id }: { id: string }) {
  const data = useAsync(async () => {
    const report = await api.admin.report(id);
    const snap = report.snapshot ?? (await api.admin.orgSummary(report.orgId, report.year));
    return { report, snap };
  }, [id]);
  if (data.loading) return <Loading />;
  if (data.error || !data.data) return <ErrorBox message={data.error ?? '보고서를 찾을 수 없습니다.'} />;
  const { report, snap } = data.data;
  return (
    <>
      <p className="mb-3 text-[14px] text-muted">
        {report.year}년 v{report.version} · {report.status === 'PUBLISHED' ? `발행 ${dateDot(report.publishedAt!)} · ${report.confirmNo}` : '발행 전 (실시간 집계 미리보기)'}
      </p>
      <ReportDocument report={report} snap={snap} />
    </>
  );
}

export function AdminReportWindow() {
  const { id = '' } = useParams();
  return (
    <PopupShell title="ESG 경영 보고서" wide>
      <AdminOnly>
        <ReportView id={id} />
      </AdminOnly>
    </PopupShell>
  );
}
