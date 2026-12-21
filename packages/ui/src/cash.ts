import type { CashCount as SavedCount } from "@cerita-kopi/api";

export type CashKind = SavedCount["kind"];

export type CashCount = Pick<SavedCount, "id" | "kind" | "amount" | "note"> & {
  by: string;
  at: Date;
};

export const toCashCount = (saved: SavedCount): CashCount => ({
  ...saved,
  at: new Date(saved.at),
});

/** An order that was paid in cash. */
export type CashOrder = { total: number; paidAt: Date; cancelledAt?: Date };

export const kindNames: Record<CashKind, string> = {
  opening: "Uang awal",
  closing: "Waktu tutup",
};

/**
 * Compares what staff counted on a day with what should be in the drawer. The
 * counts have the latest last, and only the latest of each kind counts.
 */
export function compareCash(counts: CashCount[], orders: CashOrder[]) {
  const latest = (kind: CashKind) =>
    counts.findLast((count) => count.kind === kind);
  const opening = latest("opening");
  const closing = latest("closing");

  const total = soldBy(orders);
  const sold = closing ? soldBy(orders, closing.at) : total;
  const expected = opening && opening.amount + sold;
  return {
    opening,
    closing,
    /** Paid in cash until the drawer was counted, in rupiah. */
    sold,
    /** What came in after that. Negative if customers got money back. */
    soldLater: total - sold,
    expected,
    /** Negative if money is missing. */
    difference:
      closing && expected !== undefined ? closing.amount - expected : undefined,
  };
}

/** A cancelled order counts until then, because its money was in the drawer. */
function soldBy(orders: CashOrder[], moment?: Date): number {
  const before = (at: Date) => !moment || at <= moment;
  return orders
    .filter(
      ({ paidAt, cancelledAt }) =>
        before(paidAt) && !(cancelledAt && before(cancelledAt)),
    )
    .reduce((sum, { total }) => sum + total, 0);
}
