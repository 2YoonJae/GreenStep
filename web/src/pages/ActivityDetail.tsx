import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { SubPage } from '../components/SubPage';
import { Icon } from '../components/Icon';
import { Calculator, ErrorBox, Loading, ActivityStatusBadge, weightFlagText } from '../components/ui';
import { errorMessage, useAsync } from '../lib/useAsync';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { useSaved } from '../lib/saved';
import { CATEGORY_META, rateOf, socialValue } from '../lib/sroi';
import { dateDot, daysUntil, dday, period, today, won } from '../lib/format';
import { datesBetween, dayLabel, isWeekend, overlaps } from '../lib/dates';
import type { ActivityDetail as Detail } from '../api/types';
import type { ApplicationView } from '../data/types';

/**
 * 참여 날짜 고르기 — 활동 기간 안의 날짜(오늘 이후)를 여러 개 선택. 날짜마다 공고의 하루 활동 시간에 참여.
 * 기관이 이미 확인한 날짜 · 지난 신청 날짜는 고정, 같은 날 시간이 겹치는 다른 신청이 있는 날짜는 고를 수 없음.
 */
function DatePicker({ a, mine, picked, onChange, editable }: { a: Detail; mine: ApplicationView[]; picked: string[]; onChange: (d: string[]) => void; editable: boolean }) {
  const now = today();
  const slot: [string, string] = [a.dailyStartTime ?? '00:00', a.dailyEndTime ?? '23:59'];
  const fixed = new Set([...a.recordedDates, ...a.appliedDates.filter((x) => x.date < now).map((x) => x.date)]);
  const days = useMemo(() => {
    const from = a.activityStartDate > now ? a.activityStartDate : now;
    const set = new Set([...datesBetween(from, a.activityEndDate), ...a.appliedDates.map((x) => x.date)]);
    return [...set].sort();
  }, [a.activityStartDate, a.activityEndDate, a.appliedDates, now]);
  // 같은 날 시간이 겹치는 다른 공고 신청
  const clash = useMemo(() => {
    const map = new Map<string, string>();
    for (const ap of mine) {
      if (ap.activityId === a.id) continue;
      for (const d of ap.dates ?? []) if (overlaps(d.startTime, d.endTime, slot[0], slot[1])) map.set(d.date, `${ap.activity.title} ${d.startTime}~${d.endTime}`);
    }
    return map;
  }, [mine, a.id, slot[0], slot[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = new Set(picked);
  const toggle = (d: string) => onChange(chosen.has(d) ? picked.filter((x) => x !== d) : [...picked, d].sort());
  const selectable = days.filter((d) => d >= now && !fixed.has(d) && !clash.has(d));
  const months = [...new Set(days.map((d) => d.slice(0, 7)))];

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">참여 날짜 선택</h3>
          <p className="mt-1 text-[14px] text-muted">
            활동 기간 안에서 참여할 날짜를 원하는 만큼 고르세요. 날짜마다 {a.dailyStartTime ? `${a.dailyStartTime} ~ ${a.dailyEndTime}` : `회당 ${a.hoursPerSession}시간`} 활동합니다.
          </p>
        </div>
        {editable && selectable.length > 0 && (
          <div className="flex gap-2">
            <button type="button" className="button small" onClick={() => onChange([...new Set([...picked, ...selectable])].sort())}>전체 선택</button>
            <button type="button" className="button small" onClick={() => onChange(picked.filter((d) => fixed.has(d)))}>선택 초기화</button>
          </div>
        )}
      </div>
      {days.length === 0 && <p className="mt-3 text-[14px] text-muted">신청할 수 있는 날짜가 없습니다.</p>}
      {months.map((mo) => (
        <div key={mo} className="mt-4">
          <p className="mb-2 text-[14px] font-bold">{Number(mo.slice(5))}월</p>
          <div className="filters flex flex-wrap gap-2">
            {days.filter((d) => d.startsWith(mo)).map((d) => {
              const lock = fixed.has(d);
              const why = clash.get(d);
              const off = !editable || lock || d < now || Boolean(why);
              return (
                <button
                  key={d}
                  type="button"
                  className="filter"
                  aria-pressed={chosen.has(d)}
                  disabled={off}
                  title={why ? `시간이 겹치는 신청: ${why}` : lock ? '기관이 확인했거나 지난 날짜라 바꿀 수 없습니다' : undefined}
                  style={{ opacity: off && !chosen.has(d) ? 0.45 : 1, color: !chosen.has(d) && isWeekend(d) ? 'var(--danger)' : undefined }}
                  onClick={() => toggle(d)}
                >
                  {dayLabel(d)}
                  {lock && chosen.has(d) && <span className="ml-1 text-[12px]">· 확인됨</span>}
                  {why && <span className="ml-1 text-[12px]">· 시간 겹침</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="mt-3 text-[14px]">
        선택 <strong>{picked.length}일</strong>
        {picked.length > 0 && ` · 총 ${a.hoursPerSession * picked.length}시간 예정`}
        {clash.size > 0 && <span className="text-muted"> · 「시간 겹침」 날짜는 이미 같은 시간대에 다른 봉사를 신청한 날입니다.</span>}
      </p>
    </section>
  );
}

export default function ActivityDetail() {
  const { id = '' } = useParams();
  const { session } = useAuth();
  const navigate = useNavigate();
  const notify = useToast();
  const saved = useSaved();
  const { data: a, error, loading, reload } = useAsync(() => api.activities.get(id), [id, session?.role]);
  const myApps = useAsync(() => (session?.role === 'YOUTH' ? api.applications.mine() : Promise.resolve([])), [session?.role, id]);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    setPicked(a ? a.appliedDates.map((x) => x.date) : []);
  }, [a]);

  if (loading && !a) return <SubPage section="activities" title="활동 상세"><Loading /></SubPage>;
  if (error || !a) return <SubPage section="activities" title="활동 상세"><ErrorBox message={error ?? '활동을 찾을 수 없습니다.'} /></SubPage>;

  const left = daysUntil(a.recruitEndDate);
  const open = a.status === 'RECRUITING' && left >= 0;
  const full = a.applicantCount >= a.capacity;
  const mine = session?.role === 'ORG' && session.org?.id === a.organizationId;
  const ext = a.sourceType === '1365';
  // 계산 값은 공고 값으로 고정: GreenStep 공고 = 기관이 정한 시간·분야·확정 가중치, 1365 공고 = 원문 시간·원문 분야 + 기본 가중치 1.0
  const weight = ext ? 1 : a.weight;
  const value = socialValue(a.hoursPerSession, rateOf(a.category), weight);

  const before = a.appliedDates.map((x) => x.date).join(',');
  const changed = picked.join(',') !== before;
  const run = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      notify(msg);
      reload();
      myApps.reload();
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const apply = () => {
    if (!session) {
      navigate(`/login?next=${encodeURIComponent(`/activities/${a.id}`)}`);
      return;
    }
    if (picked.length === 0) return notify('참여할 날짜를 하나 이상 선택해 주세요.');
    run(
      () => api.applications.apply(a.id, picked),
      a.applied ? `신청 날짜를 ${picked.length}일로 바꿨습니다.` : `${picked.length}일 신청했습니다. 활동 후 기관이 날짜별로 확인·승인하면 봉사 이력서에 반영됩니다.`,
    );
  };
  const cancel = () => confirm('이 활동 신청을 취소할까요? 고른 날짜도 모두 지워집니다.') && run(() => api.applications.cancel(a.id), '신청을 취소했습니다.');
  const youthView = !ext && session?.role !== 'ORG' && session?.role !== 'ADMIN';

  let cta: ReactNode;
  if (a.sourceType === '1365') {
    cta = (
      <>
        <a className="button primary w-full" href={a.externalUrl ?? 'https://www.1365.go.kr'} target="_blank" rel="noreferrer">
          1365 원문에서 신청하기
          <Icon name="arrow" />
        </a>
        <p className="mt-3 text-[13px] text-muted">신청과 담당자 연락처 확인은 1365 자원봉사포털에서 합니다. 활동 후 1365 활동확인서를 「활동 기록 제출」로 올리면 GreenStep 관리자가 확인한 뒤 봉사 이력서에 반영됩니다.</p>
      </>
    );
  } else if (mine) {
    cta = (
      <Link className="button primary w-full" to={`/org/activities/${a.id}/edit`}>
        이 활동 수정하기
      </Link>
    );
  } else if (session?.role === 'ORG' || session?.role === 'ADMIN') {
    cta = <p className="text-[15px] text-muted">{session.role === 'ADMIN' ? '관리자 계정' : '기관 계정'}은 활동을 신청할 수 없습니다.</p>;
  } else if (a.applied) {
    cta = (
      <div className="flex flex-col gap-2">
        {open && (
          <button className="button primary w-full" disabled={busy || !changed || picked.length === 0} onClick={apply}>
            {changed ? `신청 날짜 변경 저장 (${picked.length}일)` : `신청 완료 · ${picked.length}일`}
          </button>
        )}
        <button className="button w-full" disabled={busy || a.recordedDates.length > 0} onClick={cancel}>신청 취소</button>
        {a.recordedDates.length > 0 && <p className="text-[13px] text-muted">기관이 활동을 확인한 신청은 취소할 수 없습니다. 남은 날짜는 위에서 빼고 저장하세요.</p>}
      </div>
    );
  } else {
    cta = (
      <button className="button primary w-full" disabled={busy || !open || full || (Boolean(session) && picked.length === 0)} onClick={apply}>
        {!open ? '모집 마감' : full ? '정원 마감' : !session ? '로그인하고 신청하기' : picked.length ? `선택한 ${picked.length}일 신청하기` : '참여 날짜를 선택하세요'}
      </button>
    );
  }

  return (
    <SubPage section="activities" title="활동 상세">
      <div className="grid gap-10" style={{ gridTemplateColumns: 'minmax(0,1fr) 380px' }}>
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="st st-blue">{CATEGORY_META[a.category].label}</span>
            {a.sourceType === '1365' && <span className="st st-violet">1365 공고</span>}
            {(mine || session?.role === 'ADMIN') && <ActivityStatusBadge status={a.status} />}
            <span className={`st ${open ? (left <= 3 ? 'st-danger' : 'st-green') : 'st-gray'}`}>{open ? `모집 중 · ${dday(a.recruitEndDate)}` : '모집 마감'}</span>
          </div>
          <h2 className="text-[28px] font-bold leading-snug">{a.title}</h2>
          {a.summary && <p className="mt-2 text-body">{a.summary}</p>}

          <dl className="detail-list">
            <div><dt>{ext ? '모집 기관' : '주최 기관'}</dt><dd>{a.orgName}</dd></div>
            <div><dt>활동 지역</dt><dd>{a.address ? `${a.regionName} · ${a.address}` : a.regionName}</dd></div>
            <div><dt>활동 기간</dt><dd>{period(a.activityStartDate, a.activityEndDate)}</dd></div>
            {a.dailyStartTime && <div><dt>하루 활동 시간</dt><dd>매일 {a.dailyStartTime} ~ {a.dailyEndTime} ({a.hoursPerSession}시간) · 기간 안에서 날짜를 골라 신청</dd></div>}
            <div><dt>모집 기간</dt><dd>{dateDot(a.recruitStartDate)} ~ {dateDot(a.recruitEndDate)}</dd></div>
            <div><dt>모집 현황</dt><dd>{a.capacity > 0 ? `${a.applicantCount} / ${a.capacity}명` : `신청 ${a.applicantCount}명`}</dd></div>
            <div><dt>회당 활동 시간</dt><dd>{a.hoursPerSession}시간</dd></div>
            {ext ? (
              <div><dt>1365 분야</dt><dd>{a.sourceCategory || '—'}</dd></div>
            ) : (
              <>
                <div><dt>대상자</dt><dd>{a.targetGroup || '—'}</dd></div>
                <div><dt>수행 업무</dt><dd>{a.tasks || '—'}</dd></div>
                <div><dt>기관 가중치</dt><dd>{a.weight.toFixed(1)}{a.weightStatus === 'CONFIRMED' ? ` · ${weightFlagText(a.weightFlags)}` : a.weightStatus === 'CANDIDATE' ? ' · 가산 신청 중(관리자 확인 전)' : ''}</dd></div>
              </>
            )}
          </dl>
          {ext && (
            <p className="mt-3 text-[13px] text-muted">
              출처: 행정안전부 1365 자원봉사포털 (공공데이터포털 「행정안전부_봉사참여정보서비스」) · 공고번호 {a.externalActivityId} · 2시간마다 갱신
            </p>
          )}

          {a.description && (
            <>
              <h3 className="mb-3 mt-8 text-lg font-bold">활동 내용</h3>
              <p className="whitespace-pre-line leading-relaxed text-body">{a.description}</p>
            </>
          )}

          {youthView && (open || a.applied) && (
            <DatePicker a={a} mine={myApps.data ?? []} picked={picked} onChange={setPicked} editable={open && (Boolean(session) || !a.applied)} />
          )}

        </div>

        <aside className="flex flex-col gap-4">
          <div className="panel">
            <p className="text-[14px] text-muted">1회 참여 시 예상 사회적 가치</p>
            <p className="mt-1 text-[32px] font-bold">
              {won(value)}
              <small className="ml-1 text-base font-normal">원</small>
            </p>
            <p className="calc-formula">
              {a.hoursPerSession}시간 × {won(rateOf(a.category))}원 × {weight.toFixed(1)}
            </p>
            <div className="mt-5">{cta}</div>
            {a.applied && (
              <p className="mt-3 text-[13px] text-green">
                ✓ 신청 완료 · {a.appliedDates.length ? a.appliedDates.map((x) => dateDot(x.date).slice(5)).join(', ') : '날짜 없음'} — 활동 후 기관이 날짜별로 확인·승인하면 봉사 이력서에 바로 반영됩니다.
              </p>
            )}
            <button
              className="button secondary mt-3 w-full"
              onClick={() => saved.toggle(a.id)}
            >
              <Icon name="bookmark" />
              {saved.has(a.id) ? '관심 활동 저장 해제' : '관심 활동 저장'}
            </button>
          </div>
          <Calculator key={a.id} initialHours={a.hoursPerSession} initialCategory={a.category} initialWeight={weight} fixed />
        </aside>
      </div>
    </SubPage>
  );
}
