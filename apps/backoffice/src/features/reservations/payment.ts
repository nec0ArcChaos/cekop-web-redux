import type { PaymentMethod, Reservation } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";

export const paymentLabels: Record<PaymentMethod, string> = {
  cash: "Tunai",
  transfer: "Transfer",
};

/** "Rp 75.000 (menu Rp 25.000 dan biaya reservasi Rp 50.000)" */
export function describePrice(reservation: Reservation): string {
  const { price, menuPrice, fee, priceSetBy } = reservation;
  if (priceSetBy)
    return `${formatRupiah(price)}, ditentukan oleh ${priceSetBy}`;
  if (price !== menuPrice + fee) return formatRupiah(price);
  return `${formatRupiah(price)} (menu ${formatRupiah(menuPrice)} dan biaya reservasi ${formatRupiah(fee)})`;
}
