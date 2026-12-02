import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  MobileApi,
  MobileCommand,
  MobileProduct,
  MobileState,
} from '@cash-sloth/contracts';
import {
  calculateCashPayment,
  formatChf,
  parseChfInput,
  type Sale,
} from '@cash-sloth/domain';

function Sheet({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close?: (() => void) | undefined;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close?.();
      }}
    >
      <div className="sheet-title">
        <h2>{title}</h2>
        {close && (
          <button
            type="button"
            className="icon-button"
            aria-label="Schliessen"
            onClick={close}
          >
            ×
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}

function ProductEditor({
  product,
  busy,
  save,
  close,
  uncertain,
  recover,
}: {
  product: MobileProduct;
  busy: boolean;
  save: (value: MobileProduct) => Promise<void>;
  close: () => void;
  uncertain: boolean;
  recover: () => void;
}) {
  const [name, setName] = useState(product.name);
  const [price, setPrice] = useState(
    formatChf(product.unitPriceRappen).replace('CHF ', ''),
  );
  const [active, setActive] = useState(product.active);
  const [color, setColor] = useState(product.color);
  const [error, setError] = useState('');
  return (
    <Sheet title="Produkt bearbeiten" close={busy ? undefined : close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setError('');
          try {
            const value = {
              ...product,
              name,
              unitPriceRappen: parseChfInput(price),
              active,
              color,
            };
            void save(value)
              .then(close)
              .catch(() =>
                setError(
                  'Nicht gespeichert. Eingaben prüfen oder Speicherstatus erneut laden.',
                ),
              );
          } catch {
            setError(
              'Preis als CHF mit höchstens zwei Nachkommastellen eingeben.',
            );
          }
        }}
      >
        <label>
          Name
          <input
            autoFocus
            required
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Preis in CHF
          <input
            required
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </label>
        <label>
          Farbe
          <select
            value={color}
            onChange={(event) =>
              setColor(event.target.value as MobileProduct['color'])
            }
          >
            <option value="emerald">Smaragd</option>
            <option value="lime">Limette</option>
            <option value="gold">Gold</option>
            <option value="blue">Blau</option>
            <option value="rose">Rosé</option>
            <option value="slate">Schiefer</option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          Aktiv im Verkauf
        </label>
        <p className="muted">
          Deaktivieren entfernt die Kachel aus dem Verkauf. Der Platz bleibt
          hier bearbeitbar; frühere Verkäufe bleiben erhalten.
        </p>
        {error && <p role="alert">{error}</p>}
        {uncertain && (
          <button type="button" onClick={recover}>
            Gespeicherten Status prüfen
          </button>
        )}
        <button className="primary wide" disabled={busy} type="submit">
          Produkt speichern
        </button>
      </form>
    </Sheet>
  );
}

export function MobileApp({ api }: { api: MobileApi }) {
  const [state, setState] = useState<MobileState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [tab, setTab] = useState<'sell' | 'products' | 'sales'>('sell');
  const [editing, setEditing] = useState<MobileProduct | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [received, setReceived] = useState('');
  const [sales, setSales] = useState<readonly Sale[]>([]);
  const [detail, setDetail] = useState<Sale | null>(null);
  const active = useRef(false);
  const actionQueue = useRef<Promise<unknown>>(Promise.resolve());
  const actionCount = useRef(0);
  const uncertainRef = useRef(false);
  const alive = useRef(true);
  const reload = useCallback(async () => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    try {
      const next = await api.load();
      if (alive.current) {
        setState(next);
        uncertainRef.current = false;
        setUncertain(false);
        setError('');
      }
    } catch {
      if (alive.current) {
        uncertainRef.current = true;
        setUncertain(true);
        setError(
          'Speicherzustand nicht bestätigt. Bitte erneut prüfen. Keine weitere Zahlung annehmen.',
        );
      }
    } finally {
      active.current = false;
      if (alive.current) setBusy(false);
    }
  }, [api]);
  useEffect(() => {
    alive.current = true;
    void reload();
    const resume = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', resume);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', resume);
    };
  }, [reload]);
  const run = (command: MobileCommand): Promise<void> => {
    if (uncertainRef.current)
      return Promise.reject(new Error('STATUS_REQUIRED'));
    actionCount.current++;
    active.current = true;
    setBusy(true);
    setError('');
    const result = actionQueue.current.then(async () => {
      if (uncertainRef.current) throw new Error('STATUS_REQUIRED');
      try {
        const next = await api.execute(command);
        setState(next);
      } catch (cause) {
        const validation =
          cause instanceof Error &&
          ['DomainError', 'ZodError'].includes(cause.name);
        uncertainRef.current = !validation;
        setUncertain(!validation);
        setError(
          validation
            ? cause.name === 'ZodError'
              ? 'Eingaben sind ungültig. Namen und Preis prüfen.'
              : cause.message
            : 'Speicherergebnis ungewiss. Status prüfen; kein weiteres Bargeld annehmen.',
        );
        throw cause;
      }
    });
    actionQueue.current = result.catch(() => undefined);
    return result.finally(() => {
      actionCount.current--;
      active.current = actionCount.current > 0;
      setBusy(active.current);
    });
  };
  const act = (command: MobileCommand) => {
    void run(command).catch(() => undefined);
  };
  const showSales = async () => {
    if (active.current) return;
    setTab('sales');
    setBusy(true);
    active.current = true;
    try {
      setSales(await api.recentSales());
      setError('');
    } catch {
      setError('Verkäufe konnten nicht geladen werden.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  };
  if (state === null)
    return (
      <main className="startup">
        <img src="./icon.png" alt="" />
        <h1>Cash Sloth</h1>
        <p role="status">{busy ? 'Lokale Kasse wird geladen …' : error}</p>
        <button disabled={busy} onClick={() => void reload()}>
          Erneut prüfen
        </button>
      </main>
    );
  const pending = state.pending;
  const locked =
    busy || uncertain || pending !== null || state.receipt !== null;
  const cartLocked = uncertain || pending !== null || state.receipt !== null;
  let change: number | null = null;
  let cashValid = true;
  if (pending !== null) {
    try {
      change = calculateCashPayment(
        pending.amountDueRappen,
        pending.cashReceivedRappen ??
          (received.trim() === ''
            ? pending.amountDueRappen
            : parseChfInput(received)),
      ).changeRappen;
    } catch {
      cashValid = false;
    }
  }
  return (
    <div className="app">
      <header>
        <div className="brand">
          <img src="./icon.png" alt="Cash Sloth V3" />
          <div>
            <h1>Cash Sloth</h1>
            <span>Deine mobile Kasse</span>
          </div>
        </div>
        <span className="offline">
          <i />
          Lokal · Offline
        </span>
      </header>
      <nav aria-label="Hauptnavigation">
        <button
          disabled={locked}
          aria-current={tab === 'sell' ? 'page' : undefined}
          onClick={() => setTab('sell')}
        >
          Verkaufen
        </button>
        <button
          disabled={locked}
          aria-current={tab === 'products' ? 'page' : undefined}
          onClick={() => setTab('products')}
        >
          Produkte
        </button>
        <button
          disabled={locked}
          aria-current={tab === 'sales' ? 'page' : undefined}
          onClick={() => void showSales()}
        >
          Verkäufe
        </button>
      </nav>
      {error && (
        <aside className="error" role="alert">
          <p>{error}</p>
          {uncertain && (
            <button disabled={busy} onClick={() => void reload()}>
              Gespeicherten Status prüfen
            </button>
          )}
        </aside>
      )}
      <main>
        {tab === 'sell' && (
          <>
            <div className="section-heading">
              <h2>Schnell auswählen</h2>
              <span>CHF</span>
            </div>
            <section className="product-grid" aria-label="Produkte">
              {state.products
                .filter((p) => p.active)
                .map((product) => {
                  const quantity = state.cart.items
                    .filter((line) => line.productId === product.id)
                    .reduce((sum, line) => sum + line.quantity, 0);
                  return (
                    <button
                      className={`tile ${product.color}`}
                      key={product.id}
                      disabled={cartLocked}
                      onClick={() =>
                        act({ type: 'add', productId: product.id })
                      }
                      aria-label={`${product.name} hinzufügen, ${formatChf(product.unitPriceRappen)}`}
                    >
                      <span className="tile-top">
                        <span className="tile-mark" aria-hidden="true">
                          {product.name.slice(0, 1).toUpperCase()}
                        </span>
                        {quantity > 0 && (
                          <span
                            className="badge"
                            aria-label={`${quantity} im Warenkorb`}
                          >
                            {quantity}
                          </span>
                        )}
                      </span>
                      <span className="product-name">{product.name}</span>
                      <span className="price">
                        {formatChf(product.unitPriceRappen)}
                      </span>
                    </button>
                  );
                })}
            </section>
            {!state.products.some((p) => p.active) && (
              <p>
                Alle Produkte sind deaktiviert. Unter «Produkte» wieder
                aktivieren.
              </p>
            )}
            <section aria-label="Warenkorb" className="cart">
              <div className="section-heading">
                <h2>
                  Warenkorb{' '}
                  <small>
                    {state.cart.items.reduce(
                      (sum, line) => sum + line.quantity,
                      0,
                    )}
                  </small>
                </h2>
                <button
                  className="text-button"
                  disabled={locked || !state.cart.items.length}
                  onClick={() => setConfirmClear(true)}
                >
                  Leeren
                </button>
              </div>
              {!state.cart.items.length && (
                <div className="empty">
                  <span aria-hidden="true">＋</span>
                  <p>
                    Ein Produkt antippen.
                    <br />
                    <strong>Und los geht’s.</strong>
                  </p>
                </div>
              )}
              {state.cart.items.map((line) => (
                <article className="cart-line" key={line.id}>
                  <div className="line-name">
                    <strong>{line.productName}</strong>
                    <span>{formatChf(line.unitPriceRappen)} pro Stück</span>
                  </div>
                  <strong>{formatChf(line.lineTotalRappen)}</strong>
                  <div className="quantity-controls">
                    <button
                      disabled={cartLocked}
                      aria-label={`${line.productName} verringern`}
                      onClick={() =>
                        act({ type: 'adjust', lineId: line.id, delta: -1 })
                      }
                    >
                      −
                    </button>
                    <output aria-label={`${line.productName} Anzahl`}>
                      {line.quantity}
                    </output>
                    <button
                      disabled={cartLocked || line.quantity >= 9999}
                      aria-label={`${line.productName} erhöhen`}
                      onClick={() =>
                        act({ type: 'adjust', lineId: line.id, delta: 1 })
                      }
                    >
                      +
                    </button>
                    <button
                      className="text-button remove"
                      disabled={locked}
                      aria-label={`${line.productName} entfernen`}
                      onClick={() => act({ type: 'remove', lineId: line.id })}
                    >
                      Entfernen
                    </button>
                  </div>
                </article>
              ))}
            </section>
          </>
        )}
        {tab === 'products' && (
          <section>
            <div className="section-heading">
              <h2>Deine sechs Produkte</h2>
            </div>
            <p className="muted">
              Namen, Preise und Farben anpassen. Historische Verkäufe behalten
              ihre ursprünglichen Werte.
            </p>
            {state.products.map((product, index) => (
              <button
                className="product-edit"
                key={product.id}
                disabled={locked}
                onClick={() => setEditing(product)}
              >
                <span className={`swatch ${product.color}`}>{index + 1}</span>
                <span>
                  <strong>{product.name}</strong>
                  <small>
                    {product.active
                      ? formatChf(product.unitPriceRappen)
                      : 'Deaktiviert'}
                  </small>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            ))}
          </section>
        )}
        {tab === 'sales' && (
          <section>
            <div className="section-heading">
              <h2>Letzte 20 Verkäufe</h2>
              <button disabled={busy} onClick={() => void showSales()}>
                Aktualisieren
              </button>
            </div>
            {sales.length === 0 && <p>Noch keine gespeicherten Verkäufe.</p>}
            {sales.map((sale) => (
              <button
                className="sale-row"
                key={sale.id}
                onClick={() => setDetail(sale)}
              >
                <span>
                  <strong>
                    {new Date(sale.completedAt).toLocaleString('de-CH')}
                  </strong>
                  <small>
                    {sale.items.reduce((sum, line) => sum + line.quantity, 0)}{' '}
                    Artikel · Bar
                  </small>
                </span>
                <strong>{formatChf(sale.amountDueRappen)}</strong>
              </button>
            ))}
          </section>
        )}
      </main>
      {tab === 'sell' && (
        <footer>
          <div>
            <span>Total</span>
            <strong aria-live="polite">
              {formatChf(state.cart.subtotalRappen)}
            </strong>
          </div>
          <button
            className="primary"
            disabled={locked || !state.cart.items.length}
            onClick={() => {
              setReceived('');
              act({ type: 'prepare' });
            }}
          >
            Bar bezahlen <span aria-hidden="true">→</span>
          </button>
        </footer>
      )}
      {editing && (
        <ProductEditor
          product={editing}
          busy={busy || uncertain}
          save={(product) => run({ type: 'product', product })}
          close={() => setEditing(null)}
          uncertain={uncertain}
          recover={() => void reload()}
        />
      )}
      {confirmClear && (
        <Sheet title="Warenkorb leeren?" close={() => setConfirmClear(false)}>
          <p>Alle Positionen aus diesem Warenkorb entfernen?</p>
          <button
            className="primary wide"
            disabled={locked}
            onClick={() => {
              setConfirmClear(false);
              act({ type: 'clear' });
            }}
          >
            Ja, Warenkorb leeren
          </button>
        </Sheet>
      )}
      {pending && (
        <Sheet
          title={
            pending.status === 'confirmed'
              ? 'Bargeld bestätigt'
              : 'Bar bezahlen'
          }
        >
          <div className="checkout-total">
            <span>Barbetrag</span>
            <strong>{formatChf(pending.amountDueRappen)}</strong>
            <small>
              Warenwert {formatChf(pending.subtotalRappen)} · Rundung{' '}
              {pending.roundingAdjustmentRappen > 0 ? '+' : ''}
              {pending.roundingAdjustmentRappen} Rp.
            </small>
          </div>
          {pending.status === 'prepared' ? (
            <>
              <label>
                Erhalten in CHF <span className="muted">(optional)</span>
                <input
                  inputMode="decimal"
                  placeholder="Passend erhalten"
                  value={received}
                  disabled={busy || uncertain}
                  onChange={(event) => setReceived(event.target.value)}
                />
              </label>
              <p className="change">
                Rückgeld{' '}
                <strong>
                  {cashValid && change !== null
                    ? formatChf(change)
                    : 'Betrag prüfen'}
                </strong>
              </p>
              <p className="muted">
                Erst bestätigen, wenn das Bargeld tatsächlich erhalten wurde.
              </p>
            </>
          ) : (
            <>
              <p>
                Bargelderhalt ist dauerhaft erfasst. Kein weiteres Geld
                annehmen. Den gespeicherten Vorgang abschliessen.
              </p>
              <p>
                Erhalten: {formatChf(pending.cashReceivedRappen!)} · Rückgeld:{' '}
                {formatChf(change ?? 0)}
              </p>
              <small className="sale-id">
                Vorgang {pending.idempotencyKey}
              </small>
            </>
          )}
          {pending.status === 'prepared' && (
            <p className="muted">
              Bei Wiederaufnahme: Prüfen, ob Bargeld bereits erhalten wurde.
              Bereits erhaltenes Geld hier bestätigen, kein zweites Mal
              kassieren.
            </p>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {uncertain ? (
            <button
              className="primary wide"
              disabled={busy}
              onClick={() => void reload()}
            >
              Gespeicherten Status prüfen
            </button>
          ) : (
            <button
              className="primary wide"
              disabled={busy || !cashValid}
              onClick={() => act({ type: 'confirm', cashReceived: received })}
            >
              {busy
                ? 'Wird gespeichert …'
                : pending.status === 'confirmed'
                  ? 'Diesen Verkauf abschliessen'
                  : 'Bargeld erhalten · Verkauf buchen'}
            </button>
          )}
          {pending.status === 'prepared' && (
            <button
              className="text-button wide"
              disabled={busy || uncertain}
              onClick={() => act({ type: 'cancel' })}
            >
              Kein Bargeld erhalten · Abbrechen
            </button>
          )}
        </Sheet>
      )}
      {state.receipt && (
        <Sheet title="Verkauf gespeichert">
          <div className="success-mark" aria-hidden="true">
            ✓
          </div>
          <p className="center">Barzahlung erfolgreich gespeichert</p>
          <div className="checkout-total">
            <strong>{formatChf(state.receipt.amountDueRappen)}</strong>
          </div>
          <p className="change">
            Rückgeld{' '}
            <strong>{formatChf(state.receipt.payment.changeRappen)}</strong>
          </p>
          <small className="sale-id">{state.receipt.id}</small>
          {error && <p role="alert">{error}</p>}
          <button
            className="primary wide"
            disabled={busy}
            onClick={() =>
              uncertain ? void reload() : act({ type: 'acknowledge' })
            }
          >
            {uncertain ? 'Gespeicherten Status prüfen' : 'Nächster Verkauf →'}
          </button>
        </Sheet>
      )}
      {detail && (
        <Sheet title="Gespeicherter Verkauf" close={() => setDetail(null)}>
          <p>{new Date(detail.completedAt).toLocaleString('de-CH')}</p>
          {detail.items.map((line) => (
            <p className="detail-line" key={line.id}>
              <span>
                {line.quantity} × {line.productName}
                <small>{formatChf(line.unitPriceRappen)} pro Stück</small>
              </span>
              <strong>{formatChf(line.lineTotalRappen)}</strong>
            </p>
          ))}
          <p>Warenwert: {formatChf(detail.subtotalRappen)}</p>
          <p>Rundung: {detail.roundingAdjustmentRappen} Rp.</p>
          <p>
            <strong>Bar: {formatChf(detail.amountDueRappen)}</strong>
          </p>
          <p>
            Erhalten: {formatChf(detail.payment.cashReceivedRappen)} · Rückgeld:{' '}
            {formatChf(detail.payment.changeRappen)}
          </p>
          <small className="sale-id">{detail.id}</small>
        </Sheet>
      )}
      <span className="sr-only" role="status">
        {busy ? 'Wird gespeichert' : 'Bereit'}
      </span>
    </div>
  );
}
