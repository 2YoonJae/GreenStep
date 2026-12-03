import { useEffect, type ReactNode } from 'react';
import type { CsrReport, ReportSnapshot } from '../data/types';
import { CATEGORY_META, BASE_RATE, CARE_RATE } from '../lib/sroi';
import { num, pct, won } from '../lib/format';
import { buildReportView, man, type ReportView } from '../lib/report';
import '../styles/report.css';

/*
 * ESG 경영 보고서 문서 — 원본 시안 PDF(A안 Ocean Corporate · B안 Editorial Mono · C안 Swiss Grid)를 옮긴 가로형 A4 3면
 *   1면 표지(기관 소개) · 2면 인사말 + 하이라이트 · 3면 사회적 가치 성과(월별 · 분야별 · 활동별 · 내년 계획)
 *   + 4면~ 청년 봉사 활동 내역 (기관이 승인한 기록을 활동 · 날짜별로, 청년 이름 없이 인원수만 — 2026-12-03 추가, 한 면 18줄)
 * 수치는 모두 집계 스냅샷(기관 승인 기록), 글은 기관이 쓴 본문. 발행 전에는 워터마크.
 * 원본 대비 변경: 환경 지표·외부 ESG 등급 → GreenStep 지표, 기관장 사진 자리 → 기관명 첫 글자, 예시 수치 → DB 집계
 */

/** 시안 글꼴 (화면 목업과 같은 웹 글꼴). 없으면 시스템 글꼴로 표시 */
const FONT_LINKS = [
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css',
  'https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800&family=Noto+Serif+KR:wght@500;700;900&family=Black+Han+Sans&family=Archivo+Black&family=Inter:wght@600;700&display=swap',
];
function useReportFonts() {
  useEffect(() => {
    FONT_LINKS.forEach((href) => {
      if (document.querySelector(`link[data-report-font="${href}"]`)) return;
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      l.dataset.reportFont = href;
      document.head.appendChild(l);
    });
  }, []);
}

const Wm = ({ on }: { on: boolean }) =>
  on ? (
    <div className="er-wm" aria-hidden="true">
      <span>미리보기 · PREVIEW</span>
    </div>
  ) : null;

const confirmText = (v: ReportView) => (v.confirmNo ? `확인번호 ${v.confirmNo}` : '발행 전 미리보기 · 확인번호 없음');
const isPartial = (v: ReportView, month: number) => {
  const now = new Date();
  return v.year === now.getFullYear() && month === now.getMonth() + 1 && month === v.months[v.months.length - 1]?.month;
};
const initial = (name: string) => name.trim().slice(0, 1);

/* ═════════════ A안 Ocean Corporate ═════════════ */

function DesignA({ v }: { v: ReportView }) {
  const shades = ['#0b2a5b', '#1f80d6', '#42a8f5', '#a6d3fa', '#c9d8ea'];
  const max = Math.max(1, ...v.months.map((m) => m.value));
  return (
    <>
      <section className="er-page er-a ea-cover">
        <svg className="ea-stripes" viewBox="0 0 1123 794" preserveAspectRatio="none" aria-hidden="true">
          <polygon points="585,0 1123,0 1123,794 338,794" fill="#0b2a5b" />
          <polygon points="718,0 852,0 608,794 474,794" fill="#42a8f5" />
          <polygon points="900,0 942,0 698,794 656,794" fill="#e8f2fc" />
        </svg>
        <div className="ea-brand"><i />{v.orgName}</div>
        <div className="ea-std">GreenStep SROI 산정<br />기관 승인 기록 기준</div>
        <p className="ea-eyebrow ea-en">ESG MANAGEMENT REPORT {v.year}</p>
        <h1>청년과 함께<br />잇는 내일</h1>
        <p className="ea-sub">{v.year} {v.orgName} ESG 경영 보고서</p>
        <p className="ea-desc er-clamp" style={{ width: 330, WebkitLineClamp: 6 }}>{v.intro}</p>
        <div className="ea-kpi" style={{ top: 500 }}><small>창출 사회적 가치</small><b className="ea-en">{man(v.totalValue)}<span>만원</span></b></div>
        <div className="ea-kpi" style={{ top: 580 }}><small>기관 승인 봉사 시간</small><b className="ea-en">{num(v.totalHours)}<span>시간</span></b></div>
        <div className="ea-kpi" style={{ top: 660 }}><small>참여 청년</small><b className="ea-en">{num(v.youthCount)}<span>명</span></b></div>
        <nav className="ea-nav ea-en"><span>GREETING</span><span>HIGHLIGHTS</span><span>VALUE</span></nav>
        <Wm on={v.preview} />
      </section>

      <section className="er-page er-a ea-p2">
        <div className="ea-band" />
        <div className="ea-msg-l"><small className="ea-en">GREETING</small><h2>“{v.headline}”</h2></div>
        <p className={`ea-msg-r er-clamp ${v.greetingIsDefault ? 'er-empty' : ''}`} style={{ top: 34, WebkitLineClamp: 5, whiteSpace: 'normal' }}>
          {v.greeting.replace(/\n+/g, ' ')}
        </p>
        <p className="ea-msg-r" style={{ top: 148 }}>— <b>{v.signer}</b></p>
        <h2 className="ea-h-title ea-en">{v.year} ESG Highlights</h2>
        <p className="ea-h-meta">{v.orgName} {v.year} ESG 경영 보고서 · 02</p>
        <div className="ea-cards">
          <div className="ea-card"><small className="ea-en">SOCIAL VALUE</small><p>창출 사회적 가치</p><b className="ea-en">{man(v.totalValue)}<span>만원</span></b><em>{won(v.totalValue)}원 · 시간 × 단가 × 가중치</em></div>
          <div className="ea-card"><small className="ea-en">VOLUNTEER HOURS</small><p>기관 승인 봉사 시간</p><b className="ea-en">{num(v.totalHours)}<span>시간</span></b><em>승인 기록 {num(v.approvedCount)}건 · {v.period}</em></div>
          <div className="ea-card dk"><small className="ea-en">YOUTH</small><p>참여 청년</p><b className="ea-en">{num(v.youthCount)}<span>명</span></b><em>1인당 평균 {num(Math.round(v.avgHoursPerYouth * 10) / 10)}시간</em></div>
          <div className="ea-card dk"><small className="ea-en">PROGRAMS</small><p>운영 봉사활동</p><b className="ea-en">{v.activityCount}<span>개</span></b><em>{v.categoryText}</em></div>
          <div className="ea-card md"><small className="ea-en">DIFFICULTY</small><p>가중치 적용 활동 비중</p><b className="ea-en">{pct(v.weightedShare)}</b><em>직무 난이도(+0.2) 운영자 확정 활동 · 시간 기준</em></div>
          <div className="ea-card hl"><small className="ea-en">VERIFICATION</small><p>기관 승인률</p><b className="ea-en">{pct(v.approvalRate)}</b><em>승인 {v.approvedCount}건 · 반려 {v.rejectedCount}건 · 대기 {v.pendingCount}건 제외</em></div>
        </div>
        <Wm on={v.preview} />
      </section>

      <section className="er-page er-a ea-p3">
        <aside className="ea-side">
          <small className="ea-en">SOCIAL VALUE</small>
          <h2>사회적 가치<br />성과</h2>
          <p className="ea-lead er-clamp">{v.highlights}</p>
          <dl>
            <div><dt>산정식</dt><dd>활동 시간 × 표준 단가 × 기관 가중치</dd></div>
            <div><dt>표준 단가</dt><dd>{won(BASE_RATE)}원 · 돌봄·보육 {won(CARE_RATE)}원</dd></div>
            <div><dt>가중치</dt><dd>1.0~1.5 · 직무 난이도만 적용</dd></div>
            <div><dt>집계 대상</dt><dd>기관 승인(APPROVED) 기록만</dd></div>
          </dl>
        </aside>
        <div className="ea-top"><span className="ea-en">{v.orgName} ESG MANAGEMENT REPORT {v.year}</span><b className="ea-en">03</b></div>
        <div className="ea-box" style={{ left: 320, top: 72, width: 370, height: 430 }}>
          <h3>월별 사회적 가치<span>{v.period}</span></h3>
          {v.months.map((m) => (
            <div className="ea-hbar" key={m.month}>
              <span>{m.month}월</span>
              <i style={{ width: `${((m.value / max) * 100).toFixed(1)}%`, background: m.month === v.peakMonth && m.value > 0 ? '#0b2a5b' : m.month >= 9 ? '#8fa6c8' : '#c9d8ea' }} />
              <b className="ea-en">{man(m.value)}만원</b>
            </div>
          ))}
        </div>
        <div className="ea-box" style={{ left: 706, top: 72, right: 48, height: 176 }}>
          <h3>분야별 사회적 가치 비중</h3>
          <div className="ea-stack">{v.byCategory.map((c, i) => <i key={c.category} style={{ width: `${(c.share * 100).toFixed(1)}%`, background: shades[i] }} />)}</div>
          <div className="ea-legend">{v.byCategory.map((c) => <span key={c.category}>{c.label} <b>{pct(c.share)}</b></span>)}</div>
        </div>
        <div className="ea-box ea-road" style={{ left: 706, top: 262, right: 48, height: 240 }}>
          <h3>내년 계획</h3>
          {v.plan.slice(0, 6).map((p, i) => <div key={i}><b>{p.when}</b><span>{p.what}</span></div>)}
          {v.plan.length === 0 && v.preview && <p className="er-empty" style={{ marginTop: 12, fontSize: 12 }}>내년 계획을 입력하면 표시됩니다.</p>}
        </div>
        <div className="ea-box" style={{ left: 320, top: 516, right: 48, height: 238 }}>
          <h3>활동별 성과<span>사회적 가치 순</span></h3>
          <table className="ea-acts">
            <thead><tr><th>활동</th><th>분야</th><th className="r">참여 청년</th><th className="r">시간</th><th className="r">사회적 가치(원)</th></tr></thead>
            <tbody>
              {v.byActivity.slice(0, 6).map((a, i) => (
                <tr key={i}><td>{a.title}</td><td>{CATEGORY_META[a.category].label}</td><td className="r">{a.youth}명</td><td className="r">{num(a.hours)}</td><td className="r"><b>{won(a.value)}</b></td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ea-note">* {confirmText(v)} · GreenStep 확인번호 조회(/verify)에서 진위 확인 · 집계 기준 {v.generatedAt} · v{v.version}</p>
        <Wm on={v.preview} />
      </section>
    </>
  );
}

/* ═════════════ B안 Editorial Mono ═════════════ */

function DesignB({ v }: { v: ReportView }) {
  const head = (sec: string, no: string) => (
    <div className="eb-runhead"><span>{sec}</span><span>{v.orgName} {v.year} ESG 경영 보고서</span><span>{no}</span></div>
  );
  const foot = (
    <div className="eb-runfoot">
      <span>* 기관 승인(APPROVED) 기록 기준 · GreenStep SROI 산정 · 집계 {v.generatedAt}</span>
      <span>{confirmText(v)} · v{v.version}</span>
    </div>
  );
  const max = Math.max(1, ...v.months.map((m) => m.value));
  const tones = ['#111', '#555', '#c8331f', '#e38a7d'];
  return (
    <>
      <section className="er-page er-b eb-cover">
        <div className="eb-runhead"><b>{v.orgName}</b><span>VOL. {String(v.version).padStart(2, '0')} — {v.year}</span><span>ESG MANAGEMENT REPORT</span></div>
        <h1 className="eb-display">함께한<br />시간<span className="eb-dot">.</span></h1>
        <div className="eb-vr" />
        <div className="eb-toc">
          <small>IN THIS ISSUE</small>
          <ol>
            <li><span className="eb-serif">01</span><div><b>Greeting</b><em>기관 인사말 · 한 해의 의미</em></div></li>
            <li><span className="eb-serif">02</span><div><b>Highlights</b><em>{v.year} 사회적 가치 하이라이트</em></div></li>
            <li><span className="eb-serif">03</span><div><b>Social Value</b><em>월별 · 분야별 · 활동별 성과</em></div></li>
            <li><span className="eb-serif">04</span><div><b>Next</b><em>내년 계획</em></div></li>
          </ol>
        </div>
        <div className="eb-tile"><small>창출 사회적 가치 ({v.period})</small><b className="eb-serif">{man(v.totalValue)}<span>만원</span></b></div>
        <p className="eb-sub eb-serif">{v.year} ESG 경영 보고서</p>
        <p className="eb-desc er-clamp">{v.intro}</p>
        <div className="eb-runfoot"><span>GreenStep SROI 산정 · 기관 승인 기록 기준</span><span>{confirmText(v)}</span></div>
        <Wm on={v.preview} />
      </section>

      <section className="er-page er-b eb-p2">
        {head('01 — GREETING', '02')}
        <div className="eb-col-l">
          <small>GREETING</small>
          <h2 className="eb-serif">“{v.headline}”</h2>
          <p className={`eb-body er-clamp ${v.greetingIsDefault ? 'er-empty' : ''}`}>{v.greeting}</p>
          <div className="eb-sign"><i className="eb-serif">{initial(v.orgName)}</i><div><small>{v.orgTypeLabel}</small><b>{v.signer}</b></div></div>
        </div>
        <div className="eb-vr" />
        <div className="eb-col-r">
          <header><h2 className="eb-serif">{v.year} 하이라이트</h2><span>{v.period}</span></header>
          <div className="eb-row"><span className="k">S</span><p>창출 사회적 가치 <em>· 시간 × 단가 × 가중치</em></p><b className="eb-serif">{man(v.totalValue)}<span>만원</span></b></div>
          <div className="eb-row"><span className="k">S</span><p>기관 승인 봉사 시간 <em>· 승인 {num(v.approvedCount)}건</em></p><b className="eb-serif">{num(v.totalHours)}<span>시간</span></b></div>
          <div className="eb-row"><span className="k g">S</span><p>참여 청년 <em>· 1인당 {num(Math.round(v.avgHoursPerYouth * 10) / 10)}시간</em></p><b className="eb-serif">{num(v.youthCount)}<span>명</span></b></div>
          <div className="eb-row"><span className="k g">S</span><p>운영 봉사활동 <em>· {v.categoryText}</em></p><b className="eb-serif">{v.activityCount}<span>개</span></b></div>
          <div className="eb-row"><span className="k g">G</span><p>가중치 적용 활동 비중 <em>· 직무 난이도 확정</em></p><b className="eb-serif">{pct(v.weightedShare)}</b></div>
          <div className="eb-row"><span className="k g">G</span><p>기관 승인률 <em>· 반려 {v.rejectedCount}건</em></p><b className="eb-serif red">{pct(v.approvalRate)}</b></div>
        </div>
        {foot}
        <Wm on={v.preview} />
      </section>

      <section className="er-page er-b eb-p3">
        {head('02 — SOCIAL VALUE', '03')}
        <h1 className="eb-display">사회적 가치<span className="eb-dot">.</span></h1>
        <p className="eb-lead er-clamp">{v.highlights}</p>
        <div className="eb-col-l">
          <div className="eb-blk">
            <h3>월별 사회적 가치<span>만원</span></h3>
            <div className="eb-bars" style={{ gridTemplateColumns: `repeat(${v.months.length}, 1fr)` }}>
              {v.months.map((m, i) => {
                const cls = isPartial(v, m.month) ? 'r' : m.month === v.peakMonth && m.value > 0 ? 'k' : i >= 5 ? 'd' : '';
                return (
                  <div key={m.month}><em>{man(m.value)}</em><i className={cls} style={{ height: Math.max(4, (m.value / max) * 190) }} /><span>{m.month}월</span></div>
                );
              })}
            </div>
            <p className="eb-cap">집계 기준일({v.generatedAt})까지의 기관 승인분이며, 승인 대기 {v.pendingCount}건은 제외했습니다.</p>
          </div>
          <div className="eb-blk">
            <h3>분야별 비중</h3>
            <div className="eb-stack">
              {v.byCategory.map((c, i) => (
                <i key={c.category} style={{ width: `${(c.share * 100).toFixed(1)}%`, background: tones[i] }}>{c.share > 0.14 ? `${c.label} ${Math.round(c.share * 100)}%` : ''}</i>
              ))}
            </div>
            <p className="eb-cap">{v.byCategory.map((c) => `${c.label} ${Math.round(c.share * 100)}%`).join(' · ')} (사회적 가치 기준)</p>
          </div>
        </div>
        <div className="eb-vr" />
        <div className="eb-col-r">
          <div className="eb-blk">
            <h3>활동별 성과</h3>
            <table className="eb-acts">
              <tbody>
                {v.byActivity.slice(0, 6).map((a, i) => (
                  <tr key={i}><td>{a.title}</td><td className="r">{a.youth}명 · {num(a.hours)}시간</td><td className="r"><b>{won(a.value)}원</b></td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="eb-blk eb-road">
            <h3>내년 계획</h3>
            {v.plan.slice(0, 4).map((p, i) => <div key={i}><b className="eb-serif">{p.when}</b><span>{p.what}</span></div>)}
            {v.plan.length === 0 && v.preview && <p className="er-empty" style={{ marginTop: 10, fontSize: 12 }}>내년 계획을 입력하면 표시됩니다.</p>}
          </div>
        </div>
        {foot}
        <Wm on={v.preview} />
      </section>
    </>
  );
}

/* ═════════════ C안 Swiss Grid ═════════════ */

function DesignC({ v }: { v: ReportView }) {
  const tile = (cls: string, label: string, value: ReactNode, unit: string, sub: string) => (
    <div className={`ec-cell ${cls}`}>
      <span className="ec-lbl">{label}</span>
      <b className="ec-big ec-xl">{value}{unit && <span>{unit}</span>}</b>
      <p className="ec-sub">{sub}</p>
    </div>
  );
  const max = Math.max(1, ...v.months.map((m) => m.value));
  const cols = { gridTemplateColumns: `repeat(${v.months.length}, 1fr)` };
  const road = [...v.plan.slice(0, 4), ...Array.from({ length: Math.max(0, 4 - v.plan.length) }, () => null)];
  return (
    <>
      <section className="er-page er-c ec-cover">
        <div className="ec-cell" style={{ gridColumn: '1/3' }}><b style={{ fontSize: 22, fontWeight: 900 }}>{v.orgName}</b></div>
        <div className="ec-cell ec-lbl ec-in">ESG Management<br />Report</div>
        <div className="ec-cell nr ec-lbl ec-in">GreenStep SROI<br />기관 승인 기록 기준</div>
        <div className="ec-cell" style={{ gridColumn: '1/4', gridRow: '2/3' }}>
          <span className="ec-year ec-xl">{v.year}</span>
          <h1>ESG 경영 보고서</h1>
          <p className="ec-desc er-clamp">{v.intro}</p>
        </div>
        <div style={{ gridColumn: 4, gridRow: '2/3', display: 'grid', gridTemplateRows: '1fr 1fr', borderBottom: '1.5px solid #000' }}>
          <div className="ec-cell nr ec-blue"><span className="ec-lbl ec-in">Social Value</span><b className="ec-big ec-xl">{man(v.totalValue)}<span>만원</span></b></div>
          <div className="ec-cell nr nb"><span className="ec-lbl ec-in">Volunteer Hours</span><b className="ec-big ec-xl">{num(v.totalHours)}<span>시간</span></b></div>
        </div>
        {['Greeting', 'Highlights', 'Social Value', 'Next'].map((t, i) => (
          <div key={t} className={`ec-cell nb ec-sec ${i === 3 ? 'nr' : ''}`}><b className="ec-xl">0{i + 1}</b><p>{t}</p></div>
        ))}
        <Wm on={v.preview} />
      </section>

      <section className="er-page er-c ec-p2">
        <div className="ec-cell nr ec-top ec-in"><span>01 Greeting</span><span>{v.orgName} ESG Management Report {v.year}</span><span>02</span></div>
        <div className="ec-cell nb ec-msg">
          <small className="ec-in">GREETING</small>
          <h2>{v.headline}</h2>
          <div className={`ec-cols ${v.greetingIsDefault ? 'er-empty' : ''}`}>{v.greeting}</div>
          <div className="ec-sign"><i>{initial(v.orgName)}</i><div><small>{v.orgTypeLabel}</small><b>{v.signer}</b></div></div>
        </div>
        {tile('ec-blue', 'S · 창출 사회적 가치', man(v.totalValue), '만원', `${won(v.totalValue)}원 · ${v.period}`)}
        {tile('nr', 'S · 기관 승인 봉사 시간', num(v.totalHours), '시간', `승인 기록 ${num(v.approvedCount)}건`)}
        {tile('', 'S · 참여 청년', num(v.youthCount), '명', `1인당 평균 ${num(Math.round(v.avgHoursPerYouth * 10) / 10)}시간`)}
        {tile('nr', 'S · 운영 봉사활동', v.activityCount, '개', v.categoryText)}
        {tile('nb', 'G · 가중치 적용 활동 비중', pct(v.weightedShare), '', '직무 난이도 확정 활동 · 시간 기준')}
        {tile('nb nr ec-black', 'G · 기관 승인률', pct(v.approvalRate), '', `승인 ${v.approvedCount} · 반려 ${v.rejectedCount} · 대기 ${v.pendingCount} 제외`)}
        <Wm on={v.preview} />
      </section>

      <section className="er-page er-c ec-p3">
        <div className="ec-cell nr ec-top ec-in"><span>03 Social Value</span><span>SROI · 시간 × 단가 × 가중치</span><span>03</span></div>
        <div className="ec-cell" style={{ gridColumn: '1/3' }}><h1>사회적 가치<br />성과</h1></div>
        <div className="ec-cell nr" style={{ gridColumn: '3/5' }}><p className="ec-lead er-clamp">{v.highlights}</p></div>
        <div className="ec-cell" style={{ gridColumn: '1/4' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><b className="ec-lbl">월별 사회적 가치</b><span className="ec-lbl" style={{ fontWeight: 500 }}>만원 · {v.period}</span></div>
          <div className="ec-chart" style={cols}>
            {v.months.map((m) => {
              const cls = isPartial(v, m.month) ? 'o' : m.month === v.peakMonth && m.value > 0 ? 'b' : '';
              return (
                <div key={m.month}>
                  <em className="ec-in" style={cls ? { color: '#1546ff' } : undefined}>{man(m.value)}</em>
                  <i className={cls} style={{ height: Math.max(4, (m.value / max) * 210) }} />
                </div>
              );
            })}
          </div>
          <div className="ec-xaxis" style={cols}>{v.months.map((m) => <span key={m.month} className="ec-in">{m.month}월</span>)}</div>
        </div>
        <div className="ec-cell nr">
          <b className="ec-lbl">분야별 비중</b>
          <div className="ec-list" style={{ marginTop: 8 }}>{v.byCategory.map((c) => <div key={c.category}><span>{c.label}</span><b>{Math.round(c.share * 100)}%</b></div>)}</div>
          <b className="ec-lbl" style={{ marginTop: 18 }}>활동별 상위</b>
          <div className="ec-list" style={{ marginTop: 8 }}>{v.byActivity.slice(0, 4).map((a, i) => <div key={i}><span title={a.title}>{a.title}</span><b>{man(a.value)}만</b></div>)}</div>
          <p className="ec-sub" style={{ marginTop: 'auto', opacity: 0.7 }}>{confirmText(v)}<br />GreenStep /verify 에서 진위 확인 · v{v.version}</p>
        </div>
        {road.map((p, i) => (
          <div key={i} className={`ec-cell nb ec-road ${i === 3 ? 'nr ec-blue' : ''}`}>
            <b className="ec-xl">{p?.when || (i === 0 && !p && v.preview ? '내년 계획' : '')}</b>
            <p>{p ? p.what : i === 0 && v.preview ? '입력하면 표시됩니다.' : ''}</p>
          </div>
        ))}
        <Wm on={v.preview} />
      </section>
    </>
  );
}

/* ═════════════ 4면~ 청년 봉사 활동 내역 ═════════════ */

const LOG_ROWS = 18; // 한 면에 들어가는 줄 수

function LogPages({ v, theme }: { v: ReportView; theme: 'A' | 'B' | 'C' }) {
  if (v.byDate.length === 0) return null;
  const pages: (typeof v.byDate)[] = [];
  for (let i = 0; i < v.byDate.length; i += LOG_ROWS) pages.push(v.byDate.slice(i, i + LOG_ROWS));
  const sum = v.byDate.reduce((acc, d) => ({ records: acc.records + d.records, hours: acc.hours + d.hours, value: acc.value + d.value }), { records: 0, hours: 0, value: 0 });
  const days = new Set(v.byDate.map((d) => d.date)).size;
  return (
    <>
      {pages.map((rows, i) => (
        <section key={i} className={`er-page er-log er-log-${theme.toLowerCase()}`}>
          <header>
            <div>
              <small className="er-log-en">04 VOLUNTEER LOG{pages.length > 1 ? ` · ${i + 1}/${pages.length}` : ''}</small>
              <h2>청년 봉사 활동 내역</h2>
            </div>
            <p>
              {v.orgName} {v.year} ESG 경영 보고서 · {String(4 + i).padStart(2, '0')}
              <br />
              기관이 승인한 봉사 기록 · 활동일별 · 청년 개인정보 없이 인원수만
            </p>
          </header>
          {i === 0 && (
            <div className="er-log-sum">
              <span>활동일<b>{days}일</b></span>
              <span>승인 기록<b>{num(sum.records)}건</b></span>
              <span>봉사 시간<b>{num(Math.round(sum.hours * 10) / 10)}시간</b></span>
              <span>사회적 가치<b>{won(sum.value)}원</b></span>
            </div>
          )}
          <table>
            <thead>
              <tr><th>활동일</th><th>활동</th><th>분야</th><th className="r">참여 청년</th><th className="r">승인 기록</th><th className="r">봉사 시간</th><th className="r">사회적 가치(원)</th></tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={`${d.date}-${d.activityId ?? d.title}`}>
                  <td className="r" style={{ textAlign: 'left' }}>{d.date.replace(/-/g, '.')}</td>
                  <td className="t" title={d.title}>{d.title}</td>
                  <td>{CATEGORY_META[d.category].label}</td>
                  <td className="r">{d.youth}명</td>
                  <td className="r">{d.records}건</td>
                  <td className="r">{num(d.hours)}시간</td>
                  <td className="r"><b>{won(d.value)}</b></td>
                </tr>
              ))}
            </tbody>
            {i === pages.length - 1 && (
              <tfoot>
                <tr><td colSpan={4}>합계</td><td className="r">{num(sum.records)}건</td><td className="r">{num(Math.round(sum.hours * 10) / 10)}시간</td><td className="r">{won(sum.value)}</td></tr>
              </tfoot>
            )}
          </table>
          <p className="er-log-note"><span>* 시간 × 표준 단가 × 기관 가중치(기록 시점 스냅샷) · 집계 기준 {v.generatedAt}</span><span>{confirmText(v)} · v{v.version}</span></p>
          <Wm on={v.preview} />
        </section>
      ))}
    </>
  );
}

/** 보고서 문서 3면 (+ 활동 내역 면). report.theme 으로 디자인 선택 (A/B/C) */
export function ReportDocument({ report, snap }: { report: CsrReport; snap: ReportSnapshot }) {
  useReportFonts();
  const v = buildReportView(report, snap);
  const theme = report.theme === 'B' || report.theme === 'C' ? report.theme : 'A';
  return (
    <div className="er-wrap">
      {theme === 'B' ? <DesignB v={v} /> : theme === 'C' ? <DesignC v={v} /> : <DesignA v={v} />}
      <LogPages v={v} theme={theme} />
    </div>
  );
}
