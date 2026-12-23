import { formatRupiah } from "@cerita-kopi/ui/money.ts";

/** "Profit Rp 250.000", or "Rugi Rp 50.000" below 0. */
export const formatProfit = (profit: number) =>
  profit < 0
    ? `Rugi ${formatRupiah(-profit)}`
    : `Profit ${formatRupiah(profit)}`;
