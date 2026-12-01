import type { PayMethod } from '../data/types';
import { onPopupMessage, openPopup } from './popup';

/**
 * 목업 결제 창 열기 — 새 브라우저 창(/popup/pay)에서 결제 수단을 고르고 결제하면 결제 수단을 돌려줍니다.
 * 실제 결제(PG)는 없습니다. 창을 닫으면 PaymentCancelled, 팝업이 막히면 안내 오류.
 */
export class PaymentCancelled extends Error {
  constructor() {
    super('결제를 취소했습니다.');
    this.name = 'PaymentCancelled';
  }
}

export function requestPayment(kind: 'resume' | 'report', item: string, amount: number): Promise<PayMethod> {
  const ref = `${kind}-${Date.now()}`;
  const q = new URLSearchParams({ kind, ref, item, amount: String(amount) });
  return new Promise((resolve, reject) => {
    const win = openPopup(`/popup/pay?${q}`, 'greenstep-pay', { width: 520, height: 760 }, { fallback: false });
    if (!win) {
      reject(new Error('팝업이 차단되어 결제 창을 열 수 없습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.'));
      return;
    }
    let done = false;
    const off = onPopupMessage((msg) => {
      if (msg.type !== 'greenstep:paid' || msg.ref !== ref) return;
      done = true;
      cleanup();
      resolve(msg.method);
    });
    const timer = window.setInterval(() => {
      if (!win.closed || done) return;
      // 창이 닫힌 직후 도착하는 결제 완료 알림을 잠깐 기다림
      window.setTimeout(() => {
        if (done) return;
        cleanup();
        reject(new PaymentCancelled());
      }, 400);
      window.clearInterval(timer);
    }, 500);
    function cleanup() {
      off();
      window.clearInterval(timer);
    }
  });
}
