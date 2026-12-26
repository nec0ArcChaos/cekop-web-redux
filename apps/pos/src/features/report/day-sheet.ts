import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { paymentNames } from "@cerita-kopi/ui/order-names.ts";
import { formatDay } from "../../lib/day.ts";
import { formatLongMoment, formatTime } from "../../lib/moments.ts";
import type { CancelledBill } from "../bills/bill.ts";
import { cashRows } from "../cash/cash-rows.ts";
import { calculate } from "../order/order.ts";
import { nameOf } from "../payment/payment.ts";
import type {
  Sheet,
  SheetItem,
  SheetPart,
  SheetRow,
} from "../receipt/sheet.ts";
import type { CancelledOrder, DayReport, SoldLine } from "./day-report.ts";

/**
 * The daily receipt. A file of it also says when it was made, because the
 * day may not be over yet.
 */
export function daySheet(report: DayReport, madeAt?: Date): Sheet {
  const { items, cancelled, cancelledBills, drawer } = report;
  const parts: SheetPart[] = [
    { kind: "rows", rows: [{ name: "Pesanan", value: String(report.orders) }] },
  ];
  if (items.length > 0)
    parts.push({ kind: "items", label: "Terjual", items: items.map(soldItem) });
  parts.push({ kind: "rows", rows: totals(report) });
  for (const [heading, list] of [
    ["Dibatalkan", cancelled],
    ["Open bill dibatalkan", cancelledBills],
  ] as const) {
    if (list.length > 0)
      parts.push({ kind: "items", heading, items: list.map(cancelledItem) });
  }
  if (drawer.opening || drawer.closing)
    parts.push({ kind: "rows", heading: "Kas", rows: cashRows(drawer) });

  const sheet: Sheet = {
    title: "Struk harian",
    subtitle: formatDay(report.day),
    parts,
  };
  if (madeAt) sheet.closing = `Dibuat ${formatLongMoment(madeAt)}`;
  return sheet;
}

const soldItem = ({ name, price, quantity }: SoldLine): SheetItem => ({
  name,
  note: `${quantity} × ${formatRupiah(price)}`,
  value: formatRupiah(quantity * price),
});

function totals(report: DayReport): SheetRow[] {
  const discounted: SheetRow[] =
    report.discount > 0
      ? [
          { name: "Subtotal", value: formatRupiah(report.subtotal) },
          { name: "Diskon", value: `−${formatRupiah(report.discount)}` },
        ]
      : [];
  return [
    ...discounted,
    { name: "Total", value: formatRupiah(report.total), strong: true },
    { name: paymentNames.cash, value: formatRupiah(report.cash) },
    { name: paymentNames.qris, value: formatRupiah(report.qris) },
  ];
}

function cancelledItem(paid: CancelledOrder | CancelledBill): SheetItem {
  const { reason, by, at } = paid.cancellation;
  return {
    name: nameOf(paid),
    note: `${reason}, oleh ${by.name} pukul ${formatTime(at)}`,
    value: formatRupiah(calculate(paid.order).total),
    struck: true,
  };
}
