import type { Sale } from "@cerita-kopi/api";
import { formatRupiah } from "../../lib/money.ts";
import { formatNumber } from "../../lib/numbers.ts";
import { itemName } from "./item-name.ts";
import styles from "./sold-items.module.css";

/** Everything that was sold, the most popular first. */
export function SoldItems({ sale }: { sale: Sale }) {
  const { items, quantity, total } = sale;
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
          <tr key={item.variantId}>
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
          <td>{formatRupiah(total)}</td>
        </tr>
      </tfoot>
    </table>
  );
}
