import type { MobileState } from '@cash-sloth/contracts';
import {
  formatChf,
  parseChfInput,
  previewCash,
  type Sale,
} from '@cash-sloth/domain';
import { Sheet } from './sheet.js';
import { Icon } from './icon.js';

export function CashCheckout({
  state,
  received,
  setReceived,
  busy,
  uncertain,
  error,
  recover,
  confirm,
  cancel,
}: {
  state: MobileState;
  received: string;
  setReceived: (value: string) => void;
  busy: boolean;
  uncertain: boolean;
  error: string;
  recover: () => void;
  confirm: () => void;
  cancel: () => void;
}) {
  const pending = state.pending;
  if (!pending) return null;
  let cash: ReturnType<typeof previewCash> | null = null;
  try {
    cash = previewCash(
      pending.amountDueRappen,
      pending.cashReceivedRappen ??
        (received.trim() === ''
          ? pending.amountDueRappen
          : parseChfInput(received)),
    );
  } catch {
    /* An invalid preview is explained inline; the shared application still validates submission. */
  }
  const confirmed = pending.status === 'confirmed';
  return (
    <Sheet
      title={confirmed ? 'Bargeld bestätigt' : 'Bar bezahlen'}
      className="checkout-sheet"
      actions={
        <>
          {uncertain ? (
            <button className="primary" disabled={busy} onClick={recover}>
              Gespeicherten Status prüfen
            </button>
          ) : (
            <button
              className="primary"
              disabled={busy || cash?.sufficient !== true}
              onClick={confirm}
            >
              {busy
                ? 'Wird gespeichert …'
                : confirmed
                  ? 'Diesen Verkauf abschliessen'
                  : 'Bargeld erhalten · Verkauf buchen'}
            </button>
          )}
          {!confirmed && (
            <button
              className="text-button"
              disabled={busy || uncertain}
              onClick={cancel}
            >
              Kein Bargeld erhalten · Abbrechen
            </button>
          )}
        </>
      }
    >
      <div className="checkout-layout">
        <section className="order-summary" aria-label="Bestellübersicht">
          <span className="eyebrow">DEIN VERKAUF</span>
          <h3>
            {state.cart.items.reduce((sum, line) => sum + line.quantity, 0)}{' '}
            Artikel im Warenkorb
          </h3>
          <ul>
            {state.cart.items.map((line) => (
              <li key={line.id}>
                <span>
                  <b>{line.quantity} ×</b> {line.productName}
                  <small>{formatChf(line.unitPriceRappen)} pro Stück</small>
                </span>
                <strong>{formatChf(line.lineTotalRappen)}</strong>
              </li>
            ))}
          </ul>
          <p className="summary-row">
            <span>Warenwert</span>
            <strong>{formatChf(pending.subtotalRappen)}</strong>
          </p>
          <p className="summary-row">
            <span>Barrundung</span>
            <span>
              {pending.roundingAdjustmentRappen > 0 ? '+' : ''}
              {pending.roundingAdjustmentRappen} Rp.
            </span>
          </p>
        </section>
        <section className="cash-entry" aria-label="Barzahlung">
          <div className="checkout-total">
            <span>Barbetrag</span>
            <strong>{formatChf(pending.amountDueRappen)}</strong>
          </div>
          {!confirmed ? (
            <>
              <label>
                Erhalten in CHF <span className="muted">(optional)</span>
                <input
                  inputMode="decimal"
                  placeholder="Passend erhalten"
                  value={received}
                  disabled={busy || uncertain}
                  aria-invalid={cash?.sufficient !== true}
                  aria-describedby="cash-feedback"
                  onChange={(event) => setReceived(event.target.value)}
                />
              </label>
              <p
                className={`cash-feedback ${cash?.sufficient !== true ? 'invalid' : ''}`}
                id="cash-feedback"
                role="status"
              >
                {cash === null
                  ? 'Gültigen CHF-Betrag eingeben, zum Beispiel 10.00.'
                  : !cash.sufficient
                    ? `Es fehlen ${formatChf(cash.remainingRappen)}. Betrag erhöhen.`
                    : received.trim() === ''
                      ? 'Leer lassen, wenn der Barbetrag passend erhalten wurde.'
                      : 'Betrag reicht für die Barzahlung.'}
              </p>
            </>
          ) : (
            <p className="recovery-note">
              Bargelderhalt ist dauerhaft erfasst. Kein weiteres Geld annehmen.
              Den gespeicherten Vorgang abschliessen.
            </p>
          )}
          <p className="change">
            Rückgeld{' '}
            <strong>
              {cash?.sufficient ? formatChf(cash.changeRappen) : '—'}
            </strong>
          </p>
          {confirmed && (
            <p className="muted">
              Erhalten: {formatChf(pending.cashReceivedRappen!)}
              <small className="sale-id">
                Vorgang {pending.idempotencyKey}
              </small>
            </p>
          )}
        </section>
      </div>
      {!confirmed && (
        <p className="recovery-note">
          Erst bestätigen, wenn das Bargeld tatsächlich erhalten wurde. Bei
          Wiederaufnahme prüfen, ob bereits kassiert wurde – kein zweites Mal
          Geld annehmen.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </Sheet>
  );
}

export function Receipt({
  sale,
  error,
  uncertain,
  busy,
  next,
}: {
  sale: Sale;
  error: string;
  uncertain: boolean;
  busy: boolean;
  next: () => void;
}) {
  return (
    <Sheet
      title="Verkauf gespeichert"
      className="receipt-sheet"
      actions={
        <button className="primary" disabled={busy} onClick={next}>
          {uncertain ? 'Gespeicherten Status prüfen' : 'Nächster Verkauf →'}
        </button>
      }
    >
      <div className="success-mark">
        <Icon name="check" />
      </div>
      <p className="center muted">Barzahlung erfolgreich gespeichert</p>
      <div className="checkout-total">
        <strong>{formatChf(sale.amountDueRappen)}</strong>
      </div>
      <p className="change">
        Rückgeld <strong>{formatChf(sale.payment.changeRappen)}</strong>
      </p>
      <p className="center muted">
        Erhalten {formatChf(sale.payment.cashReceivedRappen)}
      </p>
      <small className="sale-id">{sale.id}</small>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </Sheet>
  );
}
