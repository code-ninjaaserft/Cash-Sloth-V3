import { formatChf, type Cart } from '@cash-sloth/domain';
import type { MobileCommand } from '@cash-sloth/contracts';
import { Icon } from './icon.js';

export function CheckoutButton({
  locked,
  empty,
  checkout,
}: {
  locked: boolean;
  empty: boolean;
  checkout: () => void;
}) {
  return (
    <button
      className="primary checkout-button"
      disabled={locked || empty}
      onClick={checkout}
    >
      Bar bezahlen <span aria-hidden="true">→</span>
    </button>
  );
}
export function CartDock({
  cart,
  locked,
  expanded,
  expand,
  checkout,
}: {
  cart: Cart;
  locked: boolean;
  expanded: boolean;
  expand: () => void;
  checkout: () => void;
}) {
  const quantity = cart.items.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <footer className="cart-dock">
      <button
        className="cart-summary"
        aria-label={`Warenkorb öffnen, ${quantity} Artikel, ${formatChf(cart.subtotalRappen)}`}
        aria-expanded={expanded}
        aria-controls="cart-panel"
        onClick={expand}
      >
        <span className="cart-symbol">
          <Icon name="cart" />
          <span className="cart-count">{quantity}</span>
        </span>
        <span className="dock-amount">
          <span>Warenkorb · {quantity} Artikel</span>
          <strong aria-live="polite">{formatChf(cart.subtotalRappen)}</strong>
        </span>
        <Icon name="up" />
      </button>
      <CheckoutButton
        locked={locked}
        empty={!cart.items.length}
        checkout={checkout}
      />
    </footer>
  );
}
export function CartPanel({
  cart,
  locked,
  cartLocked,
  act,
  clear,
  checkout,
  collapse,
  error,
  uncertain,
  recover,
}: {
  cart: Cart;
  locked: boolean;
  cartLocked: boolean;
  act: (command: MobileCommand) => void;
  clear: () => void;
  checkout: () => void;
  collapse?: (() => void) | undefined;
  error: string;
  uncertain: boolean;
  recover: () => void;
}) {
  const quantity = cart.items.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <section className="cart-panel" id="cart-panel" aria-label="Warenkorb">
      <div className="cart-heading">
        <div>
          <span className="eyebrow">AKTUELLER VERKAUF</span>
          <h2 tabIndex={-1}>
            Warenkorb <span className="line-count">{quantity}</span>
          </h2>
        </div>
        <div className="cart-heading-actions">
          <button
            className="text-button"
            disabled={locked || !cart.items.length}
            onClick={clear}
          >
            Leeren
          </button>
          {collapse && (
            <button
              className="icon-button"
              aria-label="Warenkorb einklappen"
              onClick={collapse}
            >
              <Icon name="down" />
            </button>
          )}
        </div>
      </div>
      {error && (
        <div className="cart-alert error" role="alert">
          {error}
        </div>
      )}
      <div
        className="cart-lines"
        tabIndex={0}
        aria-label="Warenkorbpositionen scrollen"
      >
        {!cart.items.length && (
          <div className="empty">
            <Icon name="cart" />
            <h3>Bereit für den ersten Artikel</h3>
            <p>Ein Produkt antippen – der Warenkorb wartet hier auf dich.</p>
          </div>
        )}
        {cart.items.map((line) => (
          <article className="cart-line" key={line.id}>
            <div className="line-name">
              <strong>{line.productName}</strong>
              <span>{formatChf(line.unitPriceRappen)} pro Stück</span>
            </div>
            <strong className="line-total">
              {formatChf(line.lineTotalRappen)}
            </strong>
            <div className="quantity-controls">
              <div className="stepper">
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
              </div>
              <button
                className="icon-button remove"
                disabled={locked}
                aria-label={`${line.productName} entfernen`}
                onClick={() => act({ type: 'remove', lineId: line.id })}
              >
                <Icon name="trash" />
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="cart-checkout">
        <div className="total-row">
          <span>
            Total <small>vor Barrundung</small>
          </span>
          <strong aria-live="polite">{formatChf(cart.subtotalRappen)}</strong>
        </div>
        {uncertain ? (
          <button className="primary" onClick={recover}>
            Gespeicherten Status prüfen
          </button>
        ) : (
          <CheckoutButton
            locked={locked}
            empty={!cart.items.length}
            checkout={checkout}
          />
        )}
      </div>
    </section>
  );
}
