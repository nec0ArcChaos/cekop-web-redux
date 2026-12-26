import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import {
  nameOfDiscount,
  paymentNames,
  serviceNames,
} from "@cerita-kopi/ui/order-names.ts";
import { formatLongMoment } from "../../lib/moments.ts";
import { calculate, percentOf, type Order } from "../order/order.ts";
import { changeOf, type PaidOrder } from "../payment/payment.ts";
import type { Sheet, SheetPart, SheetRow } from "./sheet.ts";

/** The receipt of an order, on the screen and in the file for the customer. */
export function orderSheet(paid: PaidOrder): Sheet {
  const { number, cashier, madeAt, order } = paid;
  const customer = order.customerName.trim();
  const about: SheetRow[] = [
    ...(customer ? [{ name: "Nama", value: customer }] : []),
    { name: "Kasir", value: cashier.name },
    { name: "Pesanan", value: serviceNames[order.service] },
  ];
  const items = order.items.map(({ name, quantity, price }) => ({
    name,
    note: `${quantity} × ${formatRupiah(price)}`,
    value: formatRupiah(quantity * price),
  }));

  const parts: SheetPart[] = [
    { kind: "rows", rows: about },
    { kind: "items", label: "Isi pesanan", items },
    { kind: "rows", rows: bill(order) },
  ];
  const paidWith = payment(paid);
  if (paidWith.length > 0) parts.push({ kind: "rows", rows: paidWith });

  return {
    title: `Pesanan ${number}`,
    subtitle: formatLongMoment(madeAt),
    parts,
    closing: "Terima kasih atas kunjungan Anda.",
  };
}

/** The total, and how it came about if there is a discount. */
function bill(order: Order): SheetRow[] {
  const { subtotal, discount, total } = calculate(order);
  const discounted: SheetRow[] = order.discount
    ? [
        { name: "Subtotal", value: formatRupiah(subtotal) },
        {
          name: nameOfDiscount(percentOf(order.discount)),
          value: `−${formatRupiah(discount)}`,
        },
      ]
    : [];
  return [
    ...discounted,
    { name: "Total", value: formatRupiah(total), strong: true },
  ];
}

/** Nothing for an order that cost nothing. */
function payment(paid: PaidOrder): SheetRow[] {
  const { total } = calculate(paid.order);
  if (total === 0) return [];
  if (paid.payment.method === "qris")
    return [{ name: paymentNames.qris, value: formatRupiah(total) }];
  return [
    { name: paymentNames.cash, value: formatRupiah(paid.payment.received) },
    { name: "Kembalian", value: formatRupiah(changeOf(paid)) },
  ];
}
