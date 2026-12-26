export type CashKind = "opening" | "closing";

/** A count as staff see it. */
export type CashCount = {
  id: string;
  kind: CashKind;
  /** In rupiah. */
  amount: number;
  note: string;
  /** The name of whoever counted it. */
  by: string;
  at: Date;
};

/** An order that was paid in cash. */
export type CashOrder = { total: number; paidAt: Date; cancelledAt?: Date };

export const kindNames: Record<CashKind, string> = {
  opening: "Uang awal",
  closing: "Uang saat tutup",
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
