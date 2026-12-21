import type { MenuChanges, ProductChange } from "@cerita-kopi/api";
import { formatPrice } from "@cerita-kopi/ui/menu/format-price.ts";
import styles from "./menu-change-list.module.css";

/** What a menu file changes, product by product. */
export function MenuChangeList({ changes }: { changes: MenuChanges }) {
  const { products, unchanged, newCategories } = changes;
  return (
    <>
      <ul className={styles.products}>
        {products.map((product) => (
          <li key={product.name}>
            <p className={styles.name}>{product.name}</p>
            <ul className={styles.notes}>
              {notesOf(product).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {newCategories.length > 0 && (
        <p>Kategori baru: {newCategories.join(", ")}.</p>
      )}
      {unchanged > 0 && <p>{unchanged} produk lain di file ini tetap sama.</p>}
    </>
  );
}

function notesOf(product: ProductChange): string[] {
  const { category, oldName, oldCategory, active, switched, variants } =
    product;
  const notes: string[] = [];
  if (product.new)
    notes.push(`Baru di ${category}${active ? "" : ", belum dijual"}`);
  if (oldName) notes.push(`Dulu bernama ${oldName}`);
  if (oldCategory) notes.push(`Pindah dari ${oldCategory} ke ${category}`);
  if (switched) notes.push(active ? "Dijual lagi" : "Tidak dijual lagi");
  for (const variant of variants) {
    const name = variant.name || "Harga";
    const price = formatPrice(variant.price);
    if (variant.new) {
      notes.push(variant.name ? `Varian ${variant.name}: ${price}` : price);
      continue;
    }
    if (variant.oldName)
      notes.push(`Varian ${variant.oldName || "tanpa nama"} jadi ${name}`);
    if (variant.price !== variant.oldPrice)
      notes.push(`${name}: ${formatPrice(variant.oldPrice)} jadi ${price}`);
  }
  return notes;
}
