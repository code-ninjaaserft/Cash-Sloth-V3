import type { MobileProduct } from '@cash-sloth/contracts';
import { formatChf, type Cart } from '@cash-sloth/domain';
import { Icon } from './icon.js';

export function ProductGrid({
  products,
  cart,
  locked,
  busy,
  add,
}: {
  products: readonly MobileProduct[];
  cart: Cart;
  locked: boolean;
  busy: boolean;
  add: (id: string) => void;
}) {
  return (
    <section className="catalog-panel" aria-label="Produktauswahl">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">DEINE KASSE</span>
          <h2>Was darf’s sein?</h2>
        </div>
        <span className="catalog-hint" role="status">
          {busy ? 'Wird gespeichert …' : 'Antippen & hinzufügen'}
        </span>
      </div>
      <div
        className="catalog-scroll"
        tabIndex={0}
        aria-label="Produkte scrollen"
      >
        <div className="product-grid" aria-label="Produkte">
          {products
            .filter((p) => p.active)
            .map((product, index) => {
              const quantity = cart.items
                .filter((line) => line.productId === product.id)
                .reduce((sum, line) => sum + line.quantity, 0);
              return (
                <button
                  className={`tile ${product.color} ${quantity ? 'is-selected' : ''}`}
                  key={product.id}
                  disabled={locked}
                  onClick={() => add(product.id)}
                aria-label={`${product.name} hinzufügen, ${formatChf(product.unitPriceRappen)}${quantity > 0 ? `, ${quantity} im Warenkorb` : ''}`}
                >
                  <span className="tile-top">
                    <span className="tile-mark" aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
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
                  <span className="tile-bottom">
                    <span className="price">
                      {formatChf(product.unitPriceRappen)}
                    </span>
                    <span className="tile-add" aria-hidden="true">
                      +
                    </span>
                  </span>
                </button>
              );
            })}
        </div>
        {!products.some((p) => p.active) && (
          <div className="empty">
            <Icon name="grid" />
            <h3>Platz für deine Produkte</h3>
            <p>Unter «Produkte» einen der sechs Plätze aktivieren.</p>
          </div>
        )}
      </div>
    </section>
  );
}
