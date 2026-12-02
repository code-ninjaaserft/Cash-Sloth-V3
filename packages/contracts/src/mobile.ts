import { z } from 'zod';
import {
  CartSchema,
  CheckoutAttemptSchema,
  IdentifierSchema,
  RappenSchema,
  RevisionSchema,
  SaleSchema,
} from './pos.js';

export const MobileProductSchema = z.strictObject({
  id: IdentifierSchema,
  name: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((value) => !/\p{Cc}/u.test(value)),
  unitPriceRappen: RappenSchema,
  active: z.boolean(),
  color: z.enum(['emerald', 'lime', 'gold', 'blue', 'rose', 'slate']),
});
export type MobileProduct = z.infer<typeof MobileProductSchema>;
export const MobileStateSchema = z.strictObject({
  schemaVersion: z.literal(1),
  revision: RevisionSchema,
  products: z
    .array(MobileProductSchema)
    .length(6)
    .refine((products) => new Set(products.map((p) => p.id)).size === 6),
  cart: CartSchema,
  pending: CheckoutAttemptSchema.nullable(),
  receipt: SaleSchema.nullable(),
});
export type MobileState = z.infer<typeof MobileStateSchema>;

/** Async persistence port. All writes return only after durable commit. */
export interface MobileStore {
  load(): Promise<unknown | null>;
  initialize(state: MobileState): Promise<void>;
  save(expectedRevision: number, state: MobileState): Promise<void>;
  complete(
    expectedRevision: number,
    sale: z.infer<typeof SaleSchema>,
    state: MobileState,
  ): Promise<void>;
  recentSales(): Promise<unknown>;
}
export const MobileCommandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('add'), productId: IdentifierSchema }),
  z.strictObject({
    type: z.literal('quantity'),
    lineId: IdentifierSchema,
    quantity: z.number().int().min(1).max(9999),
  }),
  z.strictObject({
    type: z.literal('adjust'),
    lineId: IdentifierSchema,
    delta: z.union([z.literal(-1), z.literal(1)]),
  }),
  z.strictObject({ type: z.literal('remove'), lineId: IdentifierSchema }),
  z.strictObject({ type: z.literal('clear') }),
  z.strictObject({ type: z.literal('product'), product: MobileProductSchema }),
  z.strictObject({ type: z.literal('prepare') }),
  z.strictObject({ type: z.literal('cancel') }),
  z.strictObject({
    type: z.literal('confirm'),
    cashReceived: z.string().max(32),
  }),
  z.strictObject({ type: z.literal('recover') }),
  z.strictObject({ type: z.literal('acknowledge') }),
]);
export type MobileCommand = z.infer<typeof MobileCommandSchema>;
export interface MobileApi {
  load(): Promise<MobileState>;
  execute(command: MobileCommand): Promise<MobileState>;
  recentSales(): Promise<readonly z.infer<typeof SaleSchema>[]>;
}
