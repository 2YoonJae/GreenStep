import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api';
import type { Category } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Icon } from '../../components/Icon';
import { errorMessage } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { CATEGORY_META, CATEGORIES, hoursBetween, rateOf, socialValue } from '../../lib/sroi';
import { today, won } from '../../lib/format';

/*
 * 활동 기록 제출 — 1365 활동확인서 기록만 제출합니다 (GreenStep 공고 기록 제출은 화면에서 제외).
 * 확인서 사진(JPG·PNG, 5MB 이하)을 첨부하면 「검증 대기」로 저장되고, GreenStep 관리자가 확인·승인하면 이력서에 반영됩니다.
 */

const MAX_BYTES = 5 * 1024 * 1024;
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

function ExternalForm() {
  const navigate = useNavigate();
  const notify = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [f, setF] = useState({ activityTitle: '', orgName: '', category: 'care' as Category, date: '', startTime: '09:00', endTime: '12:00' });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const hours = hoursBetween(f.startTime, f.endTime);

  const pick = (picked: File | null) => {
    setError('');
    if (picked && !/\.(jpe?g|png)$/i.test(picked.name)) {
      setError('활동확인서는 사진 파일(JPG·PNG)만 첨부할 수 있습니다.');
      picked = null;
    } else if (picked && picked.size > MAX_BYTES) {
      setError('첨부 파일은 5MB 이하만 가능합니다.');
      picked = null;
    }
    setFile(picked);
    if (!picked && fileRef.current) fileRef.current.value = '';
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!f.activityTitle.trim() || !f.orgName.trim()) return setError('활동명과 기관명을 입력해 주세요.');
    if (!f.date) return setError('활동 날짜를 선택해 주세요.');
    if (hours <= 0) return setError('종료 시간은 시작 시간보다 늦어야 합니다.');
    if (!file) return setError('1365 활동확인서를 첨부해 주세요.');
    setBusy(true);
    try {
      await api.participations.submitExternal({ ...f, certificate: file });
      notify('활동확인서를 제출했습니다. GreenStep 관리자가 확인한 뒤 봉사 이력서에 반영됩니다.');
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
        <div className="field">
          <label htmlFor="x-title">활동명<span className="req">*</span></label>
          <input id="x-title" value={f.activityTitle} maxLength={255} onChange={(e) => setF({ ...f, activityTitle: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="x-org">수요처(기관명)<span className="req">*</span></label>
          <input id="x-org" value={f.orgName} maxLength={200} onChange={(e) => setF({ ...f, orgName: e.target.value })} />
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
          <input id="x-file" ref={fileRef} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} onChange={(e) => pick(e.target.files?.[0] ?? null)} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="button" onClick={() => fileRef.current?.click()} aria-describedby="x-file-name x-file-help">
              <Icon name="file" small />
              활동확인서 첨부
            </button>
            <span id="x-file-name" className={`text-[14px] ${file ? 'font-bold' : 'text-muted'}`}>
              {file ? `${file.name} (${fileSize(file.size)})` : '선택된 파일 없음'}
            </span>
            {file && (
              <button type="button" className="button small" onClick={() => pick(null)} aria-label="첨부한 활동확인서 빼기">
                <Icon name="close" small />
                빼기
              </button>
            )}
          </div>
          <p id="x-file-help" className="help">사진 파일(JPG·PNG)만, 5MB 이하. 1365 자원봉사포털 → 나의 봉사 → 실적 확인서를 캡처하거나 사진으로 찍어 올려 주세요.</p>
        </div>
        {error && <p className="form-error wide" role="alert">{error}</p>}
        <div className="wide flex gap-2">
          <button className="button primary" disabled={busy}>{busy ? '제출 중…' : '확인서 제출'}</button>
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

export default function RecordNew() {
  return (
    <SubPage section="resume" title="활동 기록 제출" desc="1365 자원봉사포털에서 발급받은 활동확인서를 첨부해 봉사 기록을 제출합니다.">
      <RequireRole role="YOUTH">
        <ExternalForm />
      </RequireRole>
    </SubPage>
  );
}
