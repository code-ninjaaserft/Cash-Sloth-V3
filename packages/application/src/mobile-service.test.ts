import { describe, expect, it } from 'vitest';
import type { MobileState, MobileStore } from '@cash-sloth/contracts';
import type { Sale } from '@cash-sloth/domain';
import { createMobileService, validateMobileState } from './mobile-service.js';

class TestStore implements MobileStore {
  state: MobileState | null = null;
  sales: Sale[] = [];
  failSave = false;
  failure: 'rollback' | 'lost-reply' | null = null;
  async load() {
    return structuredClone(this.state);
  }
  async initialize(state: MobileState) {
    this.state ??= structuredClone(state);
  }
  async save(expected: number, state: MobileState) {
    if (this.failSave) throw new Error('disk full');
    if (expected !== this.state?.revision) throw new Error('conflict');
    this.state = structuredClone(state);
  }
  async complete(expected: number, sale: Sale, state: MobileState) {
    const existing = this.sales.find(
      (s) => s.idempotencyKey === sale.idempotencyKey,
    );
    if (existing) {
      expect(existing).toEqual(sale);
      return;
    }
    if (this.failure === 'rollback') throw new Error('rollback');
    await this.save(expected, state);
    this.sales.push(structuredClone(sale));
    if (this.failure === 'lost-reply')
      throw new Error('reply lost after commit');
  }
  async recentSales() {
    return structuredClone(this.sales.slice(-20).reverse());
  }
}
let id = 0;
function setup(store = new TestStore()) {
  const api = createMobileService(store, {
    newId: () => `mobile-${++id}`,
    now: () => '2026-11-30T12:00:00.000Z',
  });
  return { api, store };
}
async function ready() {
  const context = setup();
  await context.api.load();
  await context.api.execute({ type: 'add', productId: 'slot-1' });
  await context.api.execute({ type: 'prepare' });
  return context;
}
describe('Mercurius application', () => {
  it('initializes exactly six products once; edits and drafts survive service restart', async () => {
    const { api, store } = setup();
    const initial = await api.load();
    expect(initial.products).toHaveLength(6);
    const first = initial.products[0]!;
    await api.execute({
      type: 'product',
      product: {
        ...first,
        name: 'Espresso',
        unitPriceRappen: 410,
        color: 'gold',
      },
    });
    await api.execute({ type: 'add', productId: first.id });
    const restored = await setup(store).api.load();
    expect(restored.products[0]?.name).toBe('Espresso');
    expect(restored.cart.subtotalRappen).toBe(410);
  });
  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN])(
    'rejects invalid price %s',
    async (price) => {
      const { api } = setup();
      const state = await api.load();
      await expect(
        api.execute({
          type: 'product',
          product: { ...state.products[0]!, unitPriceRappen: price },
        }),
      ).rejects.toThrow();
    },
  );
  it.each(['', ' ', '\n', 'a\u0000b', 'x'.repeat(201)])(
    'rejects invalid names',
    async (name) => {
      const { api } = setup();
      const state = await api.load();
      await expect(
        api.execute({
          type: 'product',
          product: { ...state.products[0]!, name },
        }),
      ).rejects.toThrow();
    },
  );
  it('preserves separate historical prices in carts and completed sales', async () => {
    const { api } = setup();
    const original = (await api.load()).products[0]!;
    await api.execute({ type: 'add', productId: original.id });
    await api.execute({
      type: 'product',
      product: { ...original, unitPriceRappen: 400 },
    });
    let state = await api.execute({ type: 'add', productId: original.id });
    expect(state.cart.items.map((line) => line.unitPriceRappen)).toEqual([
      350, 400,
    ]);
    await api.execute({ type: 'prepare' });
    state = await api.execute({ type: 'confirm', cashReceived: '' });
    expect(state.receipt?.subtotalRappen).toBe(750);
    await api.execute({ type: 'acknowledge' });
    await api.execute({
      type: 'product',
      product: { ...original, name: 'Neuer Name' },
    });
    expect((await api.recentSales())[0]?.items[0]?.productName).toBe('Kaffee');
  });
  it('serializes repeated taps; handles quantity, removal, clear and empty checkout', async () => {
    const { api } = setup();
    await api.load();
    await Promise.all(
      Array.from({ length: 20 }, () =>
        api.execute({ type: 'add', productId: 'slot-1' }),
      ),
    );
    let state = await api.load();
    expect(state.cart.items[0]?.quantity).toBe(20);
    expect(state.cart.subtotalRappen).toBe(7000);
    state = await api.execute({
      type: 'quantity',
      lineId: state.cart.items[0]!.id,
      quantity: 2,
    });
    expect(state.cart.subtotalRappen).toBe(700);
    state = await api.execute({
      type: 'remove',
      lineId: state.cart.items[0]!.id,
    });
    expect(state.cart.items).toHaveLength(0);
    await expect(api.execute({ type: 'prepare' })).rejects.toThrow();
    await api.execute({ type: 'add', productId: 'slot-2' });
    expect((await api.execute({ type: 'clear' })).cart.items).toHaveLength(0);
  });
  it.each([
    [100, 100],
    [101, 100],
    [102, 100],
    [103, 105],
    [104, 105],
    [105, 105],
    [106, 105],
    [107, 105],
    [108, 110],
    [109, 110],
  ])('rounds %i Rappen to %i', async (price, due) => {
    const { api } = setup();
    const state = await api.load();
    await api.execute({
      type: 'product',
      product: { ...state.products[0]!, unitPriceRappen: price },
    });
    await api.execute({ type: 'add', productId: 'slot-1' });
    await api.execute({ type: 'prepare' });
    const completed = await api.execute({
      type: 'confirm',
      cashReceived: '2.00',
    });
    expect(completed.receipt?.amountDueRappen).toBe(due);
    expect(completed.receipt?.payment.changeRappen).toBe(200 - due);
  });
  it.each(['-1', '1e3', '3.001', 'NaN', '90071992547409.92', '3.49'])(
    'rejects malformed or insufficient received cash %s',
    async (cashReceived) => {
      const { api, store } = await ready();
      await expect(
        api.execute({ type: 'confirm', cashReceived }),
      ).rejects.toThrow();
      expect(store.sales).toHaveLength(0);
      expect(store.state?.pending?.status).toBe('prepared');
    },
  );
  it('blocks duplicate confirmation and keeps one sale', async () => {
    const { api, store } = await ready();
    const results = await Promise.allSettled([
      api.execute({ type: 'confirm', cashReceived: '5' }),
      api.execute({ type: 'confirm', cashReceived: '5' }),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect(store.sales).toHaveLength(1);
    expect(store.sales[0]?.payment.changeRappen).toBe(150);
  });
  it('keeps confirmed cash and cart after rollback; resumes explicitly with same key', async () => {
    const { api, store } = await ready();
    store.failure = 'rollback';
    await expect(
      api.execute({ type: 'confirm', cashReceived: '5' }),
    ).rejects.toThrow();
    const key = store.state?.pending?.idempotencyKey;
    expect(store.state?.cart.items).toHaveLength(1);
    expect(store.state?.pending?.status).toBe('confirmed');
    const restarted = setup(store).api;
    const recovered = await restarted.execute({ type: 'recover' });
    expect(recovered.pending?.idempotencyKey).toBe(key);
    expect(store.sales).toHaveLength(0);
    await expect(restarted.execute({ type: 'cancel' })).rejects.toThrow();
    await expect(
      restarted.execute({ type: 'add', productId: 'slot-2' }),
    ).rejects.toThrow();
    store.failure = null;
    await restarted.execute({ type: 'confirm', cashReceived: '' });
    expect(store.sales[0]?.idempotencyKey).toBe(key);
    expect(store.sales).toHaveLength(1);
  });
  it('recovers a committed sale after lost reply without booking or receiving cash again', async () => {
    const { api, store } = await ready();
    store.failure = 'lost-reply';
    await expect(
      api.execute({ type: 'confirm', cashReceived: '' }),
    ).rejects.toThrow();
    const recovered = await setup(store).api.execute({ type: 'recover' });
    expect(recovered.receipt?.id).toBe(store.sales[0]?.id);
    expect(recovered.cart.items).toHaveLength(0);
    expect(store.sales).toHaveLength(1);
  });
  it('does not mutate state on a failed draft write or failed cash assertion', async () => {
    const { api, store } = await ready();
    const previous = structuredClone(store.state);
    store.failSave = true;
    await expect(
      api.execute({ type: 'confirm', cashReceived: '' }),
    ).rejects.toThrow();
    expect(store.state).toEqual(previous);
    expect(store.sales).toHaveLength(0);
  });
  it('deactivates/replaces a slot without mutating existing snapshots', async () => {
    const { api } = setup();
    let state = await api.load();
    const product = state.products[0]!;
    await api.execute({ type: 'add', productId: product.id });
    await api.execute({
      type: 'product',
      product: { ...product, active: false },
    });
    await expect(
      api.execute({ type: 'add', productId: product.id }),
    ).rejects.toThrow();
    state = await api.execute({
      type: 'product',
      product: { ...product, name: 'Ersatz', active: true },
    });
    expect(state.cart.items[0]?.productName).toBe(product.name);
    expect(state.products).toHaveLength(6);
  });
  it('rejects corrupted persisted shape, monetary snapshots, and unknown versions', async () => {
    const { api, store } = setup();
    const state = await api.load();
    expect(() => validateMobileState({ ...state, schemaVersion: 2 })).toThrow();
    expect(() =>
      validateMobileState({ ...state, products: state.products.slice(1) }),
    ).toThrow();
    await api.execute({ type: 'add', productId: 'slot-1' });
    const broken = {
      ...store.state,
      cart: { ...store.state!.cart, subtotalRappen: 1 },
    };
    expect(() => validateMobileState(broken)).toThrow();
  });
});
