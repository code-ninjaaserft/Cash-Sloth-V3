import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  MobileApi,
  MobileCommand,
  MobileProduct,
  MobileState,
} from '@cash-sloth/contracts';
import { formatChf, type Sale } from '@cash-sloth/domain';
import { Icon } from './ui/icon.js';
import { Sheet } from './ui/sheet.js';
import { ProductEditor } from './ui/product-editor.js';
import { ProductGrid } from './ui/catalog.js';
import { CartDock, CartPanel } from './ui/cart.js';
import { CashCheckout, Receipt } from './ui/checkout.js';
import { useSplitView } from './ui/layout.js';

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
  const [cartExpanded, setCartExpanded] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const split = useSplitView(mainRef, `${tab}-${state !== null}`);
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
  const locked =
    busy || uncertain || state.pending !== null || state.receipt !== null;
  const cartLocked =
    uncertain || state.pending !== null || state.receipt !== null;
  const modalOpen =
    editing !== null ||
    confirmClear ||
    state.pending !== null ||
    state.receipt !== null ||
    detail !== null ||
    (tab === 'sell' && cartExpanded && !split);
  const checkout = () => {
    setReceived('');
    setCartExpanded(false);
    act({ type: 'prepare' });
  };
  const cartProps = {
    cart: state.cart,
    locked,
    cartLocked,
    act,
    clear: () => setConfirmClear(true),
    checkout,
    error,
    uncertain,
    recover: () => void reload(),
  };
  return (
    <div className="app">
      <header
        className="app-header"
        inert={modalOpen}
        aria-hidden={modalOpen || undefined}
      >
        <div className="brand">
          <img src="./icon.png" alt="Cash Sloth V3" />
          <div>
            <h1>Cash Sloth</h1>
            <span>Einfach verkaufen.</span>
          </div>
        </div>
        <nav className="app-nav" aria-label="Hauptnavigation">
          <button
            disabled={locked}
            aria-current={tab === 'sell' ? 'page' : undefined}
            onClick={() => setTab('sell')}
          >
            <Icon name="grid" />
            Verkaufen
          </button>
          <button
            disabled={locked}
            aria-current={tab === 'products' ? 'page' : undefined}
            onClick={() => setTab('products')}
          >
            <Icon name="edit" />
            Produkte
          </button>
          <button
            disabled={locked}
            aria-current={tab === 'sales' ? 'page' : undefined}
            onClick={() => void showSales()}
          >
            <Icon name="receipt" />
            Verkäufe
          </button>
        </nav>
        <span className="offline">
          <span aria-hidden="true">●</span> Lokal · Offline
        </span>
      </header>
      {error && (
        <aside
          className="app-alert error"
          role="alert"
          inert={modalOpen}
          aria-hidden={modalOpen || undefined}
        >
          <p>{error}</p>
          {uncertain && (
            <button disabled={busy} onClick={() => void reload()}>
              Gespeicherten Status prüfen
            </button>
          )}
        </aside>
      )}
      <main
        ref={mainRef}
        className={tab === 'sell' ? 'selling' : 'management'}
        inert={modalOpen}
        aria-hidden={modalOpen || undefined}
      >
        {tab === 'sell' && (
          <>
            <ProductGrid
              products={state.products}
              cart={state.cart}
              locked={cartLocked}
              busy={busy}
              add={(productId) => act({ type: 'add', productId })}
            />
            {split ? (
              <CartPanel {...cartProps} />
            ) : (
              <>
                <CartDock
                  cart={state.cart}
                  locked={locked}
                  expanded={cartExpanded}
                  expand={() => setCartExpanded(true)}
                  checkout={checkout}
                />
                {!cartExpanded && <div id="cart-panel" hidden />}
              </>
            )}
          </>
        )}
        {tab === 'products' && (
          <section className="management-content">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">DEIN SORTIMENT</span>
                <h2>Sechs Plätze. Deine Auswahl.</h2>
              </div>
            </div>
            <p className="muted">
              Namen, Preise und Farben anpassen. Gespeicherte Verkäufe behalten
              ihre ursprünglichen Werte.
            </p>
            <div className="product-edit-list">
              {state.products.map((product, index) => (
                <button
                  className="product-edit"
                  key={product.id}
                  disabled={locked}
                  onClick={() => setEditing(product)}
                >
                  <span className={`swatch ${product.color}`}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span>
                    <strong>{product.name}</strong>
                    <small>
                      {product.active
                        ? formatChf(product.unitPriceRappen)
                        : 'Deaktiviert'}
                    </small>
                  </span>
                  <Icon name="edit" />
                </button>
              ))}
            </div>
          </section>
        )}
        {tab === 'sales' && (
          <section className="management-content">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">LOKAL GESPEICHERT</span>
                <h2>Deine letzten Verkäufe</h2>
              </div>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => void showSales()}
              >
                Aktualisieren
              </button>
            </div>
            <p className="muted">
              Die letzten 20 Verkäufe. Alle Beträge und Artikel bleiben im
              ursprünglichen Stand erhalten.
            </p>
            {sales.length === 0 && (
              <div className="empty">
                <Icon name="receipt" />
                <h3>Hier beginnt dein Verkaufstag</h3>
                <p>Dein erster abgeschlossener Verkauf erscheint hier.</p>
              </div>
            )}
            {sales.map((sale) => (
              <button
                className="sale-row"
                key={sale.id}
                onClick={() => setDetail(sale)}
              >
                <span className="history-icon">
                  <Icon name="receipt" />
                </span>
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
      {tab === 'sell' &&
        cartExpanded &&
        !split &&
        !state.pending &&
        !state.receipt && (
          <Sheet
            title="Warenkorb"
            close={() => setCartExpanded(false)}
            className="cart-sheet"
            inactive={confirmClear}
          >
            {(dismiss) => <CartPanel {...cartProps} collapse={dismiss} />}
          </Sheet>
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
        <Sheet
          title="Warenkorb leeren?"
          close={() => setConfirmClear(false)}
          actions={
            <button
              className="primary"
              disabled={locked}
              onClick={() => {
                setConfirmClear(false);
                act({ type: 'clear' });
              }}
            >
              Ja, Warenkorb leeren
            </button>
          }
        >
          <p>
            Alle Positionen aus diesem Warenkorb entfernen? Gespeicherte
            Verkäufe bleiben erhalten.
          </p>
        </Sheet>
      )}
      <CashCheckout
        state={state}
        received={received}
        setReceived={setReceived}
        busy={busy}
        uncertain={uncertain}
        error={error}
        recover={() => void reload()}
        confirm={() => act({ type: 'confirm', cashReceived: received })}
        cancel={() => act({ type: 'cancel' })}
      />
      {state.receipt && (
        <Receipt
          sale={state.receipt}
          error={error}
          uncertain={uncertain}
          busy={busy}
          next={() =>
            uncertain ? void reload() : act({ type: 'acknowledge' })
          }
        />
      )}
      {detail && (
        <Sheet title="Gespeicherter Verkauf" close={() => setDetail(null)}>
          <p className="muted">
            {new Date(detail.completedAt).toLocaleString('de-CH')}
          </p>
          {detail.items.map((line) => (
            <p className="detail-line" key={line.id}>
              <span>
                {line.quantity} × {line.productName}
                <small>{formatChf(line.unitPriceRappen)} pro Stück</small>
              </span>
              <strong>{formatChf(line.lineTotalRappen)}</strong>
            </p>
          ))}
          <p className="summary-row">
            <span>Warenwert</span>
            <strong>{formatChf(detail.subtotalRappen)}</strong>
          </p>
          <p className="summary-row">
            <span>Rundung</span>
            <span>{detail.roundingAdjustmentRappen} Rp.</span>
          </p>
          <p className="summary-row">
            <strong>Bar</strong>
            <strong>{formatChf(detail.amountDueRappen)}</strong>
          </p>
          <p className="muted">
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
