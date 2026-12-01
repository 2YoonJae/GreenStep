import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from './auth';
import { useToast } from './toast';
import { errorMessage } from './useAsync';

/**
 * 관심 활동 — 청년 계정별로 서버(saved_activities)에 저장합니다.
 * 로그인하지 않았거나 청년이 아니면 저장할 수 없고 안내만 합니다.
 */
export function useSaved() {
  const { session } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const youth = session?.role === 'YOUTH';
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    if (!youth) {
      setIds([]);
      return;
    }
    let alive = true;
    api.saved
      .list()
      .then((rows) => alive && setIds(rows.map((a) => a.id)))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [youth, session?.user?.id]);

  const toggle = useCallback(
    async (id: string) => {
      if (!session) {
        notify('관심 활동은 청년 회원 로그인 후 저장할 수 있습니다.');
        navigate(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      if (!youth) {
        notify('관심 활동 저장은 청년 회원만 이용할 수 있습니다.');
        return;
      }
      const on = ids.includes(id);
      try {
        if (on) await api.saved.remove(id);
        else await api.saved.add(id);
        setIds((prev) => (on ? prev.filter((x) => x !== id) : [...prev, id]));
        notify(on ? '관심 활동에서 삭제했습니다.' : '관심 활동에 저장했습니다. 「봉사활동 찾기 → 관심 활동」에서 볼 수 있습니다.');
      } catch (e) {
        notify(errorMessage(e));
      }
    },
    [session, youth, ids, notify, navigate],
  );

  return { ids, has: (id: string) => ids.includes(id), toggle };
}
