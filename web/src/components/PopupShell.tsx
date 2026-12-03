import { useEffect, type ReactNode } from 'react';
import { Icon } from './Icon';
import { closePopup } from '../lib/popup';

/** 새 창(팝업) 공통 틀 — 로고 + 제목 + 닫기. 상단 메뉴·푸터 없음. leftActions = 아래 줄 왼쪽 버튼 */
export function PopupShell({ title, children, actions, leftActions, wide }: { title: string; children: ReactNode; actions?: ReactNode; leftActions?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    document.title = `${title} · GreenStep`;
  }, [title]);

  return (
    <div className={`popup${wide ? ' popup-wide' : ''}`}>
      <header className="popup-head">
        <div className="popup-title">
          <img className="brand-logo" src="/brand/greenstep-mark.png" alt="" aria-hidden="true" />
          <h1>{title}</h1>
        </div>
        <button className="icon-button" onClick={() => closePopup()} aria-label="창 닫기">
          <Icon name="close" />
        </button>
      </header>
      <main className="popup-body">{children}</main>
      <footer className="popup-actions">
        {leftActions && <div className="mr-auto flex gap-2">{leftActions}</div>}
        {actions ?? <button className="button" onClick={() => closePopup()}>닫기</button>}
      </footer>
    </div>
  );
}
