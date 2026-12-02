import { useId, useState } from 'react';
import type { MobileProduct } from '@cash-sloth/contracts';
import { formatChf, parseChfInput } from '@cash-sloth/domain';
import { Sheet } from './sheet.js';

export function ProductEditor({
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
  const formId = useId();
  const [name, setName] = useState(product.name);
  const [price, setPrice] = useState(
    formatChf(product.unitPriceRappen).replace('CHF ', ''),
  );
  const [active, setActive] = useState(product.active);
  const [color, setColor] = useState(product.color);
  const [error, setError] = useState('');
  return (
    <Sheet
      title="Produkt bearbeiten"
      close={busy ? undefined : close}
      className="editor-sheet"
      actions={
        <>
          {uncertain && (
            <button type="button" onClick={recover}>
              Gespeicherten Status prüfen
            </button>
          )}
          <button
            className="primary"
            disabled={busy}
            type="submit"
            form={formId}
          >
            Produkt speichern
          </button>
        </>
      }
    >
      <p className="muted">
        Dein Sortiment, dein Stil. Frühere Verkäufe behalten ihre ursprünglichen
        Preise und Namen.
      </p>
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          setError('');
          try {
            void save({
              ...product,
              name,
              unitPriceRappen: parseChfInput(price),
              active,
              color,
            })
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
        <div className="form-row">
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
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          <span>
            Aktiv im Verkauf
            <small>Deaktivierte Plätze bleiben hier bearbeitbar.</small>
          </span>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Sheet>
  );
}
