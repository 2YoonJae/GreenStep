import { useParams } from 'react-router-dom';
import { PopupShell } from '../../components/PopupShell';
import { INFO, type InfoKind } from '../../lib/info';

/** 푸터 이용약관 · 개인정보 안내 — 새 창(/popup/info/terms|privacy) */
export default function InfoWindow() {
  const { kind = '' } = useParams();
  const info = INFO[kind as InfoKind];
  return (
    <PopupShell title={info ? info[0] : '안내'}>
      <p className="leading-relaxed text-body">{info ? info[1] : '안내 문서를 찾을 수 없습니다.'}</p>
    </PopupShell>
  );
}
