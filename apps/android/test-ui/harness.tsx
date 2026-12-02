// Browser-only test composition. This entry is never packaged into the APK.
import { createRoot } from 'react-dom/client';
import { createMobileService } from '@cash-sloth/application';
import type { MobileState, MobileStore } from '@cash-sloth/contracts';
import type { Sale } from '@cash-sloth/domain';
import { MobileApp } from '../src/mobile-app.js';
import '../src/styles.css';

declare global {
  interface Window {
    mercuriusTest: {
      failure: 'rollback' | 'lost-reply' | 'draft' | null;
      delay: number;
    };
  }
}
window.mercuriusTest = { failure: null, delay: 0 };
let state: MobileState | null = null;
const sales: Sale[] = [];
const delay = () =>
  new Promise((resolve) => setTimeout(resolve, window.mercuriusTest.delay));
const store: MobileStore = {
  load: async () => structuredClone(state),
  initialize: async (seed) => {
    state ??= structuredClone(seed);
  },
  save: async (revision, next) => {
    await delay();
    if (window.mercuriusTest.failure === 'draft')
      throw new Error('Draft failure');
    if (revision !== state?.revision) throw new Error('Conflict');
    state = structuredClone(next);
  },
  complete: async (revision, sale, next) => {
    if (window.mercuriusTest.failure === 'rollback')
      throw new Error('Disk failure');
    await store.save(revision, next);
    sales.push(structuredClone(sale));
    if (window.mercuriusTest.failure === 'lost-reply')
      throw new Error('Lost reply');
  },
  recentSales: async () => structuredClone(sales.slice(-20).reverse()),
};
const api = createMobileService(store, {
  newId: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
});
async function boot() {
  if (new URLSearchParams(location.search).get('scenario') === 'many-lines') {
    const initial = await api.load();
    for (let revision = 0; revision < 5; revision++) {
      for (const product of initial.products) {
        await api.execute({
          type: 'product',
          product: {
            ...product,
            name: `${product.name} – sorgfältig zubereitete Spezialität aus unserem Sortiment `
              .repeat(3)
              .slice(0, 190),
            unitPriceRappen: product.unitPriceRappen + revision,
          },
        });
        await api.execute({ type: 'add', productId: product.id });
      }
    }
  }
  createRoot(document.getElementById('root')!).render(<MobileApp api={api} />);
}
void boot();
