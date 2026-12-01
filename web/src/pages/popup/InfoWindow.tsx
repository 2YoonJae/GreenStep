import { useParams } from 'react-router-dom';
import { PopupShell } from '../../components/PopupShell';
import { INFO, type InfoKind } from '../../lib/info';

/** 푸터 이용약관 · 개인정보처리방침 — 새 창(/popup/info/terms|privacy) */
export default function InfoWindow() {
  const { kind = '' } = useParams();
  const info = INFO[kind as InfoKind];
  if (!info)
    return (
      <PopupShell title="안내">
        <p className="text-body">안내 문서를 찾을 수 없습니다.</p>
      </PopupShell>
    );
  return (
    <PopupShell title={info.title}>
      <p className="text-[13px] text-muted">시행일 {info.effective}</p>
      <p className="mt-3 leading-relaxed text-body">{info.intro}</p>
      {info.sections.map((s) => (
        <section key={s.heading} className="mt-6">
          <h2 className="text-[16px] font-bold">{s.heading}</h2>
          {s.body.length === 1 ? (
            <p className="mt-2 leading-relaxed text-body">{s.body[0]}</p>
          ) : (
            <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 leading-relaxed text-body">
              {s.body.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ol>
          )}
        </section>
      ))}
    </PopupShell>
  );
}
