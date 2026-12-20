const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

/** "Rp 25.000" */
export const formatRupiah = (amount: number) => rupiah.format(amount);

/** People also write 25.000, or Rp 25.000,00. */
export function readRupiah(text: string): number {
  return Number(text.trim().replace(/,\d\d$|\D/g, ""));
}
