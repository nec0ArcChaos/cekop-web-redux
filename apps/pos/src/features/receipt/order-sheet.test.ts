import { formatRupiah as rp } from "@cerita-kopi/ui/money.ts";
import { expect, test } from "vitest";
import { formatLongMoment } from "../../lib/moments.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { orderSheet } from "./order-sheet.ts";

const rina: PaidOrder = {
  id: "0193e1a0-0000-7000-8000-000000000007",
  number: 7,
  day: "2026-12-25",
  cashier: { id: "0193e1a0-0000-7000-8000-000000000001", name: "Dika" },
  madeAt: new Date("2026-12-25T07:02:00Z"),
  order: {
    items: [
      { code: "M-0011", name: "Latte, Panas", quantity: 2, price: 20_000 },
      { code: "M-0021", name: "Tubruk", quantity: 1, price: 10_000 },
    ],
    customerName: " Rina ",
    service: "takeaway",
    discount: { kind: "percent", value: 10 },
  },
  payment: { method: "cash", received: 50_000 },
};

test("has what the customer bought and paid", () => {
  expect(orderSheet(rina)).toEqual({
    title: "Pesanan 7",
    subtitle: formatLongMoment(rina.madeAt),
    parts: [
      {
        kind: "rows",
        rows: [
          { name: "Nama", value: "Rina" },
          { name: "Kasir", value: "Dika" },
          { name: "Pesanan", value: "Bawa pulang" },
        ],
      },
      {
        kind: "items",
        label: "Isi pesanan",
        items: [
          {
            name: "Latte, Panas",
            note: `2 × ${rp(20_000)}`,
            value: rp(40_000),
          },
          { name: "Tubruk", note: `1 × ${rp(10_000)}`, value: rp(10_000) },
        ],
      },
      {
        kind: "rows",
        rows: [
          { name: "Subtotal", value: rp(50_000) },
          { name: "Diskon 10%", value: `−${rp(5_000)}` },
          { name: "Total", value: rp(45_000), strong: true },
        ],
      },
      {
        kind: "rows",
        rows: [
          { name: "Tunai", value: rp(50_000) },
          { name: "Kembalian", value: rp(5_000) },
        ],
      },
    ],
    closing: "Terima kasih atas kunjungan Anda.",
  });
});

test("leaves out what an order does not have", () => {
  const { parts } = orderSheet({
    ...rina,
    order: { ...rina.order, customerName: " ", discount: undefined },
    payment: { method: "qris" },
  });
  expect(parts[0]).toEqual({
    kind: "rows",
    rows: [
      { name: "Kasir", value: "Dika" },
      { name: "Pesanan", value: "Bawa pulang" },
    ],
  });
  expect(parts.slice(2)).toEqual([
    {
      kind: "rows",
      rows: [{ name: "Total", value: rp(50_000), strong: true }],
    },
    { kind: "rows", rows: [{ name: "QRIS", value: rp(50_000) }] },
  ]);

  const free = orderSheet({
    ...rina,
    order: { ...rina.order, discount: { kind: "amount", value: 50_000 } },
  });
  expect(free.parts).toHaveLength(3);
  expect(free.parts[2]).toMatchObject({
    rows: [{}, { name: "Diskon" }, { name: "Total", value: rp(0) }],
  });
});
