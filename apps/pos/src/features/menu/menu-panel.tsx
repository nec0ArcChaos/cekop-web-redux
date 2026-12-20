import type { Category } from "@cerita-kopi/api";
import {
  listChoices,
  searchMenu,
  type MenuChoice,
} from "@cerita-kopi/ui/menu/choices.ts";
import { formatPrice } from "@cerita-kopi/ui/menu/format-price.ts";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import { SearchField } from "@cerita-kopi/ui/search-field.tsx";
import { useState } from "react";
import type { OrderItem } from "../order/order.ts";
import styles from "./menu-panel.module.css";

type MenuPanelProps = {
  menu: Category[];
  /** What is on the order so far. */
  items: OrderItem[];
  onAdd: (choice: MenuChoice) => void;
};

export function MenuPanel({ menu, items, onAdd }: MenuPanelProps) {
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string>();

  const sold = listChoices(menu).filter(({ choices }) => choices.length > 0);
  if (sold.length === 0) {
    return <p>Belum ada produk. Tambahkan dulu di back office.</p>;
  }
  // The menu can change, and then the chosen category may be gone.
  const category = sold.find(({ name }) => name === chosen)?.name;
  const shown = searchMenu(
    sold.filter(({ name }) => !category || name === category),
    search,
  );

  return (
    <div className={styles.menu}>
      <SearchField
        label="Cari menu"
        value={search}
        onChange={(text) => {
          setSearch(text);
          setChosen(undefined);
        }}
      />
      <ul className={styles.categories} aria-label="Kategori">
        {[undefined, ...sold.map(({ name }) => name)].map((name) => (
          <li key={name ?? ""}>
            <button
              type="button"
              aria-pressed={name === category}
              onClick={() => {
                setChosen(name);
                setSearch("");
              }}
            >
              {name ?? "Semua"}
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && (
        <p>Tidak ada menu yang cocok dengan pencarian ini.</p>
      )}
      {shown.map(({ name, choices }) => (
        <section key={name} className={styles.category} aria-label={name}>
          <h2>{name}</h2>
          <ul className={styles.tiles}>
            {choices.map((choice) => (
              <li key={choice.id}>
                <Tile
                  choice={choice}
                  quantity={items.find(({ id }) => id === choice.id)?.quantity}
                  onAdd={() => onAdd(choice)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

type TileProps = {
  choice: MenuChoice;
  quantity: number | undefined;
  onAdd: () => void;
};

/** Every tap adds one more, so a double tap adds two. */
function Tile({ choice, quantity, onAdd }: TileProps) {
  const { name, price, soldOut } = choice;
  return (
    <button
      className={styles.tile}
      type="button"
      disabled={soldOut || price === 0}
      onClick={onAdd}
    >
      <span className={styles.name}>{name}</span>{" "}
      <span className={styles.price}>
        {soldOut ? <SoldOut /> : formatPrice(price)}
      </span>{" "}
      {quantity && <span className={styles.quantity}>{quantity}×</span>}
    </button>
  );
}
