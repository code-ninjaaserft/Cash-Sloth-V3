// Browser-only test composition. This entry is never packaged into the APK.
import { createRoot } from 'react-dom/client';
import { createMobileService } from '@cash-sloth/application';
import type { MobileState, MobileStore } from '@cash-sloth/contracts';
import type { Sale } from '@cash-sloth/domain';
import { MobileApp } from '../src/mobile-app.js';
import '../src/styles.css';

declare global {
  interface Window {
    mercuriusTest: { failure: 'rollback' | 'lost-reply' | null; delay: number };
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
createRoot(document.getElementById('root')!).render(<MobileApp api={api} />);
