export type Service = "dine_in" | "takeaway";
export type Payment = "cash" | "qris";

export const serviceNames: Record<Service, string> = {
  dine_in: "Makan di sini",
  takeaway: "Bawa pulang",
};

export const paymentNames: Record<Payment, string> = {
  cash: "Tunai",
  qris: "QRIS",
};

/** "Diskon 10%", or "Diskon" if it was an amount. */
export const nameOfDiscount = (percent: number | undefined) =>
  percent ? `Diskon ${percent}%` : "Diskon";
