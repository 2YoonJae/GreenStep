import { useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import type { Participation } from '../../data/types';
import { PopupShell } from '../../components/PopupShell';
import { ErrorBox, Loading, RecordStatus, weightFlagText } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useAsync } from '../../lib/useAsync';
import { openPopup } from '../../lib/popup';
import { CATEGORY_META } from '../../lib/sroi';
import { dateDot, period, won } from '../../lib/format';

/**
 * 봉사 활동 기록 보기 — 새 창 (/popup/me/record/:id · 관리자는 /popup/admin/youth/:userId/record/:id).
 * 기록 정보 + 반려 사유 + 그 기록의 공고 상세(GreenStep 공고). 1365 확인서 기록은 청년이 제출한 활동 정보.
 * ?reason=1 로 열면 반려 사유로 바로 이동합니다 (기록 목록의 「반려」 버튼).
 */

/** 연 창 쪽에서 쓰는 열기 함수 */
export const openRecord = (id: string, opts: { reason?: boolean; userId?: string } = {}) =>
  openPopup(
    `${opts.userId ? `/popup/admin/youth/${opts.userId}/record/${id}` : `/popup/me/record/${id}`}${opts.reason ? '?reason=1' : ''}`,
    `greenstep-record-${id}`,
    { width: 860, height: 860 },
  );

/** 기록 목록 공통 — 활동명(누르면 기록·공고 상세 창) */
export function RecordTitleButton({ p, userId }: { p: Participation; userId?: string }) {
  return (
    <button type="button" className="text-left font-bold hover:text-hover hover:underline" onClick={() => openRecord(p.id, { userId })} title="활동 기록과 공고 상세를 새 창으로 봅니다">
      {p.activityTitle}
    </button>
  );
}

/** 기록 목록 공통 — 상태. 반려는 누르면 반려 사유 창 */
export function RecordStatusButton({ p, userId }: { p: Participation; userId?: string }) {
  if (p.status !== 'REJECTED') return <RecordStatus status={p.status} />;
  return (
    <button type="button" className="st st-danger" onClick={() => openRecord(p.id, { userId, reason: true })} title="반려 사유를 새 창으로 봅니다">
      반려 · 사유 보기
    </button>
  );
}

function ActivityPosting({ id }: { id: string }) {
  const { data: a, error, loading } = useAsync(() => api.activities.get(id), [id]);
  if (loading) return <Loading />;
  if (error || !a) return <p className="rounded-lg bg-surface p-4 text-[14px] text-muted">공고를 불러오지 못했습니다. 기관이 공고를 취소했거나 비공개로 바꾸었을 수 있습니다.</p>;
  const ext = a.sourceType === '1365';
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="st st-blue">{CATEGORY_META[a.category].label}</span>
        {ext && <span className="st st-violet">1365 공고</span>}
      </div>
      <h3 className="text-[22px] font-bold leading-snug">{a.title}</h3>
      {a.summary && <p className="mt-2 text-body">{a.summary}</p>}
      <dl className="detail-list">
        <div><dt>{ext ? '모집 기관' : '주최 기관'}</dt><dd>{a.orgName}</dd></div>
        <div><dt>활동 지역</dt><dd>{a.address ? `${a.regionName} · ${a.address}` : a.regionName}</dd></div>
        <div><dt>활동 기간</dt><dd>{period(a.activityStartDate, a.activityEndDate)}</dd></div>
        <div><dt>모집 기간</dt><dd>{dateDot(a.recruitStartDate)} ~ {dateDot(a.recruitEndDate)}</dd></div>
        <div><dt>회당 활동 시간</dt><dd>{a.hoursPerSession}시간</dd></div>
        {!ext && (
          <>
            <div><dt>대상자</dt><dd>{a.targetGroup || '—'}</dd></div>
            <div><dt>수행 업무</dt><dd>{a.tasks || '—'}</dd></div>
            <div><dt>기관 가중치</dt><dd>{a.weight.toFixed(1)}{a.weightStatus === 'CONFIRMED' ? ` · ${weightFlagText(a.weightFlags)}` : ''}</dd></div>
          </>
        )}
      </dl>
      {a.description && (
        <>
          <h4 className="mb-2 mt-6 font-bold">활동 내용</h4>
          <p className="whitespace-pre-line leading-relaxed text-body">{a.description}</p>
        </>
      )}
      <a className="text-button mt-4 inline-block text-hover underline" href={`/activities/${a.id}`} target="_blank" rel="noreferrer">
        공고 페이지에서 보기 ↗
      </a>
    </div>
  );
}

const isAdminWindow = () => window.location.pathname.startsWith('/popup/admin/');
/** 연 창(기록 목록)에서 재제출 화면을 열고 이 창은 닫음 — 연 창이 없으면 이 창에서 이동 */
function editInOpener(id: string) {
  const url = `/me/records/new?edit=${id}`;
  if (window.opener && !window.opener.closed) {
    window.opener.location.assign(url);
    window.opener.focus();
    window.close();
  } else window.location.assign(url);
}

function RecordView({ p }: { p: Participation }) {
  const [params] = useSearchParams();
  const reasonRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (params.get('reason') === '1') reasonRef.current?.scrollIntoView({ block: 'start' });
  }, [params]);
  const ext = p.source === '1365';
  return (
    <div className="flex flex-col gap-6">
      {p.status === 'REJECTED' && (
        <div ref={reasonRef} className="alert danger" role="alert">
          <div className="flex-1">
            <p className="font-bold">반려 사유</p>
            <p className="mt-1 whitespace-pre-line">{p.rejectReason || '사유가 기록되지 않았습니다.'}</p>
            <p className="mt-2 text-[13px] text-muted">
              {ext ? 'GreenStep 관리자' : '기관 담당자'}가 {p.reviewedAt ? `${dateDot(p.reviewedAt)}에 ` : ''}반려했습니다. 반려된 기록은 봉사 이력서에 반영되지 않습니다.
              {ext && ' 입력했던 내용을 그대로 불러와 고친 뒤 다시 제출할 수 있습니다.'}
            </p>
            {ext && !isAdminWindow() && (
              <button type="button" className="button small mt-3" onClick={() => editInOpener(p.id)}>고쳐서 다시 제출</button>
            )}
          </div>
        </div>
      )}

      <section className="panel">
        <div className="panel-title">
          <h2>활동 기록</h2>
          <RecordStatus status={p.status} />
        </div>
        <dl className="detail-list" style={{ marginTop: 0 }}>
          <div><dt>활동</dt><dd>{p.activityTitle}</dd></div>
          <div><dt>{ext ? '수요처(기관)' : '기관'}</dt><dd>{p.orgName || '—'}</dd></div>
          <div><dt>활동 분야</dt><dd>{CATEGORY_META[p.category].label}</dd></div>
          {ext && <div><dt>활동 장소</dt><dd>{p.verifiedPlace || p.place || '—'}</dd></div>}
          <div><dt>활동일 · 시간</dt><dd>{dateDot(p.date)} {p.startTime}~{p.endTime} ({p.hours}시간)</dd></div>
          <div>
            <dt>사회적 가치</dt>
            <dd>
              {won(p.valueKrw)}원
              <span className="ml-2 text-[13px] text-muted">
                {p.hours}시간 × {won(p.rateSnapshot)}원{ext ? '' : ` × ${p.weightSnapshot.toFixed(1)}`} (제출 시점 고정){p.status === 'APPROVED' ? '' : ' · 승인 전 미반영'}
              </span>
            </dd>
          </div>
          <div><dt>출처</dt><dd>{ext ? '1365 활동확인서 제출' : 'GreenStep 공고 · 기관 확인'}</dd></div>
          {ext && (
            <div>
              <dt>첨부 확인서</dt>
              <dd>{p.certificates?.length ? p.certificates.map((c) => c.name).join(', ') : p.certificateName || '—'}</dd>
            </div>
          )}
          <div><dt>제출일</dt><dd>{dateDot(p.submittedAt)}</dd></div>
          {p.reviewedAt && <div><dt>처리일</dt><dd>{dateDot(p.reviewedAt)}</dd></div>}
        </dl>
      </section>

      <section className="panel">
        <div className="panel-title">
          <h2>{ext ? '봉사 활동 정보' : '활동 공고'}</h2>
        </div>
        {p.activityId ? (
          <ActivityPosting id={p.activityId} />
        ) : (
          <p className="text-[14px] text-muted">
            1365 자원봉사포털에서 한 활동이라 GreenStep 공고가 없습니다. 위 기록에 청년이 제출한 활동명 · 수요처 · 장소가 표시되며, 관리자가 활동확인서로 확인합니다.
          </p>
        )}
      </section>
    </div>
  );
}

function YouthRecord({ id }: { id: string }) {
  const { data, error, loading, reload } = useAsync(() => api.participations.mine(), [id]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const p = data?.find((x) => x.id === id);
  return p ? <RecordView p={p} /> : <ErrorBox message="기록을 찾을 수 없습니다." />;
}

function AdminRecord({ userId, id }: { userId: string; id: string }) {
  const { data, error, loading, reload } = useAsync(() => api.admin.youth(userId), [userId, id]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const p = data?.participations.find((x) => x.id === id);
  return p ? <RecordView p={p} /> : <ErrorBox message="기록을 찾을 수 없습니다." />;
}

export default function RecordWindow() {
  const { id = '', userId } = useParams();
  const { session, ready } = useAuth();
  const role = userId ? 'ADMIN' : 'YOUTH';
  return (
    <PopupShell title="봉사 활동 기록" wide>
      {!ready ? (
        <Loading />
      ) : session?.role !== role ? (
        <ErrorBox message={`${role === 'ADMIN' ? '관리자' : '청년 회원'}로 로그인한 창에서 다시 열어 주세요.`} />
      ) : userId ? (
        <AdminRecord userId={userId} id={id} />
      ) : (
        <YouthRecord id={id} />
      )}
    </PopupShell>
  );
}
