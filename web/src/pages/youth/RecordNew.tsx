import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import type { Category, Participation } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Icon } from '../../components/Icon';
import { ErrorBox, Loading } from '../../components/ui';
import { errorMessage } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { CATEGORY_META, CATEGORIES, hoursBetween, rateOf, socialValue } from '../../lib/sroi';
import { today, won } from '../../lib/format';

/*
 * 활동 기록 제출 — 1365 활동확인서 기록만 제출합니다 (GreenStep 공고 기록 제출은 화면에서 제외).
 * 활동 장소를 적고 확인서 사진(JPG·PNG, 한 장 5MB 이하, 최대 5장)을 첨부하면 「검증 대기」로 저장되고, GreenStep 관리자가 확인·승인하면 이력서에 반영됩니다.
 * ?edit=<기록 id> — 반려된 기록을 고쳐 다시 제출: 입력했던 값(활동명 · 수요처 · 장소 · 분야 · 날짜 · 시간)을 그대로 채우고,
 *   확인서를 새로 첨부하지 않으면 이전에 낸 확인서를 그대로 씁니다 (같은 기록이 다시 「검증 대기」가 됨).
 */

const MAX_BYTES = 5 * 1024 * 1024; // 한 장당
const MAX_FILES = 5; // 서버 youth.py MAX_CERT_FILES
const ACCEPT = '.jpg,.jpeg,.png,image/jpeg,image/png'; // 사진 형식만

const fileSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);

function Preview({ hours, rate }: { hours: number; rate: number }) {
  return (
    <div className="calc-result" style={{ marginTop: 0 }}>
      <div className="calc-result-top">
        <span>검증 후 반영될 사회적 가치</span>
        <output>
          {hours > 0 ? won(socialValue(hours, rate, 1)) : '—'}
          <small> 원</small>
        </output>
      </div>
      <p className="calc-formula">
        {hours > 0 ? `${hours}시간 × ${won(rate)}원` : '시작·종료 시간을 입력하면 계산됩니다 (0.5시간 단위)'}
        <br />
        제출 시점의 단가로 고정됩니다.
      </p>
    </div>
  );
}

function ExternalForm({ prev }: { prev?: Participation }) {
  const navigate = useNavigate();
  const notify = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [f, setF] = useState(() =>
    prev
      ? { activityTitle: prev.activityTitle, orgName: prev.orgName, place: prev.place ?? '', category: prev.category, date: prev.date, startTime: prev.startTime, endTime: prev.endTime }
      : { activityTitle: '', orgName: '', place: '', category: 'care' as Category, date: '', startTime: '09:00', endTime: '12:00' },
  );
  const prevFiles = prev ? (prev.certificates?.length ? prev.certificates.map((c) => c.name) : prev.certificateName ? [prev.certificateName] : []) : [];
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const hours = hoursBetween(f.startTime, f.endTime);

  // 여러 장 — 고를 때마다 목록에 더함 (같은 이름·크기 파일은 한 번만)
  const pick = (picked: File[]) => {
    setError('');
    const ok: File[] = [];
    for (const file of picked) {
      if (!/\.(jpe?g|png)$/i.test(file.name)) {
        setError(`활동확인서는 사진 파일(JPG·PNG)만 첨부할 수 있습니다. (${file.name})`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError(`첨부 파일은 한 장당 5MB 이하만 가능합니다. (${file.name})`);
        continue;
      }
      ok.push(file);
    }
    const merged = [...files];
    ok.forEach((file) => {
      if (!merged.some((x) => x.name === file.name && x.size === file.size)) merged.push(file);
    });
    if (merged.length > MAX_FILES) setError(`활동확인서는 최대 ${MAX_FILES}장까지 첨부할 수 있습니다.`);
    setFiles(merged.slice(0, MAX_FILES));
    if (fileRef.current) fileRef.current.value = '';
  };
  const removeFile = (i: number) => setFiles(files.filter((_, j) => j !== i));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!f.activityTitle.trim() || !f.orgName.trim()) return setError('활동명과 기관명을 입력해 주세요.');
    if (!f.place.trim()) return setError('활동 장소를 입력해 주세요.');
    if (!f.date) return setError('활동 날짜를 선택해 주세요.');
    if (hours <= 0) return setError('종료 시간은 시작 시간보다 늦어야 합니다.');
    if (files.length === 0 && prevFiles.length === 0) return setError('1365 활동확인서를 첨부해 주세요.');
    setBusy(true);
    try {
      if (prev) await api.participations.resubmitExternal(prev.id, { ...f, certificates: files });
      else await api.participations.submitExternal({ ...f, certificates: files });
      notify(prev ? '고친 내용으로 다시 제출했습니다. GreenStep 관리자가 다시 확인합니다.' : '활동확인서를 제출했습니다. GreenStep 관리자가 확인한 뒤 봉사 이력서에 반영됩니다.');
      navigate('/me/records');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="grid gap-8" style={{ gridTemplateColumns: 'minmax(0,1fr) 380px' }} onSubmit={submit} noValidate>
      <div className="form-grid">
        {prev && (
          <div className="alert danger wide" role="alert">
            <Icon name="info" small />
            <div className="flex-1 text-[14px]">
              <p><strong>반려 사유</strong> · {prev.rejectReason || '사유가 기록되지 않았습니다.'}</p>
              <p className="mt-1 text-muted">처음 제출한 내용을 그대로 불러왔습니다. 사유를 참고해 고친 뒤 다시 제출해 주세요.</p>
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor="x-title">활동명<span className="req">*</span></label>
          <input id="x-title" value={f.activityTitle} maxLength={255} onChange={(e) => setF({ ...f, activityTitle: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="x-org">수요처(기관명)<span className="req">*</span></label>
          <input id="x-org" value={f.orgName} maxLength={200} onChange={(e) => setF({ ...f, orgName: e.target.value })} />
        </div>
        <div className="field wide">
          <label htmlFor="x-place">활동 장소<span className="req">*</span></label>
          <input id="x-place" value={f.place} maxLength={255} placeholder="예) 서울 성동구 하천로 8, 중랑천 산책로 일대" onChange={(e) => setF({ ...f, place: e.target.value })} />
          <p className="help">활동확인서에 적힌 봉사 장소를 적어 주세요. 관리자가 확인서와 비교해 확인합니다.</p>
        </div>
        <div className="field">
          <label htmlFor="x-cat">활동 분야<span className="req">*</span></label>
          <select id="x-cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Category })}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_META[c].label}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="x-date">활동 날짜<span className="req">*</span></label>
          <input id="x-date" type="date" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="x-start">시작<span className="req">*</span></label>
          <input id="x-start" type="time" step={1800} value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="x-end">종료<span className="req">*</span></label>
          <input id="x-end" type="time" step={1800} value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} />
        </div>
        <div className="field wide">
          <label htmlFor="x-file">1365 활동확인서<span className="req">*</span></label>
          {/* 브라우저 기본 '파일 선택' 버튼은 문구를 바꿀 수 없어 숨기고, 원본 디자인 버튼으로 대신함 */}
          <input
            id="x-file"
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            multiple
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => pick(Array.from(e.target.files ?? []))}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="button" onClick={() => fileRef.current?.click()} disabled={files.length >= MAX_FILES} aria-describedby="x-file-name x-file-help">
              <Icon name="file" small />
              {files.length ? '활동확인서 더 첨부' : '활동확인서 첨부'}
            </button>
            <span id="x-file-name" className="text-[14px] text-muted">
              {files.length ? `${files.length}장 첨부 (최대 ${MAX_FILES}장)` : prevFiles.length ? `이전 확인서 ${prevFiles.length}장 그대로 사용` : '선택된 파일 없음'}
            </span>
          </div>
          {prevFiles.length > 0 && (
            <p className="mt-2 text-[14px]">
              {files.length ? <s className="text-muted">이전 확인서: {prevFiles.join(', ')}</s> : <>이전 확인서: <strong>{prevFiles.join(', ')}</strong></>}
              <span className="ml-2 text-[13px] text-muted">{files.length ? '새로 첨부한 확인서로 바뀝니다.' : '새로 첨부하면 이전 확인서 대신 새 확인서로 바뀝니다.'}</span>
            </p>
          )}
          {files.length > 0 && (
            <ul className="mt-2 flex flex-col gap-2">
              {files.map((file, i) => (
                <li key={`${file.name}-${file.size}`} className="flex items-center gap-3 text-[14px]">
                  <span className="font-bold">{i + 1}.</span>
                  <span className="font-bold">{file.name}</span>
                  <span className="text-muted">({fileSize(file.size)})</span>
                  <button type="button" className="button small" onClick={() => removeFile(i)} aria-label={`${file.name} 빼기`}>
                    <Icon name="close" small />
                    빼기
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p id="x-file-help" className="help">사진 파일(JPG·PNG)만, 한 장당 5MB 이하 · 최대 5장. 여러 쪽이면 모두 올려 주세요. 1365 자원봉사포털 → 나의 봉사 → 실적 확인서를 캡처하거나 사진으로 찍어 올려 주세요.</p>
        </div>
        {error && <p className="form-error wide" role="alert">{error}</p>}
        <div className="wide flex gap-2">
          <button className="button primary" disabled={busy}>{busy ? '제출 중…' : prev ? '고쳐서 다시 제출' : '확인서 제출'}</button>
          <Link className="button" to="/me/records">취소</Link>
        </div>
      </div>
      <aside>
        <Preview hours={hours} rate={rateOf(f.category)} />
        <div className="alert warn mt-3">
          <Icon name="info" small />
          <p className="text-[14px]">제출한 기록은 「검증 대기」 상태로 저장되고, GreenStep 관리자가 확인서를 확인해 승인하면 봉사 이력서에 반영됩니다.</p>
        </div>
      </aside>
    </form>
  );
}

/** ?edit=<id> 이면 반려된 기록을 불러와 고쳐서 다시 제출 */
function Loader() {
  const [params] = useSearchParams();
  const edit = params.get('edit');
  const [state, setState] = useState<{ prev?: Participation; error?: string; ready: boolean }>({ ready: !edit });
  useEffect(() => {
    if (!edit) return setState({ ready: true });
    api.participations
      .mine()
      .then((rows) => {
        const p = rows.find((x) => x.id === edit);
        if (!p || p.source !== '1365') setState({ ready: true, error: '고칠 기록을 찾을 수 없습니다.' });
        else if (p.status !== 'REJECTED') setState({ ready: true, error: '반려된 기록만 고쳐서 다시 제출할 수 있습니다.' });
        else setState({ ready: true, prev: p });
      })
      .catch((e) => setState({ ready: true, error: errorMessage(e) }));
  }, [edit]);
  if (!state.ready) return <Loading />;
  if (state.error) return <ErrorBox message={state.error} />;
  return <ExternalForm key={state.prev?.id ?? 'new'} prev={state.prev} />;
}

export default function RecordNew() {
  const [params] = useSearchParams();
  const edit = Boolean(params.get('edit'));
  return (
    <SubPage
      section="resume"
      title={edit ? '반려된 기록 고쳐서 다시 제출' : '활동 기록 제출'}
      desc={edit ? '반려 사유를 확인하고 입력했던 내용을 고쳐 다시 제출합니다.' : '1365 자원봉사포털에서 발급받은 활동확인서를 첨부해 봉사 기록을 제출합니다.'}
    >
      <RequireRole role="YOUTH">
        <Loader />
      </RequireRole>
    </SubPage>
  );
}
