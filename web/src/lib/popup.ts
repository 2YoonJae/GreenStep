/**
 * 새 브라우저 창(팝업) 열기 — 화면 위에 덮는 가짜 창(모달) 대신 진짜 창을 하나 더 띄웁니다.
 * 팝업 화면은 /popup/* 경로(App.tsx, 상단 메뉴·푸터 없는 PopupShell)로 그립니다.
 * 같은 name 이면 이미 열린 창을 다시 씁니다. 팝업이 막히면 현재 창에서 엽니다.
 */
export function openPopup(url: string, name: string, size: { width: number; height: number }, opts: { fallback?: boolean } = {}): Window | null {
  const width = Math.min(size.width, window.screen.availWidth - 40);
  const height = Math.min(size.height, window.screen.availHeight - 60);
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const win = window.open(url, name, `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`);
  if (!win) {
    // 결제 창처럼 연 창으로 결과를 돌려받아야 하는 창은 현재 창에서 열지 않음 (호출한 쪽이 안내)
    if (opts.fallback !== false) window.location.assign(url);
    return null;
  }
  win.focus();
  return win;
}

/**
 * 팝업 닫기. 팝업 차단으로 현재 창에서 열렸으면(연 창 없음) 닫을 수 없으므로 이전 화면으로 돌아감
 */
export function closePopup(fallback = '/') {
  if (window.opener && !window.opener.closed) {
    window.close();
    return;
  }
  if (window.history.length > 1) window.history.back();
  else window.location.assign(fallback);
}

/** 팝업 → 연 창(opener) 알림. 같은 출처일 때만 받음 */
export type PopupMessage =
  | { type: 'greenstep:rejected'; id: string }
  | { type: 'greenstep:recorded'; approved: boolean }
  | { type: 'greenstep:paid'; kind: 'resume' | 'report'; ref: string; method: 'CARD' | 'TRANSFER' | 'EASY' }
  | { type: 'greenstep:reviewed'; target: 'activity' | 'record'; approved: boolean }
  | { type: 'greenstep:saved'; target: SavedTarget; message: string }
  | { type: 'greenstep:withdrawn' };

/** 입력 창(회원정보·관리자 수정·공지/FAQ)에서 저장한 대상 */
export type SavedTarget = 'profile' | 'youth' | 'member' | 'notice' | 'faq';

const TYPES = ['greenstep:rejected', 'greenstep:recorded', 'greenstep:paid', 'greenstep:reviewed', 'greenstep:saved', 'greenstep:withdrawn'];

export function notifyOpener(msg: PopupMessage) {
  try {
    window.opener?.postMessage(msg, window.location.origin);
  } catch {
    /* 연 창이 닫혔으면 무시 */
  }
}

export function onPopupMessage(handler: (msg: PopupMessage) => void): () => void {
  const listener = (e: MessageEvent) => {
    if (e.origin !== window.location.origin) return;
    const d = e.data as PopupMessage | undefined;
    if (d && typeof d === 'object' && TYPES.includes(d.type)) handler(d);
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}
