import type { Order } from "@cerita-kopi/api";

export const serviceNames: Record<Order["service"], string> = {
  dine_in: "Makan di sini",
  takeaway: "Bawa pulang",
};

export const paymentNames: Record<Order["payment"], string> = {
  cash: "Tunai",
  qris: "QRIS",
};

/** "Diskon 10%", or "Diskon" if it was an amount. */
export const nameOfDiscount = (percent: number | undefined) =>
  percent ? `Diskon ${percent}%` : "Diskon";
