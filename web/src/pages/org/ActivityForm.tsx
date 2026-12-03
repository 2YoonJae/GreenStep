import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api';
import {
  REGION_CODE,
  REGIONS,
  regionOfCode,
  type ActivityDetailsInput,
  type ActivityInput,
  type Category,
  type Region,
  type WeightFlags,
} from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireApprovedOrg } from '../../components/Guards';
import { ErrorBox, Loading } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/useAsync';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { judgeDifficulty } from '../../lib/difficulty';
import { CATEGORY_META, CATEGORIES, hoursBetween, rateOf, socialValue, WEIGHT_RULES, weightOf } from '../../lib/sroi';
import { period as periodText, today, won } from '../../lib/format';

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** "10:00" + 3시간 → "13:00" */
const plus = (hhmm: string, h: number) => {
  const t = Math.min(23 * 60 + 30, Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) + Math.round(h * 60));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** 기관 주소 "서울 마포구 배움길 34" → 시·도 '서울', 지역명 '서울 마포구' (첫 입력 기본값) */
function guessRegion(address: string): { region: Region; regionName: string } {
  const [first = '', second = ''] = address.trim().split(/\s+/);
  const region = REGIONS.find((r) => first.startsWith(r)) ?? '서울';
  return { region, regionName: region && second ? `${region} ${second}` : region };
}

/**
 * 공고 등록 폼 — 입력 칸이 테이블 컬럼과 1:1 로 대응합니다.
 *   activities       : title · category · description · recruit_start_date · recruit_end_date · capacity
 *                      activity_start_date · activity_end_date · region_code · region_name · address · status
 *   activity_details : summary · daily_start_time · daily_end_time(하루 활동 시간 → hours_per_session) · target_group · tasks
 *                      weight_difficulty · weight_shortage · weight_vulnerable · weight_note (가산 항목 '신청')
 * 서버가 정하는 값: activity_id · organization_id · source_type(GREENSTEP) · external_* · applicant_count ·
 *                   weight · weight_status · difficulty_reason · view_count · created_at · updated_at
 * 게시를 요청하면 관리자 승인 대기 → 관리자가 승인하면 게시되고 가산 항목(가중치)이 확정됩니다.
 * 모집 중 공고도 가산 항목을 바꿀 수 있고, 바꾸면 관리자가 다시 확정하기 전까지 가중치 1.0 (공고는 계속 게시).
 * 청년은 활동 기간 안에서 날짜를 여러 개 골라 신청하고, 날짜마다 하루 활동 시간에 참여합니다.
 */
function Body() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { session } = useAuth();
  const org = session!.org!;
  const navigate = useNavigate();
  const notify = useToast();
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState<{ applicantCount: number; weight: number; recruiting: boolean; reviewReason: string | null; flags: WeightFlags; weightStatus: string }>({
    applicantCount: 0, weight: 1, recruiting: false, reviewReason: null, flags: { difficulty: false, shortage: false, vulnerable: false }, weightStatus: 'NONE',
  });
  const start = guessRegion(org.address);
  const [f, setF] = useState<ActivityInput>({
    title: '', description: '', category: 'care',
    recruitStartDate: today(), recruitEndDate: addDays(today(), 7), capacity: 10,
    activityStartDate: addDays(today(), 14), activityEndDate: addDays(today(), 28),
    regionCode: REGION_CODE[start.region], regionName: start.regionName, address: org.address,
    status: 'RECRUITING',
    details: { summary: '', hoursPerSession: 3, dailyStartTime: '10:00', dailyEndTime: '13:00', targetGroup: '', tasks: '', weightFlags: { difficulty: false, shortage: false, vulnerable: false }, weightNote: '' },
  });

  useEffect(() => {
    if (!id) return;
    api.org
      .activity(id)
      .then((a) => {
        setF({
          title: a.title, description: a.description, category: a.category,
          recruitStartDate: a.recruitStartDate, recruitEndDate: a.recruitEndDate, capacity: a.capacity,
          activityStartDate: a.activityStartDate, activityEndDate: a.activityEndDate,
          regionCode: a.regionCode, regionName: a.regionName, address: a.address,
          status: a.status === 'DRAFT' ? 'DRAFT' : 'RECRUITING',
          details: {
            summary: a.summary, hoursPerSession: a.hoursPerSession,
            dailyStartTime: a.dailyStartTime ?? '10:00', dailyEndTime: a.dailyEndTime ?? plus('10:00', a.hoursPerSession),
            targetGroup: a.targetGroup, tasks: a.tasks,
            weightFlags: { ...a.weightFlags }, weightNote: a.weightNote ?? '',
          },
        });
        setLocked({
          applicantCount: a.applicantCount, weight: a.weight, recruiting: a.status === 'RECRUITING',
          // 공고 반려 사유 · 모집 중 공고의 가중치 신청 반려 사유
          reviewReason: a.status === 'REJECTED' || (a.status === 'RECRUITING' && a.reviewReason?.startsWith('[가중치')) ? a.reviewReason : null,
          flags: { ...a.weightFlags }, weightStatus: a.weightStatus,
        });
      })
      .catch((e) => setLoadError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <Loading />;
  if (loadError) return <ErrorBox message={loadError} />;

  const set = <K extends keyof ActivityInput>(k: K, v: ActivityInput[K]) => setF((p) => ({ ...p, [k]: v }));
  const setD = <K extends keyof ActivityDetailsInput>(k: K, v: ActivityDetailsInput[K]) => setF((p) => ({ ...p, details: { ...p.details, [k]: v } }));
  const d = f.details;
  const region = regionOfCode(f.regionCode);
  const judge = judgeDifficulty(d);
  const hours = hoursBetween(d.dailyStartTime, d.dailyEndTime); // 하루 활동 시간 = 회당 활동 시간
  const requestedWeight = weightOf(d.weightFlags);
  // 모집 중 공고: 가산 항목이 그대로면 확정 가중치 유지, 바꾸면 관리자 재확인 전까지 1.0
  const flagsChanged = (Object.keys(WEIGHT_RULES) as (keyof WeightFlags)[]).some((k) => d.weightFlags[k] !== locked.flags[k]);
  const keepConfirmed = locked.recruiting && !flagsChanged && locked.weightStatus === 'CONFIRMED';
  const weightNow = keepConfirmed ? locked.weight : 1;
  const value = socialValue(hours, rateOf(f.category), weightNow);
  const anyFlag = d.weightFlags.difficulty || d.weightFlags.shortage || d.weightFlags.vulnerable;
  const setFlag = (k: keyof WeightFlags, v: boolean) => setD('weightFlags', { ...d.weightFlags, [k]: v });

  /** 시·도를 바꾸면 지역명의 시·도 부분도 맞춰 줌 */
  const changeRegion = (r: Region) => {
    const prev = region && f.regionName.startsWith(region) ? f.regionName.slice(region.length).trim() : '';
    setF((p) => ({ ...p, regionCode: REGION_CODE[r], regionName: prev ? `${r} ${prev}` : r }));
  };

  const save = async (status: ActivityInput['status']) => {
    setError('');
    if (!f.title.trim()) return setError('활동명을 입력해 주세요.');
    if (f.recruitStartDate > f.recruitEndDate) return setError('모집 시작일은 모집 마감일 이전이어야 합니다.');
    if (f.activityStartDate > f.activityEndDate) return setError('활동 종료일은 활동 시작일 이후여야 합니다.');
    if (f.recruitEndDate > f.activityEndDate) return setError('모집 마감일은 활동 종료일 이전이어야 합니다.');
    if (!f.regionName.trim()) return setError('지역명을 입력해 주세요.');
    if (!(hours >= 0.5 && hours <= 12)) return setError('하루 활동 시간은 0.5~12시간이어야 합니다. 종료 시간이 시작 시간보다 늦은지 확인해 주세요.');
    if (!d.targetGroup.trim() || !d.tasks.trim()) return setError('대상자와 수행 업무를 입력해 주세요. 가중치 판단에 사용됩니다.');
    if (anyFlag && !d.weightNote.trim()) return setError('가산 항목을 신청하려면 신청 사유를 입력해 주세요.');
    setBusy(true);
    try {
      const input: ActivityInput = { ...f, status, details: { ...d, hoursPerSession: hours } };
      if (editing) await api.org.updateActivity(id!, input);
      else await api.org.createActivity(input);
      notify(
        status === 'DRAFT'
          ? '임시저장했습니다. 기관에게만 보입니다.'
          : locked.recruiting
            ? flagsChanged
              ? '공고를 수정했습니다. 바뀐 가산 항목은 GreenStep 관리자가 다시 확인한 뒤 가중치에 반영됩니다.'
              : '공고를 수정했습니다.'
            : '게시를 요청했습니다. GreenStep 관리자가 승인하면 공고가 게시됩니다.',
      );
      navigate('/org/activities');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save('RECRUITING');
  };

  return (
    <form className="grid gap-10" style={{ gridTemplateColumns: 'minmax(0,1fr) 380px' }} onSubmit={submit} noValidate>
      <div className="flex flex-col gap-8">
        {locked.reviewReason && (
          <div className="alert warn">
            <Icon name="info" small />
            <p className="flex-1 text-[14px]">
              <strong>관리자 반려 사유</strong> · {locked.reviewReason} — {locked.recruiting ? '가산 항목을 고쳐 저장하면 다시 확인을 요청합니다.' : '내용을 고친 뒤 다시 승인을 요청해 주세요.'}
            </p>
          </div>
        )}
        {/* ───── activities ───── */}
        <section className="form-grid">
          <h2 className="wide text-lg font-bold">기본 정보</h2>
          <div className="field wide">
            <label htmlFor="a-title">활동명<span className="req">*</span></label>
            <input id="a-title" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={255} placeholder="예) 방과후 아동 1:1 학습 돌봄" />
          </div>
          <div className="field wide">
            <label htmlFor="a-cat">활동 분야<span className="req">*</span></label>
            <select id="a-cat" value={f.category} onChange={(e) => set('category', e.target.value as Category)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_META[c].label} · 단가 {won(CATEGORY_META[c].rate)}원</option>
              ))}
            </select>
          </div>
          <div className="field wide">
            <label htmlFor="a-desc">활동 내용</label>
            <textarea id="a-desc" rows={5} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="일정, 준비물, 오리엔테이션 등" />
          </div>
        </section>

        <section className="form-grid">
          <h2 className="wide text-lg font-bold">모집</h2>
          <div className="field">
            <label htmlFor="a-rstart">모집 시작일<span className="req">*</span></label>
            <input id="a-rstart" type="date" max={f.recruitEndDate} value={f.recruitStartDate} onChange={(e) => set('recruitStartDate', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="a-rend">모집 마감일<span className="req">*</span></label>
            <input id="a-rend" type="date" min={f.recruitStartDate} max={f.activityEndDate} value={f.recruitEndDate} onChange={(e) => set('recruitEndDate', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="a-cap">모집 정원<span className="req">*</span></label>
            <input id="a-cap" type="number" min={Math.max(1, locked.applicantCount)} max={500} value={f.capacity} onChange={(e) => set('capacity', Number(e.target.value))} />
            {locked.applicantCount > 0 && <p className="help">현재 신청 {locked.applicantCount}명 · 그보다 적게 줄일 수 없습니다</p>}
          </div>
        </section>

        <section className="form-grid">
          <div className="wide">
            <h2 className="text-lg font-bold">활동 기간 · 하루 활동 시간</h2>
            <p className="mt-1 text-[14px] text-muted">청년은 이 기간 안에서 참여할 날짜를 여러 개 골라 신청하고, 날짜마다 아래 하루 활동 시간에 참여합니다.</p>
          </div>
          <div className="field">
            <label htmlFor="a-start">활동 시작일<span className="req">*</span></label>
            <input id="a-start" type="date" value={f.activityStartDate} onChange={(e) => set('activityStartDate', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="a-end">활동 종료일<span className="req">*</span></label>
            <input id="a-end" type="date" min={f.activityStartDate} value={f.activityEndDate} onChange={(e) => set('activityEndDate', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="a-dstart">하루 활동 시작<span className="req">*</span></label>
            <input id="a-dstart" type="time" step={1800} value={d.dailyStartTime} onChange={(e) => setD('dailyStartTime', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="a-dend">하루 활동 종료<span className="req">*</span></label>
            <input id="a-dend" type="time" step={1800} value={d.dailyEndTime} onChange={(e) => setD('dailyEndTime', e.target.value)} />
          </div>
          <p className="wide text-[14px]">
            {periodText(f.activityStartDate, f.activityEndDate)} · 매일 {d.dailyStartTime} ~ {d.dailyEndTime}
            {' · '}회당 활동 시간 <strong>{hours > 0 ? `${hours}시간` : '—'}</strong>
            <span className="text-muted"> (0.5시간 단위 내림 · 0.5~12시간)</span>
          </p>
          {locked.applicantCount > 0 && <p className="wide text-[13px] text-muted">신청자가 있는 공고는 청년이 신청한 날짜가 활동 기간 밖이 되도록 줄일 수 없습니다. 하루 활동 시간을 바꾸면 이후 신청부터 적용됩니다.</p>}
        </section>

        <section className="form-grid">
          <h2 className="wide text-lg font-bold">활동 장소</h2>
          <div className="field">
            <label htmlFor="a-region">시·도<span className="req">*</span></label>
            <select id="a-region" value={region ?? ''} onChange={(e) => changeRegion(e.target.value as Region)}>
              {REGIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <p className="help">지역 코드 {f.regionCode}</p>
          </div>
          <div className="field">
            <label htmlFor="a-rname">지역명<span className="req">*</span></label>
            <input id="a-rname" value={f.regionName} onChange={(e) => set('regionName', e.target.value)} maxLength={100} placeholder="예) 서울 마포구" />
          </div>
          <div className="field wide">
            <label htmlFor="a-addr">상세 주소</label>
            <input id="a-addr" value={f.address} onChange={(e) => set('address', e.target.value)} maxLength={255} placeholder="실제 봉사 장소 주소" />
          </div>
        </section>

        {/* ───── activity_details ───── */}
        <section className="form-grid">
          <div className="wide">
            <h2 className="text-lg font-bold">공고 상세 · 사회적 가치 산정 정보</h2>
            <p className="mt-1 text-[14px] text-muted">하루 활동 시간으로 1회 사회적 가치를 계산합니다. 대상자 · 수행 업무는 직무 난이도 자동 분류(참고용)에 쓰입니다.</p>
          </div>
          <div className="field wide">
            <label htmlFor="a-summary">한 줄 소개</label>
            <input id="a-summary" value={d.summary} onChange={(e) => setD('summary', e.target.value)} maxLength={80} placeholder="목록 카드에 보이는 짧은 소개" />
          </div>
          <div className="field wide">
            <label htmlFor="a-target">대상자<span className="req">*</span></label>
            <input id="a-target" value={d.targetGroup} onChange={(e) => setD('targetGroup', e.target.value)} maxLength={100} placeholder="예) 초등 저학년 아동, 독거 어르신" />
          </div>
          <div className="field wide">
            <label htmlFor="a-tasks">수행 업무<span className="req">*</span></label>
            <input id="a-tasks" value={d.tasks} onChange={(e) => setD('tasks', e.target.value)} maxLength={200} placeholder="예) 1:1 학습지도, 정서 지원" />
          </div>
        </section>

        <section className="form-grid">
          <div className="wide">
            <h2 className="text-lg font-bold">기관 가중치 신청</h2>
            <p className="mt-1 text-[14px] text-muted">
              해당하는 가산 항목을 고르고 사유를 적어 주세요. 가중치는 1.0에서 시작해 항목만큼 더하며 최대 1.5입니다. GreenStep 관리자가 공고를 승인할 때 항목을 확인해 최종 가중치를 확정합니다.
              {locked.recruiting && ' 모집 중인 공고도 바꿀 수 있으며, 바꾸면 관리자가 다시 확인하기 전까지 가중치 1.0이 적용됩니다.'}
            </p>
          </div>
          {(Object.keys(WEIGHT_RULES) as (keyof WeightFlags)[]).map((k) => (
            <label key={k} className="check wide">
              <input type="checkbox" checked={d.weightFlags[k]} onChange={(e) => setFlag(k, e.target.checked)} />
              <span>
                <strong>{WEIGHT_RULES[k].label} +{WEIGHT_RULES[k].add}</strong>
                <span className="ml-2 text-[14px] text-muted">{WEIGHT_RULES[k].desc}</span>
                {k === 'difficulty' && judge.candidate && <span className="st st-green ml-2">자동 분류: 해당</span>}
              </span>
            </label>
          ))}
          <div className="field wide">
            <label htmlFor="a-wnote">신청 사유{anyFlag && <span className="req">*</span>}</label>
            <textarea id="a-wnote" rows={3} maxLength={500} value={d.weightNote} onChange={(e) => setD('weightNote', e.target.value)} placeholder="예) 겨울철 방문 봉사자가 매년 정원의 절반에 못 미칩니다." />
            {locked.recruiting && flagsChanged && <p className="help">저장하면 바뀐 가산 항목을 GreenStep 관리자가 다시 확인합니다. 확인 전까지 가중치 1.0 · 공고는 계속 게시됩니다.</p>}
          </div>
        </section>

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" className="button primary" disabled={busy}>{locked.recruiting ? '저장' : '저장하고 승인 요청'}</button>
          <button type="button" className="button" disabled={busy || (locked.recruiting && locked.applicantCount > 0)} onClick={() => save('DRAFT')}>
            임시저장
          </button>
          <Link className="button" to="/org/activities">취소</Link>
        </div>
      </div>

      <aside className="flex flex-col gap-4">
        <div className="panel" style={{ position: 'sticky', top: 16 }}>
          <p className="text-[14px] font-bold">미리보기</p>
          <p className="mt-3 font-bold">{f.title || '활동명'}</p>
          <p className="text-[13px] text-muted">{org.name} · {f.regionName || '지역명'}</p>
          {d.summary && <p className="mt-1 text-[13px] text-body">{d.summary}</p>}

          <div className="mt-4 border-t border-line pt-4">
            <p className="text-[14px] font-bold">기관 가중치</p>
            <div className="mt-2">
              {keepConfirmed ? (
                <span className="st st-green">관리자 확정 · 가중치 {locked.weight.toFixed(1)}</span>
              ) : locked.recruiting && !flagsChanged && locked.weightStatus === 'CANDIDATE' ? (
                <span className="st st-warn">신청 가중치 {requestedWeight.toFixed(1)} · 관리자 재확인 중 (1.0 적용)</span>
              ) : anyFlag ? (
                <span className="st st-warn">신청 가중치 {requestedWeight.toFixed(1)} · 승인 전 1.0</span>
              ) : (
                <span className="st st-gray">가산 항목 없음 · 1.0</span>
              )}
            </div>
            <p className="mt-3 text-[13px] font-bold">직무 난이도 자동 분류 (참고)</p>
            <p className="mt-1 text-[13px] text-body">{judge.reason}</p>
            <ul className="mt-2 text-[13px] text-muted">
              <li>{judge.checks.target ? '✓' : '·'} 지원이 필요한 대상</li>
              <li>{judge.checks.direct ? '✓' : '·'} 직접 지원 업무</li>
            </ul>
          </div>

          <div className="calc-result">
            <div className="calc-result-top">
              <span>1회 예상 사회적 가치</span>
              <output>
                {won(value)}
                <small> 원</small>
              </output>
            </div>
            <p className="calc-formula">
              {hours}시간 × {won(rateOf(f.category))}원 × {weightNow.toFixed(1)}
              {!keepConfirmed && anyFlag && ` · 승인 시 ×${requestedWeight.toFixed(1)}`}
            </p>
          </div>
        </div>
      </aside>
    </form>
  );
}

export default function ActivityForm() {
  const { id } = useParams();
  return (
    <SubPage section="orgActivities" title={id ? '공고 수정' : '새 공고 등록'} desc="봉사활동 모집 공고를 작성합니다. 승인을 요청하면 GreenStep 관리자가 확인한 뒤 게시됩니다.">
      <RequireApprovedOrg>
        <Body />
      </RequireApprovedOrg>
    </SubPage>
  );
}
