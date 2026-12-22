import type { Reservation, ReservationItem } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { totalOf } from "./items.ts";
import styles from "./price.module.css";

type PriceNoteProps = {
  reservation: Reservation;
  /** What is chosen in the form now. */
  items: ReservationItem[];
  fee: number;
};

/**
 * What the customer will pay with the menu in the form, worked out as the
 * server does it.
 */
export function PriceNote({ reservation, items, fee }: PriceNoteProps) {
  const { price, priceSetBy } = reservation;
  const menuPrice = totalOf(items);
  const keepsPrice =
    priceSetBy &&
    menuPrice === reservation.menuPrice &&
    fee === reservation.fee;

  return (
    <p className={styles.note} aria-live="polite">
      {items.length === 0
        ? `Harganya muncul setelah menunya dipilih. Biaya reservasinya ${formatRupiah(fee)}.`
        : keepsPrice
          ? `Harganya ${formatRupiah(price)}, ditentukan oleh ${priceSetBy}.`
          : `Harganya ${formatRupiah(menuPrice + fee)}: menu ${formatRupiah(menuPrice)} dan biaya reservasi ${formatRupiah(fee)}.`}
      {items.length > 0 &&
        priceSetBy &&
        !keepsPrice &&
        ` Harga dari ${priceSetBy} tidak dipakai lagi karena menunya berubah.`}
    </p>
  );
}
