import type { SoldItem } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatNumber } from "../../lib/numbers.ts";
import { itemName } from "@cerita-kopi/ui/menu/item-name.ts";
import styles from "./sold-items.module.css";

type SoldItemsProps = {
  sold: {
    /** The most popular first. */
    items: SoldItem[];
    quantity: number;
    total: number;
    discount?: number;
  };
};

/** Everything that was sold on a day. */
export function SoldItems({ sold }: SoldItemsProps) {
  const { items, quantity, total, discount = 0 } = sold;
  if (items.length === 0) return <p>Tidak ada yang terjual.</p>;

  return (
    <table className={styles.items}>
      <thead>
        <tr>
          <th scope="col">Menu</th>
          <th scope="col">Terjual</th>
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={`${item.variantId} ${item.price}`}>
            <th scope="row">
              {itemName(item.product, item.variant)}
              <span className={styles.price}>{formatRupiah(item.price)}</span>
            </th>
            <td>{formatNumber(item.quantity)}</td>
            <td>{formatRupiah(item.quantity * item.price)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Jumlah</th>
          <td>{formatNumber(quantity)}</td>
          <td>{formatRupiah(total + discount)}</td>
        </tr>
        {discount > 0 && (
          <>
            <tr>
              <th scope="row" colSpan={2}>
                Diskon
              </th>
              <td>−{formatRupiah(discount)}</td>
            </tr>
            <tr>
              <th scope="row" colSpan={2}>
                Pemasukan
              </th>
              <td>{formatRupiah(total)}</td>
            </tr>
          </>
        )}
      </tfoot>
    </table>
  );
}
