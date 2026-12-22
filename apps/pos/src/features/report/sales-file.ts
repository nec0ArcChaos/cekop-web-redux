import { writeBook } from "@cerita-kopi/excel/format.ts";
import {
  salesBook,
  signedText,
  soldFormat,
  summaryFormat,
  type SignedSales,
} from "@cerita-kopi/excel/sales.ts";
import { cashierKey, sign } from "../cashier-key/cashier-key.ts";
import type { DayReport } from "./day-report.ts";

/** The sales of a day for the back office, signed with the cashier key. */
export async function salesFile(report: DayReport): Promise<Uint8Array> {
  const key = await cashierKey();
  const { day, orders, total, discount, cash, qris, items, drawer } = report;
  const summary: Omit<SignedSales, "items"> = {
    day,
    orders,
    total,
    discount,
    cash,
    qris,
    cancelled: report.cancelled.length,
    cancelledTotal: report.cancelledTotal,
    opening: drawer.opening?.amount,
    closing: drawer.closing?.amount,
    key: key.id,
  };
  const signature = await sign(key, signedText({ ...summary, items }));
  return writeBook(salesBook, [
    {
      format: summaryFormat,
      rows: [{ ...summary, signature }],
    },
    {
      format: soldFormat,
      rows: items.map(({ code, name, price, quantity }) => ({
        code,
        name,
        price,
        quantity,
        total: price * quantity,
      })),
    },
  ]);
}

export const salesFileName = (day: string) => `penjualan-${day}.xlsx`;
