import { formatRupiah } from "../../lib/money.ts";

/** A price is 0 until someone sets it. */
export const formatPrice = (price: number) =>
  price > 0 ? formatRupiah(price) : "Belum ada harga";
