/** The pages that the stock pages go back to. */
export const stockPage = { to: "/stok", label: "Stok" };
export const batchesPage = { to: "/stok/batch", label: "Batch" };
export const purchasesPage = { to: "/stok/belanja", label: "Belanja" };
export const menuRecipesPage = { to: "/stok/resep", label: "Resep menu" };

/** The purchases of a month, such as "2026-12". */
export const purchasesOfMonth = (month: string) =>
  `/stok/belanja?bulan=${month}`;

/** What was used on a day or in a month, such as "2026-12-24" or "2026-12". */
export const usagePage = (view: "hari" | "bulan", key?: string) =>
  `/stok/pemakaian?lihat=${view}${key ? `&periode=${key}` : ""}`;
