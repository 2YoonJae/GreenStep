import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import type { Faq } from '../data/types';
import { SubPage } from '../components/SubPage';
import { ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';
import { dateDot } from '../lib/format';

function Notices({ openId }: { openId: string | null }) {
  const { data, error, loading } = useAsync(() => api.support.notices(), []);
  const [open, setOpen] = useState<string | null>(openId);
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  return (
    <ul className="border-t-2 border-ink">
      {data!.map((n) => (
        <li key={n.id} className="border-b border-line">
          <button className="flex w-full items-center gap-4 py-4 text-left" aria-expanded={open === n.id} onClick={() => setOpen(open === n.id ? null : n.id)}>
            {n.pinned && <span className="st st-blue">공지</span>}
            <span className="flex-1 font-bold">{n.title}</span>
            <span className="text-[14px] text-muted">{dateDot(n.date)}</span>
          </button>
          {open === n.id && <p className="whitespace-pre-line bg-surface px-5 py-4 text-body">{n.body}</p>}
        </li>
      ))}
    </ul>
  );
}

function Faqs() {
  const { data, error, loading } = useAsync(() => api.support.faqs(), []);
  const [cat, setCat] = useState<Faq['category'] | ''>('');
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  const cats: Faq['category'][] = ['청년', '기관', '사회적 가치', '기타'];
  return (
    <>
      <div className="filters mb-4">
        <button className="filter" aria-pressed={!cat} onClick={() => setCat('')}>
          전체
        </button>
        {cats.map((c) => (
          <button key={c} className="filter" aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="border-t-2 border-ink">
        {data!
          .filter((f) => !cat || f.category === cat)
          .map((f) => (
            <details key={f.id} className="border-b border-line">
              <summary className="flex cursor-pointer items-center gap-3 py-4 font-bold">
                <span className="text-primary">Q</span>
                <span className="flex-1">{f.q}</span>
                <span className="st st-gray">{f.category}</span>
              </summary>
              <p className="flex gap-3 bg-surface px-5 py-4 text-body">
                <span className="font-bold text-green">A</span>
                {f.a}
              </p>
            </details>
          ))}
      </div>
    </>
  );
}

export default function Support() {
  const [params] = useSearchParams();
  const tab = params.get('tab') ?? 'notice';
  const titles: Record<string, string> = { notice: '공지사항', faq: '자주 묻는 질문' };
  // 이용 가이드는 서비스 소개로 옮김 (옛 주소 /support?tab=guide → /about?tab=guide)
  if (tab === 'guide') return <Navigate to="/about?tab=guide" replace />;
  return (
    <SubPage section="support" title={titles[tab] ?? '고객지원'} desc="GreenStep 이용에 필요한 안내를 모았습니다.">
      {tab === 'faq' ? <Faqs /> : <Notices openId={params.get('id')} />}
    </SubPage>
  );
}
