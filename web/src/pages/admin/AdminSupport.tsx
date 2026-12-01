import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import type { FaqInput, NoticeInput } from '../../api/types';
import type { Faq } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Empty, ErrorBox, Loading } from '../../components/ui';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { dateDot, today } from '../../lib/format';

const FAQ_CATS: Faq['category'][] = ['청년', '기관', '사회적 가치', '기타'];

/** 공지사항 관리 — 추가 · 수정 · 삭제 (고객지원 화면에 바로 표시) */
function Notices() {
  const notify = useToast();
  const list = useAsync(() => api.support.notices(), []);
  const [edit, setEdit] = useState<{ id: string | null; f: NoticeInput } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!edit) return;
    if (!edit.f.title.trim()) return notify('제목을 입력해 주세요.');
    setBusy(true);
    try {
      if (edit.id) await api.admin.updateNotice(edit.id, edit.f);
      else await api.admin.createNotice(edit.f);
      notify(edit.id ? '공지사항을 수정했습니다.' : '공지사항을 등록했습니다.');
      setEdit(null);
      list.reload();
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string, title: string) => {
    if (!confirm(`「${title}」 공지사항을 삭제할까요?`)) return;
    try {
      await api.admin.deleteNotice(id);
      notify('공지사항을 삭제했습니다.');
      list.reload();
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  return (
    <>
      <div className="filter-row">
        <p className="text-[15px] text-muted"><strong className="text-ink">{list.data?.length ?? 0}건</strong>의 공지사항 · 상단 고정이 먼저, 그다음 게시일 최신순으로 보입니다.</p>
        <button className="button primary small" onClick={() => setEdit({ id: null, f: { title: '', body: '', date: today(), pinned: false } })}>
          <Icon name="plus" small />
          공지사항 등록
        </button>
      </div>
      {list.loading && !list.data && <Loading />}
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <Empty title="등록된 공지사항이 없습니다" />}
      {list.data && list.data.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>제목</th>
              <th>게시일</th>
              <th className="num">관리</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((n) => (
              <tr key={n.id}>
                <td>
                  {n.pinned && <span className="st st-blue mr-2">공지</span>}
                  <span className="font-bold">{n.title}</span>
                  <p className="mt-1 line-clamp-2 whitespace-pre-line text-[13px] text-muted">{n.body}</p>
                </td>
                <td className="whitespace-nowrap">{dateDot(n.date)}</td>
                <td className="num">
                  <div className="flex justify-end gap-2">
                    <button className="button small" onClick={() => setEdit({ id: n.id, f: { title: n.title, body: n.body, date: n.date, pinned: n.pinned } })}>수정</button>
                    <button className="button small danger" onClick={() => remove(n.id, n.title)}>삭제</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialog
        open={edit !== null}
        title={edit?.id ? '공지사항 수정' : '공지사항 등록'}
        onClose={() => setEdit(null)}
        actions={
          <>
            <button className="button" onClick={() => setEdit(null)}>취소</button>
            <button className="button primary" disabled={busy} onClick={save}>저장</button>
          </>
        }
      >
        {edit && (
          <div className="flex flex-col gap-4">
            <div className="field">
              <label htmlFor="nt-title">제목<span className="req">*</span></label>
              <input id="nt-title" maxLength={200} value={edit.f.title} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, title: e.target.value } })} />
            </div>
            <div className="field">
              <label htmlFor="nt-body">내용</label>
              <textarea id="nt-body" rows={8} maxLength={5000} value={edit.f.body} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, body: e.target.value } })} />
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
              <div className="field">
                <label htmlFor="nt-date">게시일</label>
                <input id="nt-date" type="date" value={edit.f.date} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, date: e.target.value } })} />
              </div>
              <label className="check">
                <input type="checkbox" checked={edit.f.pinned} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, pinned: e.target.checked } })} />
                상단 고정 (「공지」 표시)
              </label>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

/** 자주 묻는 질문 관리 — 추가 · 수정 · 삭제 */
function Faqs() {
  const notify = useToast();
  const list = useAsync(() => api.support.faqs(), []);
  const [edit, setEdit] = useState<{ id: string | null; f: FaqInput } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!edit) return;
    if (!edit.f.q.trim()) return notify('질문을 입력해 주세요.');
    setBusy(true);
    try {
      if (edit.id) await api.admin.updateFaq(edit.id, edit.f);
      else await api.admin.createFaq(edit.f);
      notify(edit.id ? '질문을 수정했습니다.' : '질문을 등록했습니다.');
      setEdit(null);
      list.reload();
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string, q: string) => {
    if (!confirm(`「${q}」 질문을 삭제할까요?`)) return;
    try {
      await api.admin.deleteFaq(id);
      notify('질문을 삭제했습니다.');
      list.reload();
    } catch (e) {
      notify(errorMessage(e));
    }
  };
  const nextOrder = Math.max(0, ...(list.data ?? []).map((f) => f.sortOrder ?? 0)) + 1;

  return (
    <>
      <div className="filter-row">
        <p className="text-[15px] text-muted"><strong className="text-ink">{list.data?.length ?? 0}개</strong>의 질문 · 순서 숫자가 작은 것부터 보입니다.</p>
        <button className="button primary small" onClick={() => setEdit({ id: null, f: { category: '청년', q: '', a: '', sortOrder: nextOrder } })}>
          <Icon name="plus" small />
          질문 등록
        </button>
      </div>
      {list.loading && !list.data && <Loading />}
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <Empty title="등록된 질문이 없습니다" />}
      {list.data && list.data.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th className="num" style={{ width: 64 }}>순서</th>
              <th>분류</th>
              <th>질문 · 답변</th>
              <th className="num">관리</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((f) => (
              <tr key={f.id}>
                <td className="num">{f.sortOrder ?? 0}</td>
                <td><span className="st st-gray">{f.category}</span></td>
                <td>
                  <p className="font-bold">Q. {f.q}</p>
                  <p className="mt-1 line-clamp-2 text-[13px] text-muted">A. {f.a}</p>
                </td>
                <td className="num">
                  <div className="flex justify-end gap-2">
                    <button className="button small" onClick={() => setEdit({ id: f.id, f: { category: f.category, q: f.q, a: f.a, sortOrder: f.sortOrder ?? 0 } })}>수정</button>
                    <button className="button small danger" onClick={() => remove(f.id, f.q)}>삭제</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialog
        open={edit !== null}
        title={edit?.id ? '질문 수정' : '질문 등록'}
        onClose={() => setEdit(null)}
        actions={
          <>
            <button className="button" onClick={() => setEdit(null)}>취소</button>
            <button className="button primary" disabled={busy} onClick={save}>저장</button>
          </>
        }
      >
        {edit && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="field">
                <label htmlFor="fq-cat">분류</label>
                <select id="fq-cat" value={edit.f.category} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, category: e.target.value as Faq['category'] } })}>
                  {FAQ_CATS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="fq-order">순서</label>
                <input id="fq-order" type="number" min={0} max={9999} value={edit.f.sortOrder ?? 0} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, sortOrder: Number(e.target.value) } })} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="fq-q">질문<span className="req">*</span></label>
              <input id="fq-q" maxLength={300} value={edit.f.q} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, q: e.target.value } })} />
            </div>
            <div className="field">
              <label htmlFor="fq-a">답변</label>
              <textarea id="fq-a" rows={6} maxLength={3000} value={edit.f.a} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, a: e.target.value } })} />
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

export default function AdminSupport() {
  const [params] = useSearchParams();
  const faq = params.get('tab') === 'faq';
  return (
    <SubPage section="adminSupport" title={faq ? '자주 묻는 질문 관리' : '공지사항 관리'} desc="고객지원 화면의 공지사항과 자주 묻는 질문을 추가 · 수정 · 삭제합니다.">
      <RequireRole role="ADMIN">{faq ? <Faqs /> : <Notices />}</RequireRole>
    </SubPage>
  );
}
