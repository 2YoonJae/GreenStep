import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { openForm } from '../popup/FormWindows';
import { onPopupMessage, type SavedTarget } from '../../lib/popup';
import { Icon } from '../../components/Icon';
import { Empty, ErrorBox, Loading } from '../../components/ui';
import { errorMessage, useAsync } from '../../lib/useAsync';
import { useToast } from '../../lib/toast';
import { dateDot } from '../../lib/format';

/** 새 창에서 저장하면 목록 새로고침 */
function useSavedReload(target: SavedTarget, reload: () => void) {
  const notify = useToast();
  useEffect(
    () =>
      onPopupMessage((msg) => {
        if (msg.type === 'greenstep:saved' && msg.target === target) {
          notify(msg.message);
          reload();
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
}

/** 공지사항 관리 — 추가 · 수정 · 삭제 (고객지원 화면에 바로 표시) */
function Notices() {
  const notify = useToast();
  const list = useAsync(() => api.support.notices(), []);
  useSavedReload('notice', list.reload);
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
        <button className="button primary small" onClick={() => openForm.notice()}>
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
                    <button className="button small" onClick={() => openForm.notice(n.id)}>수정</button>
                    <button className="button small danger" onClick={() => remove(n.id, n.title)}>삭제</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/** 자주 묻는 질문 관리 — 추가 · 수정 · 삭제 */
function Faqs() {
  const notify = useToast();
  const list = useAsync(() => api.support.faqs(), []);
  useSavedReload('faq', list.reload);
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

  return (
    <>
      <div className="filter-row">
        <p className="text-[15px] text-muted"><strong className="text-ink">{list.data?.length ?? 0}개</strong>의 질문 · 순서 숫자가 작은 것부터 보입니다.</p>
        <button className="button primary small" onClick={() => openForm.faq()}>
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
                    <button className="button small" onClick={() => openForm.faq(f.id)}>수정</button>
                    <button className="button small danger" onClick={() => remove(f.id, f.q)}>삭제</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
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
