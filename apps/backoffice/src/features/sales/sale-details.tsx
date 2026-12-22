import type { Sale } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Details } from "../../components/details.tsx";
import { formatNumber } from "../../lib/numbers.ts";
import { SourceOf } from "./key-code.tsx";

/** Where the file came from, and what the POS counted besides the items. */
export function SaleDetails({ sale }: { sale: Sale }) {
  const { key, orders, cash, qris, cancelledOrders, cancelledTotal } = sale;
  const paid = key !== undefined || cash + qris > 0;
  const amount = (value?: number) =>
    value === undefined ? undefined : formatRupiah(value);

  return (
    <Details
      items={{
        Dari: <SourceOf cashierKey={key} />,
        Pesanan: key || orders > 0 ? formatNumber(orders) : undefined,
        Tunai: paid ? formatRupiah(cash) : undefined,
        QRIS: paid ? formatRupiah(qris) : undefined,
        Dibatalkan:
          cancelledOrders > 0
            ? `${formatNumber(cancelledOrders)} pesanan, ${formatRupiah(cancelledTotal)}`
            : undefined,
        "Uang awal": amount(sale.opening),
        "Uang tutup": amount(sale.closing),
      }}
    />
  );
}
