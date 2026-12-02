import {
  MobileCommandSchema,
  MobileProductSchema,
  MobileStateSchema,
  SaleSchema,
  type MobileApi,
  type MobileCommand,
  type MobileState,
  type MobileStore,
} from '@cash-sloth/contracts';
import {
  addVariantToCart,
  assertCatalogName,
  calculateCashPayment,
  calculateCashQuote,
  clearCart,
  createCart,
  DomainError,
  nextRevision,
  parseChfInput,
  removeCartItem,
  setCartQuantity,
  validateCart,
  validateCheckoutAttempt,
  validateSale,
  type Sale,
} from '@cash-sloth/domain';
import type { PosRuntime } from './ports.js';

export function validateMobileState(input: unknown): MobileState {
  const state = MobileStateSchema.parse(input);
  validateCart(state.cart);
  if (state.pending !== null) {
    validateCheckoutAttempt(state.pending);
    if (
      state.pending.status === 'completed' ||
      state.cart.items.length === 0 ||
      state.pending.cartId !== state.cart.id ||
      state.pending.cartRevision !== state.cart.revision ||
      state.pending.subtotalRappen !== state.cart.subtotalRappen
    )
      throw new DomainError(
        'CORRUPT_STATE',
        'Kassenvorgang und Warenkorb stimmen nicht überein.',
      );
  }
  if (state.receipt !== null) {
    validateSale(state.receipt);
    if (
      state.pending !== null ||
      state.cart.items.length !== 0 ||
      state.cart.id === state.receipt.cartId
    )
      throw new DomainError(
        'CORRUPT_STATE',
        'Verkaufsbestätigung ist inkonsistent.',
      );
  }
  return state;
}

export function createMobileSeed(runtime: PosRuntime): MobileState {
  return validateMobileState({
    schemaVersion: 1,
    revision: 0,
    cart: createCart(runtime.newId()),
    pending: null,
    receipt: null,
    products: [
      ['Kaffee', 350, 'emerald'],
      ['Tee', 300, 'lime'],
      ['Wasser', 250, 'blue'],
      ['Softdrink', 450, 'gold'],
      ['Gipfeli', 220, 'rose'],
      ['Sandwich', 650, 'slate'],
    ].map(([name, unitPriceRappen, color], index) => ({
      id: `slot-${index + 1}`,
      name,
      unitPriceRappen,
      color,
      active: true,
    })),
  });
}

/** Reuses the Chrysos cash domain with an async mobile transaction port. */
export function createMobileService(
  store: MobileStore,
  runtime: PosRuntime,
): MobileApi {
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  };
  const read = async (): Promise<MobileState> => {
    let value = await store.load();
    if (value === null) {
      await store.initialize(createMobileSeed(runtime));
      value = await store.load();
    }
    return validateMobileState(value);
  };
  const save = async (
    previous: MobileState,
    next: MobileState,
  ): Promise<MobileState> => {
    const validated = validateMobileState({
      ...next,
      revision: nextRevision(previous.revision),
    });
    await store.save(previous.revision, validated);
    return validated;
  };
  const settle = async (state: MobileState): Promise<MobileState> => {
    const attempt = state.pending;
    if (
      attempt?.status !== 'confirmed' ||
      attempt.cashReceivedRappen === null ||
      attempt.confirmedAt === null
    )
      throw new DomainError(
        'CONFIRMATION_REQUIRED',
        'Zuerst den Bargelderhalt bestätigen.',
      );
    const payment = calculateCashPayment(
      attempt.amountDueRappen,
      attempt.cashReceivedRappen,
    );
    // Stable identity across interruption and retry, derived from the durable key.
    const sale: Sale = {
      id: attempt.idempotencyKey,
      idempotencyKey: attempt.idempotencyKey,
      cartId: state.cart.id,
      cartRevision: state.cart.revision,
      completedAt: attempt.confirmedAt,
      items: state.cart.items.map((item) => ({ ...item })),
      ...calculateCashQuote(state.cart.subtotalRappen),
      payment: {
        method: 'cash',
        operatorConfirmed: true,
        confirmedAt: attempt.confirmedAt,
        cashReceivedRappen: payment.cashReceivedRappen,
        cashAppliedRappen: payment.cashAppliedRappen,
        changeRappen: payment.changeRappen,
      },
    };
    validateSale(sale);
    const next = validateMobileState({
      ...state,
      revision: nextRevision(state.revision),
      cart: createCart(runtime.newId()),
      pending: null,
      receipt: sale,
    });
    await store.complete(state.revision, sale, next);
    const committed = await read();
    if (committed.receipt?.id !== sale.id)
      throw new DomainError(
        'CORRUPT_STATE',
        'Verkauf wurde nicht als abgeschlossen bestätigt. Gespeicherten Zustand prüfen.',
      );
    return committed;
  };
  return {
    load: () => serial(read),
    recentSales: () =>
      serial(async () => {
        const sales = SaleSchema.array()
          .max(20)
          .parse(await store.recentSales());
        sales.forEach(validateSale);
        return sales;
      }),
    execute: (request: MobileCommand) =>
      serial(async () => {
        const command = MobileCommandSchema.parse(request);
        let state = await read();
        if (command.type === 'recover') return state; // Read only: never repeat a cash transfer.
        if (state.receipt !== null && command.type !== 'acknowledge')
          throw new DomainError(
            'RECEIPT_PENDING',
            'Gespeicherten Verkauf zuerst bestätigen.',
          );
        if (
          state.pending !== null &&
          !['confirm', 'cancel'].includes(command.type)
        )
          throw new DomainError(
            'CHECKOUT_PENDING',
            'Offenen Bezahlvorgang zuerst klären.',
          );
        switch (command.type) {
          case 'add': {
            const product = state.products.find(
              (p) => p.id === command.productId,
            );
            if (!product)
              throw new DomainError('NOT_FOUND', 'Produkt nicht gefunden.');
            const cart = addVariantToCart(
              state.cart,
              {
                productId: product.id,
                variantId: product.id,
                productName: product.name,
                variantName: 'Standard',
                unitPriceRappen: product.unitPriceRappen,
                productActive: product.active,
                active: product.active,
              },
              runtime.newId(),
            );
            return save(state, { ...state, cart });
          }
          case 'quantity':
            return save(state, {
              ...state,
              cart: setCartQuantity(
                state.cart,
                command.lineId,
                command.quantity,
              ),
            });
          case 'adjust': {
            const line = state.cart.items.find(
              (item) => item.id === command.lineId,
            );
            if (!line)
              throw new DomainError('NOT_FOUND', 'Position nicht gefunden.');
            const quantity = line.quantity + command.delta;
            return save(state, {
              ...state,
              cart:
                quantity === 0
                  ? removeCartItem(state.cart, line.id)
                  : setCartQuantity(state.cart, line.id, quantity),
            });
          }
          case 'remove':
            return save(state, {
              ...state,
              cart: removeCartItem(state.cart, command.lineId),
            });
          case 'clear':
            return save(state, { ...state, cart: clearCart(state.cart) });
          case 'product': {
            const product = MobileProductSchema.parse(command.product);
            assertCatalogName(product.name);
            if (!state.products.some((p) => p.id === product.id))
              throw new DomainError('NOT_FOUND', 'Unbekannter Produktplatz.');
            return save(state, {
              ...state,
              products: state.products.map((p) =>
                p.id === product.id ? product : p,
              ),
            });
          }
          case 'prepare': {
            if (!state.cart.items.length)
              throw new DomainError(
                'EMPTY_CART',
                'Zuerst ein Produkt hinzufügen.',
              );
            return save(state, {
              ...state,
              pending: {
                idempotencyKey: runtime.newId(),
                cartId: state.cart.id,
                cartRevision: state.cart.revision,
                ...calculateCashQuote(state.cart.subtotalRappen),
                status: 'prepared',
                cashReceivedRappen: null,
                confirmedAt: null,
                saleId: null,
                createdAt: runtime.now(),
              },
            });
          }
          case 'cancel': {
            if (state.pending?.status === 'confirmed')
              throw new DomainError(
                'CASH_CONFIRMED',
                'Bargelderhalt ist bereits dokumentiert. Diesen Verkauf mit demselben Schlüssel abschliessen.',
              );
            return save(state, { ...state, pending: null });
          }
          case 'confirm': {
            if (!state.pending)
              throw new DomainError('NOT_FOUND', 'Kein offener Bezahlvorgang.');
            if (state.pending.status === 'prepared') {
              const received =
                command.cashReceived.trim() === ''
                  ? state.pending.amountDueRappen
                  : parseChfInput(command.cashReceived);
              calculateCashPayment(state.pending.amountDueRappen, received);
              state = await save(state, {
                ...state,
                pending: {
                  ...state.pending,
                  status: 'confirmed',
                  cashReceivedRappen: received,
                  confirmedAt: runtime.now(),
                },
              });
            }
            return settle(state);
          }
          case 'acknowledge':
            return save(state, { ...state, receipt: null });
        }
      }),
  };
}
