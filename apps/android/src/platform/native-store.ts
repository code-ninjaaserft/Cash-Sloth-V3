import { Capacitor, registerPlugin } from '@capacitor/core';
import type { MobileState, MobileStore } from '@cash-sloth/contracts';
import type { Sale } from '@cash-sloth/domain';

interface NativeLedger {
  load(): Promise<{ state: unknown | null }>;
  initialize(options: { state: MobileState }): Promise<void>;
  save(options: {
    expectedRevision: number;
    state: MobileState;
  }): Promise<void>;
  complete(options: {
    expectedRevision: number;
    sale: Sale;
    state: MobileState;
  }): Promise<void>;
  recentSales(): Promise<{ sales: unknown }>;
}
const ledger = registerPlugin<NativeLedger>('CashSlothLedger');

/** No browser storage fallback: a browser must never masquerade as a durable POS. */
export function createNativeStore(): MobileStore {
  if (Capacitor.getPlatform() !== 'android')
    throw new Error('Diese Kasse benötigt die installierte Android-App.');
  return {
    load: async () => (await ledger.load()).state,
    initialize: async (state) => {
      await ledger.initialize({ state });
    },
    save: async (expectedRevision, state) => {
      await ledger.save({ expectedRevision, state });
    },
    complete: async (expectedRevision, sale, state) => {
      await ledger.complete({ expectedRevision, sale, state });
    },
    recentSales: async () => (await ledger.recentSales()).sales,
  };
}
