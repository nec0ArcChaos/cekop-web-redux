/** The pages that the stock pages go back to. */
export const stockPage = { to: "/stok", label: "Stok" };
export const batchesPage = { to: "/stok/batch", label: "Batch" };
export const purchasesPage = { to: "/stok/belanja", label: "Belanja" };

/** The purchases of a month, such as "2026-12". */
export const purchasesOfMonth = (month: string) =>
  `/stok/belanja?bulan=${month}`;
