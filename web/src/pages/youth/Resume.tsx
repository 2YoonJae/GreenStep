import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { ORG_TYPE_LABEL, type Participation, type ResumeActivity, type ResumeDoc, type ResumeRecord } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Icon } from '../../components/Icon';
import { Empty, ErrorBox, Loading } from '../../components/ui';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { CATEGORY_META, PRICES, RESUME_FREE_REISSUES } from '../../lib/sroi';
import { PaymentCancelled, requestPayment } from '../../lib/payment';
import { dateDot, num, pct, won } from '../../lib/format';
import { FEATURED_MAX, resumeActivityKey, resumeByCategory, resumeFeatured, resumeMonths, resumeSummary } from '../../lib/resume';
import '../../styles/resume.css';

/*
 * 봉사 이력서 A4 양식 — 디자인 원본 「청년 봉사 이력서.html」
 *   제1면: 인적사항 · 사회적 가치 요약 · 분야별 비중과 수행 업무
 *   제2면~: 04 기관 승인 봉사활동 기록 — 승인 기록 한 건 = 카드 한 장 (한 면에 5장, 활동일순), 마지막에 합계
 *   마지막 면에 증명 문구와 직인. 그 밖의 면 왼쪽 아래에는 「GreenStep : 청년의 실천을, 사회적 가치로」
 *   03 수행 업무 3열 = 청년이 발급할 때 고른 대표 활동 (doc.featured, 없으면 승인 시간 상위 3개)
 * 내용은 모두 발급본(ResumeDoc, 서버 resume_documents.snapshot)에서 가져옵니다.
 * records 가 없는 예전 발급본은 공고별 묶음 카드(한 면에 4장)로 표시합니다.
 */

const RECORDS_PER_PAGE = 5; // 기록 카드 한 면 장수 (마지막 면은 직인 자리까지 들어가는 높이)
const GROUPS_PER_PAGE = 4; // 예전 발급본(공고별 묶음 카드)
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const weekday = (iso: string) => WEEKDAY[new Date(`${iso}T00:00:00`).getDay()];
const BAR_COLOR = { care: '#1e293b', education: '#256ef4', environment: '#065f46', health: '#64748b' } as const;
const two = (n: number) => String(n).padStart(2, '0');
const month = (iso: string) => dateDot(iso).slice(0, 7);
const FOOT_TEXT = 'GreenStep : 청년의 실천을, 사회적 가치로';

function ActivityCard({ a, no }: { a: ResumeActivity; no: number }) {
  const bonus = Math.round((a.weight - 1) * 10) / 10;
  const gs = a.verifiedBy === 'GREENSTEP'; // 1365 확인서 — GreenStep 관리자 확인
  return (
    <div className="rs-card">
      <div className="rs-card-head">
        <div className="l">
          <span className="rs-no rs-num">No.{two(no)}</span>
          <span className="rs-cat">{CATEGORY_META[a.category].label}</span>
          <h3>{a.title}</h3>
        </div>
        <div className="r rs-num">
          <span>{num(a.hours)}시간</span>
          <span className="bar">|</span>
          <span className="v">{won(a.value)}원</span>
        </div>
      </div>
      <table className="rs-spec" aria-label="활동일시, 활동장소, 확인기관">
        <tbody>
          <tr>
            <th scope="row">활동일시</th>
            <td className="rs-num">
              <b>{a.firstDate === a.lastDate ? dateDot(a.firstDate) : `${dateDot(a.firstDate)} ~ ${dateDot(a.lastDate)}`}</b>
              <span className="sepl">|</span>
              <span className="dim">회당 {a.hoursPerSession.toFixed(1)}시간 × {a.sessions}회 (승인 {num(a.hours)}시간)</span>
            </td>
          </tr>
          <tr>
            <th scope="row">활동장소</th>
            <td>{a.address || '—'}</td>
          </tr>
          <tr>
            <th scope="row">확인기관</th>
            <td>
              <b>{a.orgName}</b>
              <span className="sepl">|</span>
              <span className="dim">{gs ? 'GreenStep 확인 · 승인' : `${a.orgType ? ORG_TYPE_LABEL[a.orgType] : '기관'} · GreenStep 심사 승인 기관`}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div className="rs-body">
        <b>[수행 내용]</b>
        {gs ? a.tasks || '—' : a.description}
        {!gs && (a.targetGroup || a.tasks) && ` 대상: ${a.targetGroup || '—'} · 업무: ${a.tasks || '—'}.`}
      </div>
      <div className="rs-card-foot rs-num">
        <span>
          표준 단가 <b>{won(a.rate)}원</b>
          {!gs && (
            <>
              {' '}· 직무 난이도: <b>{bonus > 0 ? `상 (+${bonus.toFixed(1)})` : '일반 (0.0)'}</b> · <span className="rs-chip">적용 가중치 {a.weight.toFixed(1)}</span>
            </>
          )}
        </span>
        <span>
          <span className="rs-ok">{gs ? '[GreenStep 확인 · 승인]' : '[기관 승인 완료]'}</span> {gs ? '1365 활동확인서 확인' : '기관 담당자 승인'}
          {a.lastApprovedAt ? ` · 최종 ${dateDot(a.lastApprovedAt)}` : ''}
        </span>
      </div>
    </div>
  );
}

/** 04 카드 — 기관 승인 기록 한 건. 장소·기관 유형·업무는 같은 공고(ResumeActivity)에서 */
function RecordCard({ r, a, no }: { r: ResumeRecord; a: ResumeActivity | undefined; no: number }) {
  const bonus = Math.round((r.weight - 1) * 10) / 10;
  const rate = r.rate || (r.hours && r.weight ? r.value / (r.hours * r.weight) : 0);
  const gs = r.verifiedBy === 'GREENSTEP'; // 1365 확인서 — 관리자가 적은 봉사 종류 · 장소 · 확인 기관
  const work = r.work || (a && (a.targetGroup || a.tasks) ? `대상: ${a.targetGroup || '—'} · 업무: ${a.tasks || '—'}` : a?.description || a?.summary || '');
  const place = r.place || a?.address || '—';
  return (
    <div className="rs-card">
      <div className="rs-card-head">
        <div className="l">
          <span className="rs-no rs-num">No.{two(no)}</span>
          <span className="rs-cat">{CATEGORY_META[r.category].label}</span>
          <h3>{r.activityTitle}</h3>
        </div>
        <div className="r rs-num">
          <span>{num(r.hours)}시간</span>
          <span className="bar">|</span>
          <span className="v">{won(r.value)}원</span>
        </div>
      </div>
      <table className="rs-spec" aria-label="활동일시, 활동장소, 확인기관">
        <tbody>
          <tr>
            <th scope="row">활동일시</th>
            <td className="rs-num">
              <b>{dateDot(r.date)} ({weekday(r.date)})</b>
              <span className="sepl">|</span>
              <span className="dim">{r.startTime}–{r.endTime} (승인 {num(r.hours)}시간)</span>
            </td>
          </tr>
          <tr>
            <th scope="row">활동장소</th>
            <td>{place}</td>
          </tr>
          <tr>
            <th scope="row">확인기관</th>
            <td>
              <b>{r.orgName}</b>
              <span className="sepl">|</span>
              <span className="dim">{gs ? 'GreenStep 확인 · 승인' : `${a?.orgType ? ORG_TYPE_LABEL[a.orgType] : '기관'} · GreenStep 심사 승인 기관`}</span>
            </td>
          </tr>
        </tbody>
      </table>
      {work && (
        <div className="rs-body rs-body-1">
          <b>[수행 내용]</b>
          {work}
        </div>
      )}
      <div className="rs-card-foot rs-num">
        <span>
          표준 단가 <b>{won(rate)}원</b>
          {!gs && (
            <>
              {' '}· 직무 난이도: <b>{bonus > 0 ? `상 (+${bonus.toFixed(1)})` : '일반 (0.0)'}</b> · <span className="rs-chip">적용 가중치 {r.weight.toFixed(1)}</span>
            </>
          )}
        </span>
        <span>
          <span className="rs-ok">{gs ? '[GreenStep 확인 · 승인]' : '[기관 승인 완료]'}</span> {gs ? '1365 활동확인서 확인' : '기관 담당자 승인'}
          {r.approvedAt ? ` · ${dateDot(r.approvedAt)}` : ''}
        </span>
      </div>
    </div>
  );
}

type BodyPage = { start: number; records: ResumeRecord[]; groups: ResumeActivity[] };

export function ResumeSheets({ doc }: { doc: ResumeDoc }) {
  const months = resumeMonths(doc);
  const cats = resumeByCategory(doc);
  const tasks = resumeFeatured(doc);
  // 제2면부터 04 카드 면. 승인 기록 한 건 = 카드 한 장 (예전 발급본은 공고별 묶음 카드)
  const records = doc.records ?? [];
  const perRecord = records.length > 0;
  const items = perRecord ? records.length : doc.activities.length;
  const per = perRecord ? RECORDS_PER_PAGE : GROUPS_PER_PAGE;
  const pages: BodyPage[] = [];
  for (let i = 0; i < items; i += per) {
    pages.push({
      start: i,
      records: perRecord ? records.slice(i, i + per) : [],
      groups: perRecord ? [] : doc.activities.slice(i, i + per),
    });
  }
  // 마지막 면에는 합계 줄 + 직인이 들어가므로 기록 카드는 최대 4장 (5장이면 한 장을 다음 면으로)
  const tail = pages.at(-1);
  if (perRecord && tail && tail.records.length === RECORDS_PER_PAGE) {
    const moved = tail.records.pop()!;
    pages.push({ start: tail.start + tail.records.length, records: [moved], groups: [] });
  }
  const activityOf = (id: string | null) => doc.activities.find((a) => a.activityId === id);
  const total = 1 + pages.length;

  return (
    <div className="rs-wrap">
      {/* ── 제1면 ── */}
      <article className="rs-sheet">
        <div>
          <header className="rs-head">
            <div>
              <p className="rs-eyebrow">GREENSTEP VERIFIED VOLUNTEER RESUME</p>
              <h1>봉사 이력서</h1>
              <p className="rs-lead">기관 승인 봉사활동 기록과 사회적 가치(SROI) 환산 결과를 담은 확인 서류</p>
            </div>
            <table className="rs-meta rs-num">
              <tbody>
                <tr><th>확인번호</th><td>{doc.confirmNo}</td></tr>
                <tr><th>발급일자</th><td>{dateDot(doc.issuedAt)}</td></tr>
              </tbody>
            </table>
          </header>

          <section className="rs-sec">
            <div className="rs-sec-head">
              <h2>01. 인적사항</h2>
            </div>
            <table className="rs-tbl">
              <tbody>
                <tr>
                  <th style={{ width: '15%' }}>성명</th>
                  <td style={{ width: '35%' }}><b>{doc.user.name}</b></td>
                  <th style={{ width: '16%' }}>이메일</th>
                  <td style={{ width: '34%' }}>{doc.user.email}</td>
                </tr>
                <tr>
                  <th>학교 · 전공</th>
                  <td>{doc.user.school || '—'}</td>
                  <th>활동 기간</th>
                  <td className="rs-num"><b>{month(doc.periodStart)} ~ {month(doc.periodEnd)} ({months}개월)</b></td>
                </tr>
                <tr>
                  <th style={{ verticalAlign: 'top' }}>활동 요약</th>
                  <td colSpan={3} className="rs-summary">{resumeSummary(doc)}</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="rs-sec">
            <div className="rs-sec-head">
              <h2>02. 사회적 가치(SROI) 요약</h2>
              <span className="rs-note">집계 범위: 기관 승인 기록 {doc.sessions}건</span>
            </div>
            <div className="rs-kpis rs-num">
              <div>
                <p className="rs-kpi-l">창출 사회적 가치</p>
                <p className="rs-kpi-v rs-green">{won(doc.totalValue)}원</p>
                <p className="rs-kpi-s">시간 × 표준 단가 × 가중치</p>
              </div>
              <div>
                <p className="rs-kpi-l">기관 승인 봉사 시간</p>
                <p className="rs-kpi-v">{num(doc.totalHours)}시간</p>
                <p className="rs-kpi-s">{doc.orgCount}개 기관 · {doc.sessions}회</p>
              </div>
              <div>
                <p className="rs-kpi-l">가중치 적용 활동 비중</p>
                <p className="rs-kpi-v">{pct(doc.weightedShare)}</p>
                <p className="rs-kpi-s">직무 난이도(+0.2) 확정 활동</p>
              </div>
              <div>
                <p className="rs-kpi-l">기관 승인률</p>
                <p className="rs-kpi-v">{pct(doc.approvalRate)}</p>
                <p className="rs-kpi-s">승인 {doc.sessions}건 · 반려 {doc.rejectedCount}건</p>
              </div>
            </div>
          </section>

          <section className="rs-sec" style={{ marginBottom: 0 }}>
            <div className="rs-sec-head">
              <h2>03. 분야별 활동 비중과 수행 업무</h2>
              <span className="rs-note">승인 시간 기준</span>
            </div>
            <table className="rs-tbl" style={{ fontSize: 11.5, marginBottom: 14 }}>
              <thead>
                <tr>
                  <th style={{ width: '24%' }}>분야</th>
                  <th style={{ width: '48%' }}>활동 비중</th>
                  <th className="r" style={{ width: '13%' }}>승인 시간</th>
                  <th className="r" style={{ width: '15%' }}>비중</th>
                </tr>
              </thead>
              <tbody>
                {cats.map((c) => (
                  <tr key={c.category}>
                    <td><b>{c.label}</b></td>
                    <td>
                      <div className="rs-bar"><i style={{ width: `${(c.share * 100).toFixed(1)}%`, background: BAR_COLOR[c.category] }} /></div>
                    </td>
                    <td className="r rs-num">{num(c.hours)}h</td>
                    <td className="r rs-num"><b>{pct(c.share)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="rs-tbl rs-tasks">
              <thead>
                <tr>
                  {tasks.map((a, i) => (
                    <th key={i} style={{ width: `${100 / tasks.length}%` }}>수행 업무 {two(i + 1)}. {a.title}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {tasks.map((a, i) => (
                    <td key={i}>
                      <strong>{a.targetGroup || a.orgName} · {CATEGORY_META[a.category].label}</strong>
                      {[a.tasks, a.summary].filter(Boolean).join('. ')}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </section>
        </div>
        <footer className="rs-foot">
          <span>{FOOT_TEXT}</span>
          <b className="rs-num">PAGE 1 / {total}</b>
        </footer>
      </article>

      {/* ── 제2면~ : 04 기관 승인 봉사활동 기록 (승인 기록 전체) ── */}
      {pages.map((page, pi) => {
        const last = pi === pages.length - 1;
        return (
          <article className="rs-sheet" key={pi}>
            <div>
              <header className="rs-p2-head">
                <div>
                  <strong>봉사 이력서</strong>
                  <span className="rs-sep">|</span>
                  <b>{doc.user.name}{doc.user.school ? ` · ${doc.user.school}` : ''}</b>
                </div>
                <div className="rs-num">확인번호 <b>{doc.confirmNo}</b></div>
              </header>
              <section className="rs-sec">
                <div className="rs-sec-head" style={{ marginBottom: 8 }}>
                  <h2>04. 기관 승인 봉사활동 기록{pages.length > 1 ? ` (${pi + 1}/${pages.length})` : ''}</h2>
                  <span className="rs-note">
                    {perRecord
                      ? `No.${two(page.start + 1)}–${two(page.start + page.records.length)} / 총 ${doc.sessions}건 · ${doc.activities.length}개 활동 · 활동일순`
                      : `기관 담당자 승인 완료 (총 ${doc.activities.length}개 활동 · ${doc.sessions}건)`}
                  </span>
                </div>
                {page.records.map((r, i) => (
                  <RecordCard key={r.participationId} r={r} a={activityOf(r.activityId)} no={page.start + i + 1} />
                ))}
                {page.groups.map((a, i) => (
                  <ActivityCard key={a.activityId ?? `${a.title}-${i}`} a={a} no={page.start + i + 1} />
                ))}
                {last && (
                  <div className="rs-total rs-num">
                    <span>합계 · 기관 승인 {doc.sessions}건 · {doc.orgCount}개 기관</span>
                    <span>
                      <b>{num(doc.totalHours)}시간</b>
                      <span className="bar">|</span>
                      <b className="rs-green">{won(doc.totalValue)}원</b>
                    </span>
                  </div>
                )}
              </section>
            </div>
            {last ? (
              <footer className="rs-final">
                <div>
                  <p>위 기록은 각 활동 기관 담당자의 승인 또는 GreenStep의 1365 활동확인서 확인을 거친 GreenStep 확인 기록임을 증명합니다.</p>
                  <p>• 사회적 가치는 기록 제출 시점의 표준 단가와 기관 가중치 스냅샷으로 산정한 추정값이며, 금전 지급을 의미하지 않습니다.</p>
                </div>
                <div className="rs-issuer">
                  <div>
                    <small>검증 및 발급</small>
                    <strong>GreenStep</strong>
                    <small className="rs-num">PAGE {pi + 2} / {total}</small>
                  </div>
                  <div className="rs-seal rs-seal-4" aria-label="홍길동인 직인">
                    <span>홍</span><span>길</span><span>동</span><span>인</span>
                  </div>
                </div>
              </footer>
            ) : (
              <footer className="rs-foot">
                <span>{FOOT_TEXT}</span>
                <b className="rs-num">PAGE {pi + 2} / {total}</b>
              </footer>
            )}
          </article>
        );
      })}
    </div>
  );
}

interface PickGroup {
  key: string;
  title: string;
  orgName: string;
  hours: number;
}

/** 승인 기록을 이력서와 같은 기준(공고, 공고 없으면 활동명|기관명)으로 묶음 — 대표 활동 선택용 */
function pickGroups(approved: Participation[]): PickGroup[] {
  const map = new Map<string, PickGroup>();
  approved.forEach((p) => {
    const key = resumeActivityKey({ activityId: p.activityId, title: p.activityTitle, orgName: p.orgName });
    const g = map.get(key) ?? { key, title: p.activityTitle, orgName: p.orgName, hours: 0 };
    g.hours += p.hours;
    map.set(key, g);
  });
  return [...map.values()].sort((a, b) => b.hours - a.hours);
}

function Body() {
  const notify = useToast();
  const latest = useAsync(() => api.resume.latest(), []);
  const recs = useAsync(() => api.participations.mine(), []);
  const quota = useAsync(() => api.resume.quota(), []);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[] | null>(null); // null = 기본 선택

  if (latest.loading || recs.loading) return <Loading />;
  if (latest.error) return <ErrorBox message={latest.error} onRetry={latest.reload} />;
  if (recs.error) return <ErrorBox message={recs.error} onRetry={recs.reload} />;
  const approved = (recs.data ?? []).filter((p) => p.status === 'APPROVED');
  const issuedIds = new Set(latest.data?.participationIds ?? []);
  const newer = latest.data ? approved.filter((p) => !issuedIds.has(p.id)).length : 0;

  // 03 수행 업무 대표 활동 — 기본은 직전 발급본의 선택, 없으면 승인 시간 상위 3개
  const groups = pickGroups(approved);
  const keys = new Set(groups.map((g) => g.key));
  const prev = (latest.data?.featured ?? []).filter((k) => keys.has(k));
  const selected = picked ?? (prev.length > 0 ? prev : groups.slice(0, FEATURED_MAX).map((g) => g.key));
  const toggle = (key: string) => {
    if (selected.includes(key)) setPicked(selected.filter((k) => k !== key));
    else if (selected.length >= FEATURED_MAX) notify(`대표 활동은 ${FEATURED_MAX}개까지 고를 수 있습니다.`);
    else setPicked([...selected, key]);
  };

  const freeLeft = quota.data?.freeLeft ?? 0;
  const free = freeLeft > 0;
  const issue = async () => {
    if (quota.loading) return;
    if (selected.length === 0) {
      notify('「03. 수행 업무」에 넣을 대표 활동을 1개 이상 골라 주세요.');
      return;
    }
    setBusy(true);
    try {
      // 결제 1번 = 발급 + 재발급 3번 무료. 무료 재발급이 남았으면 결제 창 없이 발급
      const paymentMethod = free ? undefined : await requestPayment('resume', `봉사 이력서 발급 (재발급 ${RESUME_FREE_REISSUES}번 무료 포함)`, PRICES.resume);
      latest.setData(await api.resume.issue({ featured: selected, paymentMethod }));
      setPicked(null);
      quota.reload();
      notify(free ? '무료 재발급으로 봉사 이력서를 새로 발급했습니다. 새 확인번호가 부여되었습니다.' : '결제가 완료되어 봉사 이력서를 발급했습니다. 확인번호가 부여되었습니다.');
    } catch (e) {
      if (!(e instanceof PaymentCancelled)) notify(errorMessage(e));
      else notify('결제를 취소했습니다.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="panel no-print flex items-center gap-6">
        <div className="flex-1">
          <p className="font-bold">기관이 승인한 활동 기록 {approved.length}건이 이력서에 반영됩니다.</p>
          <p className="text-[14px] text-muted">
            {latest.data ? `최근 발급 ${dateDot(latest.data.issuedAt)} · 확인번호 ${latest.data.confirmNo}` : '아직 발급한 이력서가 없습니다.'}
            {newer > 0 && ` · 발급 이후 새로 승인된 기록 ${newer}건 (다시 발급하면 반영)`}
            {latest.data && !latest.data.records?.length && ' · 이 발급본에는 회차별 전체 내역이 없습니다 (새로 발급하면 포함)'}
          </p>
          <p className="text-[13px] text-muted">
            {won(PRICES.resume)}원을 한 번 결제하면 발급하고, 그 뒤 재발급 {RESUME_FREE_REISSUES}번은 무료입니다. 무료 재발급을 다 쓰면 다시 결제합니다.
            {latest.data && (free ? ` 무료 재발급 ${freeLeft}번 남음.` : ' 남은 무료 재발급이 없습니다.')}
          </p>
        </div>
        <button className="button primary" onClick={issue} disabled={busy || quota.loading || approved.length === 0}>
          <Icon name="file" />
          {busy ? (free ? '발급 중…' : '결제·발급 중…') : free ? `무료 재발급 (${freeLeft}번 남음)` : `${latest.data ? '새로 발급' : '이력서 발급'} (${won(PRICES.resume)}원)`}
        </button>
        {latest.data && (
          <button className="button" onClick={() => window.print()}>
            <Icon name="print" />
            PDF 저장·인쇄
          </button>
        )}
      </div>
      {groups.length > 0 && (
        <div className="panel no-print">
          <p className="font-bold">
            「03. 수행 업무」 대표 활동 선택 <span className="text-[14px] font-normal text-muted">({selected.length} / {FEATURED_MAX})</span>
          </p>
          <p className="text-[14px] text-muted">
            이력서 제1면에 넣을 활동을 최대 {FEATURED_MAX}개 고르세요. 고른 순서대로 들어가며, 발급할 때 반영됩니다{latest.data ? ' (바꾸려면 새로 발급)' : ''}.
          </p>
          <div className="mt-4 grid gap-x-6 gap-y-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
            {groups.map((g) => {
              const order = selected.indexOf(g.key);
              return (
                <label key={g.key} className="check">
                  <input type="checkbox" checked={order >= 0} onChange={() => toggle(g.key)} />
                  <span>
                    {order >= 0 && <b className="text-primary">{two(order + 1)}. </b>}
                    {g.title}
                    <span className="ml-2 text-[13px] text-muted">{g.orgName} · {num(g.hours)}시간</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
      {approved.length === 0 && !latest.data && (
        <Empty title="승인된 활동 기록이 없습니다">
          <p>봉사활동에 신청·참여하고 기관 승인을 받으면 봉사 이력서를 발급할 수 있습니다.</p>
          <Link className="button" to="/activities">봉사활동 찾기</Link>
        </Empty>
      )}
      {latest.data && <ResumeSheets doc={latest.data} />}
    </div>
  );
}

export default function Resume() {
  return (
    <SubPage section="resume" title="봉사 이력서 발급" desc="기관이 승인한 활동만으로 만든 이력서를 확인번호와 함께 발급합니다.">
      <RequireRole role="YOUTH">
        <Body />
      </RequireRole>
    </SubPage>
  );
}
