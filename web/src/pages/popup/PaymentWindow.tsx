import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PayMethod } from '../../data/types';
import { PopupShell } from '../../components/PopupShell';
import { Icon } from '../../components/Icon';
import { closePopup, notifyOpener } from '../../lib/popup';
import { PAY_METHODS } from '../../lib/sroi';
import { won } from '../../lib/format';

/**
 * 결제 창 목업 — 새 창(/popup/pay?kind=resume|report&ref&item&amount).
 * 결제 수단을 고르고 동의 후 결제하면 연 창에 결제 수단을 알리고 닫힙니다. 실제 결제(PG)·청구는 없습니다.
 */
const CARDS = ['GreenStep카드', '하나로카드', '푸른카드', '새싹카드'];
const BANKS = ['그린은행', '새싹은행', '푸른은행'];
const EASY = ['그린페이', '스텝페이'];

export default function PaymentWindow() {
  const [params] = useSearchParams();
  const kind = params.get('kind') === 'report' ? 'report' : 'resume';
  const ref = params.get('ref') ?? '';
  const item = params.get('item') ?? (kind === 'report' ? 'ESG 경영 보고서' : '봉사 이력서');
  const amount = Number(params.get('amount') ?? 0);
  const [method, setMethod] = useState<PayMethod>('CARD');
  const [sub, setSub] = useState(CARDS[0]);
  const [agree, setAgree] = useState(false);
  const [step, setStep] = useState<'form' | 'paying' | 'done'>('form');
  const [error, setError] = useState('');
  const options = method === 'CARD' ? CARDS : method === 'TRANSFER' ? BANKS : EASY;

  const pay = () => {
    setError('');
    if (!agree) return setError('결제 내용 확인 및 동의에 체크해 주세요.');
    setStep('paying');
    window.setTimeout(() => {
      setStep('done');
      notifyOpener({ type: 'greenstep:paid', kind, ref, method });
      window.setTimeout(() => closePopup(), 900);
    }, 1000);
  };

  return (
    <PopupShell
      title="결제하기"
      actions={
        step === 'form' ? (
          <>
            <button className="button" onClick={() => closePopup()}>취소</button>
            <button className="button primary" onClick={pay}>{won(amount)}원 결제하기</button>
          </>
        ) : (
          <button className="button" disabled>{step === 'paying' ? '결제 처리 중…' : '결제 완료'}</button>
        )
      }
    >
      {step === 'done' ? (
        <div className="empty-state">
          <span className="caption-check" style={{ width: 56, height: 56 }}><Icon name="check" /></span>
          <h3 className="text-xl font-bold">결제가 완료되었습니다</h3>
          <p>{item} · {won(amount)}원</p>
          <p className="text-[13px] text-muted">잠시 후 창이 닫히고 {kind === 'report' ? '보고서를 발행할 수 있습니다' : '봉사 이력서가 발급됩니다'}.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="alert info">
            <Icon name="info" small />
            <p className="flex-1 text-[13px]">결제 창 목업입니다. 실제 결제나 청구는 이루어지지 않습니다.</p>
          </div>
          <section className="rounded-lg bg-surface p-5">
            <p className="text-[13px] text-muted">주문 상품</p>
            <p className="mt-1 font-bold">{item}</p>
            <div className="mt-3 flex items-end justify-between border-t border-line pt-3">
              <span className="text-[14px] text-muted">결제 금액 (부가세 포함)</span>
              <strong className="text-[24px]">{won(amount)}<small className="ml-1 text-base font-normal">원</small></strong>
            </div>
          </section>
          <section>
            <p className="mb-2 text-[15px] font-bold">결제 수단</p>
            <div className="grid grid-cols-3 gap-2">
              {PAY_METHODS.map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  className="button"
                  aria-pressed={method === v}
                  style={method === v ? { borderColor: 'var(--primary)', background: 'var(--soft)', color: 'var(--hover)', fontWeight: 700 } : undefined}
                  disabled={step !== 'form'}
                  onClick={() => {
                    setMethod(v);
                    setSub((v === 'CARD' ? CARDS : v === 'TRANSFER' ? BANKS : EASY)[0]);
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="field mt-3">
              <label htmlFor="pay-sub">{method === 'CARD' ? '카드사' : method === 'TRANSFER' ? '은행' : '간편결제'}</label>
              <select id="pay-sub" value={sub} disabled={step !== 'form'} onChange={(e) => setSub(e.target.value)}>
                {options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              {method === 'CARD' && <p className="help">일시불 · 목업이라 카드 번호는 받지 않습니다.</p>}
            </div>
          </section>
          <label className="check">
            <input type="checkbox" checked={agree} disabled={step !== 'form'} onChange={(e) => setAgree(e.target.checked)} />
            <span>
              <strong>[필수]</strong> 주문 내용을 확인했으며 결제에 동의합니다. 발급·발행된 문서는 확인번호가 부여되어 환불되지 않습니다.
            </span>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {step === 'paying' && <p className="text-center text-muted">결제를 처리하고 있습니다…</p>}
        </div>
      )}
    </PopupShell>
  );
}
