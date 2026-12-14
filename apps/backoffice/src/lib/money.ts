const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

/** "Rp 25.000" */
export const formatRupiah = (amount: number) => rupiah.format(amount);
