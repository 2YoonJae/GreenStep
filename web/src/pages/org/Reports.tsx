import { useEffect, useState } from 'react';
import { api } from '../../api';
import type { AiSection, CsrReport, ReportSections, ReportSnapshot } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireApprovedOrg } from '../../components/Guards';
import { Icon } from '../../components/Icon';
import { BarChart, Empty, ErrorBox, Kpis, Loading } from '../../components/ui';
import { ReportDocument } from '../../components/ReportDocument';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { downloadCsv } from '../../lib/csv';
import { PLACEHOLDERS } from '../../lib/placeholders';
import { DEFAULT_HEADLINE, DESIGNS } from '../../lib/report';
import { dateDot, num, pct, won } from '../../lib/format';
import { onPopupMessage } from '../../lib/popup';

const dateTime = (iso: string) => {
  const d = new Date(iso);
  return `${dateDot(iso)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
import { CATEGORY_META, PRICES, REPORT_FREE_REVISIONS } from '../../lib/sroi';
import { PaymentCancelled, requestPayment } from '../../lib/payment';

/** 편집 항목 — 순서대로 표시. kind: 한 줄(input) / 여러 줄(textarea) */
const FIELDS: { key: keyof ReportSections; label: string; kind: 'line' | 'text'; max: number; rows?: number; tag: string; help: string; placeholder?: string }[] = [
  { key: 'headline', label: '인사말 제목', kind: 'line', max: 100, tag: '기관 입력', help: `2면 인사말의 큰 제목입니다. 비우면 "${DEFAULT_HEADLINE}"`, placeholder: DEFAULT_HEADLINE },
  { key: 'greeting', label: '인사말', kind: 'text', max: 2000, rows: 5, tag: 'AI 초안 가능', help: '기관장 인사말 (2면). 숫자는 자리 표시로 쓰세요.' },
  { key: 'signer', label: '기관장 서명', kind: 'line', max: 100, tag: '기관 입력', help: '인사말 아래 서명 (직함 · 이름). 비우면 "기관명 + 장"', placeholder: '예) 관장 홍길동' },
  { key: 'intro', label: '기관 소개', kind: 'text', max: 1000, rows: 4, tag: '기관 직접 작성 · AI 초안 가능', help: '표지에 실리는 기관 소개입니다. 표지 공간상 200자 안팎을 권장합니다.' },
  { key: 'highlights', label: '주요 활동과 성과', kind: 'text', max: 2000, rows: 4, tag: '기관 입력', help: '3면 성과 소개 글. 비우면 승인 기록 수치로 자동 작성됩니다.' },
  { key: 'plan', label: '내년 계획', kind: 'text', max: 2000, rows: 4, tag: '기관 입력', help: '줄마다 "시기 | 내용" (최대 4줄 권장). 예) 2027 상반기 | 아동 1:1 돌봄 정원 16명으로 확대' },
];
const SECTION_LABEL = Object.fromEntries(FIELDS.map((f) => [f.key, f.label])) as Record<keyof ReportSections, string>;
const STATUS_LABEL = { DRAFT: ['작성 중 · 결제 전', 'st-gray'], PAID: ['결제 완료', 'st-blue'], PUBLISHED: ['발행 완료', 'st-green'] } as const;

/* ───────── 편집기 ───────── */

function Editor({ report, onChange }: { report: CsrReport; onChange: (r: CsrReport) => void }) {
  const notify = useToast();
  const { session, setOrg } = useAuth();
  const org = session!.org!;
  const editable = report.status !== 'PUBLISHED';
  const [sections, setSections] = useState(report.sections);
  const [memo, setMemo] = useState<Record<AiSection, string>>({ greeting: '', intro: '' });
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    setSections(report.sections);
  }, [report.id, report.sections]);

  const saveSection = async (k: keyof ReportSections) => {
    if (sections[k] === report.sections[k]) return;
    try {
      onChange(await api.reports.update(report.id, { sections: { [k]: sections[k] } }));
    } catch (e) {
      notify(errorMessage(e));
    }
  };
  const ai = async (k: AiSection) => {
    setBusy(k);
    try {
      const { report: r } = await api.reports.aiDraft(report.id, k, memo[k]);
      onChange(r);
      notify(`${SECTION_LABEL[k]} 초안을 만들었습니다. (${r.aiUsage[k]}/3회) 숫자는 집계값으로 자동 채워집니다.`);
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  /** 기관 소개를 기관 기본 소개(organization_profiles.intro)로 저장 → 다음 보고서에 자동으로 채워짐 */
  const saveOrgIntro = async () => {
    setBusy('org-intro');
    try {
      await saveSection('intro');
      setOrg(await api.org.updateProfile({ intro: sections.intro }));
      notify('기관 기본 소개로 저장했습니다. 다음 보고서에도 이 소개가 채워집니다.');
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-2 text-[15px] font-bold">디자인</p>
        <div className="grid grid-cols-3 gap-2">
          {DESIGNS.map((d) => {
            const on = report.theme === d.id;
            return (
              <button
                key={d.id}
                type="button"
                className="rounded-md border px-3 py-3 text-left"
                aria-pressed={on}
                disabled={!editable}
                style={{ borderColor: on ? d.color : 'var(--line)', background: on ? 'var(--white)' : undefined, boxShadow: on ? `inset 0 0 0 1px ${d.color}` : undefined }}
                onClick={async () => {
                  try {
                    onChange(await api.reports.update(report.id, { theme: d.id }));
                  } catch (e) {
                    notify(errorMessage(e));
                  }
                }}
              >
                <span className="flex items-center gap-2 text-[14px] font-bold" style={on ? { color: d.color } : undefined}>
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: d.color }} />
                  {d.name} · {d.title}
                </span>
                <span className="mt-1 block text-[12px] text-muted">{d.desc}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="alert">
        <Icon name="info" small />
        <p className="text-[13px]">
          숫자는 직접 쓰지 말고 자리 표시를 쓰세요: {PLACEHOLDERS.map((p) => <code key={p} className="mx-1 rounded bg-white px-1">{p}</code>)} — 승인 기록 집계값으로 채워집니다. 입력하면 아래 미리보기에 바로 반영됩니다.
        </p>
      </div>
      {FIELDS.map((f) => {
        const isAi = f.key === 'greeting' || f.key === 'intro';
        const common = {
          id: `sec-${f.key}`,
          value: sections[f.key] ?? '',
          maxLength: f.max,
          disabled: !editable,
          placeholder: f.placeholder,
          onBlur: () => saveSection(f.key),
        };
        return (
          <div key={f.key} className="field">
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor={`sec-${f.key}`} style={{ margin: 0 }}>
                {f.label}
                <span className="ml-2 text-[12px] font-normal text-muted">{f.tag}</span>
              </label>
              {f.kind === 'text' && <span className="text-[12px] text-muted">{(sections[f.key] ?? '').length.toLocaleString()} / {f.max.toLocaleString()}자</span>}
            </div>
            {f.kind === 'line' ? (
              <input {...common} onChange={(e) => setSections({ ...sections, [f.key]: e.target.value })} />
            ) : (
              <textarea {...common} rows={f.rows} onChange={(e) => setSections({ ...sections, [f.key]: e.target.value })} />
            )}
            <p className="help">{f.help}</p>
            {f.key === 'intro' && editable && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className="button small" disabled={busy !== null || (sections.intro ?? '').trim() === (org.intro ?? '').trim()} onClick={saveOrgIntro}>
                  <Icon name="check" small />
                  {busy === 'org-intro' ? '저장 중…' : '기관 기본 소개로 저장'}
                </button>
                <span className="text-[12px] text-muted">저장하면 다음에 만드는 보고서에도 이 소개가 채워집니다.</span>
              </div>
            )}
            {isAi && editable && (
              <div className="mt-2 flex gap-2">
                <input
                  aria-label={`${f.label} 담당자 메모`}
                  style={{ minHeight: 40, fontSize: 14 }}
                  placeholder="담당자 메모 (선택) — 예) 올해 처음 청년 봉사단을 운영함"
                  value={memo[f.key as AiSection]}
                  maxLength={300}
                  onChange={(e) => setMemo({ ...memo, [f.key]: e.target.value })}
                />
                <button type="button" className="button small secondary whitespace-nowrap" disabled={busy !== null || report.aiUsage[f.key as AiSection] >= 3} onClick={() => ai(f.key as AiSection)}>
                  <Icon name="sparkle" small />
                  {busy === f.key ? '작성 중…' : `AI 초안 (${3 - report.aiUsage[f.key as AiSection]}회 남음)`}
                </button>
              </div>
            )}
          </div>
        );
      })}
      <p className="text-[12px] text-muted">AI 초안에는 기관 정보와 담당자 메모만 사용하며, 청년 개인정보는 보내지 않습니다. AI 모델은 미정이며 현재는 문장 틀입니다.</p>
    </div>
  );
}

/* ───────── 페이지 ───────── */

function Body() {
  const notify = useToast();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const summary = useAsync(() => api.reports.summary(year), [year]);
  const reports = useAsync(() => api.reports.list(), []);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 편집 중인 본문을 미리보기에 바로 반영 (저장은 입력칸을 벗어날 때)
  const [draft, setDraft] = useState<CsrReport | null>(null);
  const [allDays, setAllDays] = useState(false);
  // 기관이 다른 창(대시보드 · 신청자 확인 창)에서 활동을 승인하면 이 화면으로 돌아올 때 집계를 바로 다시 읽음
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible') summary.reload();
    };
    window.addEventListener('focus', again);
    document.addEventListener('visibilitychange', again);
    const off = onPopupMessage((msg) => msg.type === 'greenstep:recorded' && summary.reload());
    return () => {
      window.removeEventListener('focus', again);
      document.removeEventListener('visibilitychange', again);
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const yearReports = (reports.data ?? []).filter((r) => r.year === year);
  const current = yearReports.find((r) => r.id === currentId) ?? yearReports.find((r) => r.status !== 'PUBLISHED') ?? yearReports[0] ?? null;

  const replace = (r: CsrReport) => {
    reports.setData((list) => {
      const rest = (list ?? []).filter((x) => x.id !== r.id);
      return [r, ...rest].sort((a, b) => b.year - a.year || b.version - a.version);
    });
    setCurrentId(r.id);
    setDraft(null);
  };
  const run = async (fn: () => Promise<CsrReport>, msg: string) => {
    setBusy(true);
    try {
      replace(await fn());
      notify(msg);
    } catch (e) {
      notify(e instanceof PaymentCancelled ? '결제를 취소했습니다.' : errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  /** 결제 창(목업)에서 결제 → 결제 완료 처리 */
  const payReport = (r: CsrReport) =>
    run(async () => {
      const method = await requestPayment('report', `${r.year}년 ESG 경영 보고서 (v${r.version})`, PRICES.report);
      return api.reports.markPaid(r.id, method);
    }, `결제가 완료되었습니다. 이제 발행할 수 있고, 발행 후 ${REPORT_FREE_REVISIONS}번까지 무료로 수정할 수 있습니다.`);

  const exportMonthly = (s: ReportSnapshot) =>
    downloadCsv(
      `${s.orgName}_${s.year}_월별집계.csv`,
      ['월', '승인 기록(건)', '참여 청년(명)', '봉사 시간', '사회적 가치(원)'],
      s.monthly.map((m) => [`${m.month}월`, m.records, m.youth, m.hours, m.value]),
    );
  const exportDaily = (s: ReportSnapshot) =>
    downloadCsv(
      `${s.orgName}_${s.year}_봉사활동내역.csv`,
      ['활동일', '활동', '분야', '참여 청년(명)', '승인 기록(건)', '봉사 시간', '사회적 가치(원)'],
      (s.byDate ?? []).map((d) => [d.date, d.title, CATEGORY_META[d.category].label, d.youth, d.records, d.hours, d.value]),
    );
  const exportActivity = (s: ReportSnapshot) =>
    downloadCsv(
      `${s.orgName}_${s.year}_활동별성과.csv`,
      ['활동', '분야', '참여 청년(명)', '봉사 시간', '사회적 가치(원)'],
      s.byActivity.map((a) => [a.title, CATEGORY_META[a.category].label, a.youth, a.hours, a.value]),
    );

  const s = summary.data;
  // 발행본은 발행 시점 스냅샷, 발행 전은 실시간 집계
  const docSnap = current?.status === 'PUBLISHED' && current.snapshot ? current.snapshot : s;
  const docReport = current && draft?.id === current.id ? draft : current;

  return (
    <div className="flex flex-col gap-8">
      <div className="no-print flex items-center justify-between">
        <div className="flex items-center gap-3">
          <label htmlFor="rep-year" className="font-bold">보고 연도</label>
          <select id="rep-year" className="w-auto" style={{ minHeight: 44 }} value={year} onChange={(e) => { setYear(Number(e.target.value)); setCurrentId(null); setDraft(null); }}>
            {[thisYear, thisYear - 1].map((y) => (
              <option key={y} value={y}>{y}년</option>
            ))}
          </select>
        </div>
        {s && (
          <div className="flex gap-2">
            <button className="button small" onClick={() => exportMonthly(s)}><Icon name="download" small />월별 집계 CSV</button>
            <button className="button small" onClick={() => exportActivity(s)} disabled={s.byActivity.length === 0}><Icon name="download" small />활동별 성과 CSV</button>
            <button className="button small" onClick={() => exportDaily(s)} disabled={!s.byDate?.length}><Icon name="download" small />봉사 활동 내역 CSV</button>
          </div>
        )}
      </div>

      {summary.loading && !s && <Loading />}
      {summary.error && <ErrorBox message={summary.error} onRetry={summary.reload} />}
      {s && (
        <div className="no-print flex flex-col gap-6">
          <Kpis
            items={[
              { label: '창출 사회적 가치', value: won(s.totalValue), unit: '원', note: 'GreenStep 산정값' },
              { label: '봉사 시간', value: num(s.totalHours), unit: '시간' },
              { label: '참여 청년', value: num(s.youthCount), unit: '명', note: '개인정보 없이 인원수만' },
              { label: '기관 승인률', value: pct(s.approvalRate), unit: '', note: `승인 ${s.approvedCount} · 반려 ${s.rejectedCount}` },
            ]}
          />
          <section className="panel">
            <div className="panel-title">
              <h2>월별 사회적 가치</h2>
              <small>{year}년 · 승인 기록 기준 실시간 집계</small>
            </div>
            <BarChart data={s.monthly.map((m) => ({ label: `${m.month}월`, value: m.value }))} format={(v) => `${Math.round(v / 1000) / 10}만`} />
          </section>
          <section className="panel">
            <div className="panel-title">
              <h2>청년 봉사 활동 내역</h2>
              <small>기관이 승인한 기록 · 활동일별 · {dateTime(s.generatedAt)} 기준 · 승인하면 바로 반영 (보고서 4면)</small>
            </div>
            {!s.byDate?.length ? (
              <Empty title={`${year}년에 승인한 봉사 기록이 없습니다`}>
                <p>기관 대시보드 「신청자 봉사 활동 확인」에서 청년의 활동을 승인하면 여기와 보고서에 바로 들어갑니다.</p>
              </Empty>
            ) : (
              <>
                <table className="table" style={{ marginTop: 0 }}>
                  <thead>
                    <tr>
                      <th>활동일</th>
                      <th>활동</th>
                      <th className="num">참여 청년</th>
                      <th className="num">승인 기록</th>
                      <th className="num">봉사 시간</th>
                      <th className="num">사회적 가치</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...s.byDate].reverse().slice(0, allDays ? undefined : 10).map((d) => (
                      <tr key={`${d.date}-${d.activityId ?? d.title}`}>
                        <td className="whitespace-nowrap">{dateDot(d.date)}</td>
                        <td>
                          <span className="st st-blue mr-2">{CATEGORY_META[d.category].label}</span>
                          {d.title}
                        </td>
                        <td className="num">{d.youth}명</td>
                        <td className="num">{d.records}건</td>
                        <td className="num">{num(d.hours)}시간</td>
                        <td className="num font-bold">{won(d.value)}원</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {s.byDate.length > 10 && (
                  <button className="button small mt-3" onClick={() => setAllDays(!allDays)}>
                    {allDays ? '최근 10건만 보기' : `전체 ${s.byDate.length}건 보기`}
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      )}

      <section className="panel no-print">
        <div className="panel-title">
          <h2>ESG 경영 보고서 발행</h2>
          <small>가로형 A4 3면 · 디자인 A·B·C안</small>
        </div>
        <ol className="mb-5 grid grid-cols-4 gap-2 text-[14px]">
          {['① 내용 작성·미리보기', `② 결제 (${won(PRICES.report)}원)`, '③ 발행 · 확인번호 발급', '④ PDF 저장·진위 조회'].map((t, i) => {
            const step = !current ? 0 : current.status === 'DRAFT' ? 0 : current.status === 'PAID' ? 1 : 3;
            return (
              <li key={t} className={`rounded-md border px-3 py-2 ${i <= step ? 'border-primary bg-soft font-bold text-hover' : 'border-line text-muted'}`}>
                {t}
              </li>
            );
          })}
        </ol>
        {reports.loading && !reports.data && <Loading />}
        {reports.error && <ErrorBox message={reports.error} onRetry={reports.reload} />}
        {reports.data && yearReports.length === 0 && (
          <Empty title={`${year}년 보고서가 아직 없습니다`}>
            <p>승인된 활동 기록을 자동 집계하고, 인사말·기관 소개 등은 직접 입력하거나 AI 초안을 받을 수 있습니다.</p>
            <button className="button primary" disabled={busy} onClick={() => run(() => api.reports.create(year), '보고서 작성을 시작했습니다.')}>
              보고서 작성 시작
            </button>
          </Empty>
        )}
        {yearReports.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-2">
            {yearReports.map((r) => (
              <button key={r.id} className="button small" aria-pressed={current?.id === r.id} style={current?.id === r.id ? { borderColor: 'var(--primary)', background: 'var(--soft)' } : undefined} onClick={() => { setCurrentId(r.id); setDraft(null); }}>
                v{r.version} <span className={`st ${STATUS_LABEL[r.status][1]}`}>{STATUS_LABEL[r.status][0]}</span>
                {r.confirmNo && <span className="text-[12px] text-muted">{r.confirmNo}</span>}
              </button>
            ))}
          </div>
        )}
        {current && (
          <div className="grid gap-8" style={{ gridTemplateColumns: 'minmax(0,1fr) 300px' }}>
            <LiveEditor report={current} onChange={replace} onDraft={setDraft} />
            <aside className="flex flex-col gap-3">
              <div className="rounded-lg bg-surface p-4 text-[14px]">
                <p className="font-bold">v{current.version} · {STATUS_LABEL[current.status][0]}</p>
                {current.confirmNo && (
                  <p className="mt-2">
                    확인번호 <strong className="text-[16px]">{current.confirmNo}</strong>
                  </p>
                )}
                {current.publishedAt && <p className="text-muted">발행 {dateDot(current.publishedAt)} · 집계 스냅샷 고정</p>}
                {current.status === 'PUBLISHED' && current.snapshot && s && (s.approvedCount !== current.snapshot.approvedCount || Math.round(s.totalValue) !== Math.round(current.snapshot.totalValue)) && (
                  <p className="mt-2 rounded-md bg-white p-2 text-[13px] text-body">
                    발행 뒤 승인 기록이 바뀌었습니다 (발행본 {current.snapshot.approvedCount}건 → 현재 {s.approvedCount}건). 「수정하기」로 새 버전을 만들면 최신 봉사 기록이 반영됩니다.
                  </p>
                )}
                {current.status === 'DRAFT' && (
                  <p className="mt-1 text-muted">
                    워터마크가 있는 미리보기입니다. {won(PRICES.report)}원을 결제하면 발행할 수 있고, 발행 후 {REPORT_FREE_REVISIONS}번까지 무료로 수정할 수 있습니다.
                  </p>
                )}
                {current.status === 'PAID' && <p className="mt-1 text-muted">발행하면 그 시점 집계가 고정되고 확인번호가 발급됩니다.</p>}
                {current.status !== 'DRAFT' && (
                  <p className="mt-2">
                    무료 수정{' '}
                    <strong>{Math.max(0, REPORT_FREE_REVISIONS - (current.revision ?? 0))} / {REPORT_FREE_REVISIONS}회</strong> 남음
                    {current.revision > 0 && <span className="text-muted"> (이번 버전은 {current.revision}번째 수정)</span>}
                  </p>
                )}
              </div>
              {current.status === 'DRAFT' && (
                <button className="button primary" disabled={busy} onClick={() => payReport(current)}>
                  결제하기 ({won(PRICES.report)}원)
                </button>
              )}
              {current.status === 'PAID' && (
                <button
                  className="button green"
                  disabled={busy || (s?.approvedCount ?? 0) === 0}
                  onClick={() => confirm('발행하면 현재 집계가 스냅샷으로 고정되고 확인번호가 발급됩니다. 이후 수정은 새 버전으로만 가능합니다. 발행할까요?') && run(() => api.reports.publish(current.id), '보고서를 발행했습니다.')}
                >
                  발행하고 확인번호 받기
                </button>
              )}
              {current.status === 'PUBLISHED' && (
                <>
                  <button className="button primary" onClick={() => window.print()}><Icon name="print" />PDF 저장·인쇄</button>
                  {current.revision < REPORT_FREE_REVISIONS ? (
                    <button
                      className="button"
                      disabled={busy}
                      onClick={() => run(() => api.reports.newVersion(current.id), `v${current.version + 1} 새 버전을 만들었습니다. (무료 수정 ${current.revision + 1}/${REPORT_FREE_REVISIONS}회) 발행하면 새 확인번호가 부여됩니다.`)}
                    >
                      수정하기 (무료 {REPORT_FREE_REVISIONS - current.revision}회 남음)
                    </button>
                  ) : (
                    <button
                      className="button"
                      disabled={busy}
                      onClick={() =>
                        confirm(`무료 수정 ${REPORT_FREE_REVISIONS}회를 모두 사용했습니다. 새 버전은 다시 결제(${won(PRICES.report)}원)한 뒤 발행할 수 있습니다. 새 버전을 만들까요?`) &&
                        run(() => api.reports.newVersion(current.id), `v${current.version + 1} 새 버전을 만들었습니다. 결제 후 발행할 수 있습니다.`)
                      }
                    >
                      수정하기 (재결제 필요)
                    </button>
                  )}
                </>
              )}
              {current.status !== 'PUBLISHED' && (
                <button className="button" onClick={() => window.print()}><Icon name="print" />미리보기 인쇄</button>
              )}
              <p className="text-[12px] text-muted">PDF 저장: 인쇄 → PDF로 저장, 용지 A4 가로, 여백 없음, 배경 그래픽 체크.</p>
            </aside>
          </div>
        )}
      </section>

      {docReport && docSnap && (
        <section>
          <h2 className="no-print mb-3 text-lg font-bold">
            {docReport.status === 'PUBLISHED' ? '발행본' : '미리보기'}
            <span className="ml-2 text-[14px] font-normal text-muted">{DESIGNS.find((d) => d.id === docReport.theme)?.name} · {DESIGNS.find((d) => d.id === docReport.theme)?.title}</span>
          </h2>
          <ReportDocument report={docReport} snap={docSnap} />
        </section>
      )}
    </div>
  );
}

/** 입력 중인 본문을 미리보기로 흘려보내는 편집기 (저장은 Editor 가 입력칸을 벗어날 때) */
function LiveEditor({ report, onChange, onDraft }: { report: CsrReport; onChange: (r: CsrReport) => void; onDraft: (r: CsrReport) => void }) {
  return (
    <div
      onInput={(e) => {
        const el = e.target as HTMLInputElement | HTMLTextAreaElement;
        const key = el.id?.startsWith('sec-') ? (el.id.slice(4) as keyof ReportSections) : null;
        if (key && key in report.sections) onDraft({ ...report, sections: { ...report.sections, ...collect(e.currentTarget) } });
      }}
    >
      <Editor report={report} onChange={onChange} />
    </div>
  );
}

/** 편집기 안의 모든 본문 입력칸 값 */
function collect(root: HTMLElement): Partial<ReportSections> {
  const out: Partial<ReportSections> = {};
  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[id^="sec-"]').forEach((el) => {
    out[el.id.slice(4) as keyof ReportSections] = el.value;
  });
  return out;
}

export default function Reports() {
  return (
    <SubPage section="orgReports" title="ESG 경영 보고서" desc="승인된 봉사 기록을 자동 집계해 연간 ESG 경영 보고서를 만들고 확인번호와 함께 발행합니다.">
      <RequireApprovedOrg>
        <Body />
      </RequireApprovedOrg>
    </SubPage>
  );
}
