import { useId } from "react";
import { formatPrice } from "@cerita-kopi/ui/menu/format-price.ts";
import type { MenuRow } from "./menu-rows.ts";
import type { Quantities } from "./use-quantities.ts";
import styles from "./quantity-fields.module.css";

type QuantityFieldsProps = {
  rows: MenuRow[];
  quantities: Quantities;
  onChange: (variantId: number, quantity: string) => void;
};

/** Asks how many of each were sold. */
export function QuantityFields({
  rows,
  quantities,
  onChange,
}: QuantityFieldsProps) {
  return (
    <ul className={styles.rows}>
      {rows.map((row) => (
        <QuantityField
          key={row.variantId}
          row={row}
          quantity={quantities[row.variantId] ?? ""}
          onChange={(quantity) => onChange(row.variantId, quantity)}
        />
      ))}
    </ul>
  );
}

type QuantityFieldProps = {
  row: MenuRow;
  quantity: string;
  onChange: (quantity: string) => void;
};

/** Something without a price cannot be filled in yet. */
function QuantityField({ row, quantity, onChange }: QuantityFieldProps) {
  const id = useId();
  const { name, price } = row;

  return (
    <li className={styles.row}>
      <div>
        {price > 0 ? (
          <label className={styles.name} htmlFor={id}>
            {name}
          </label>
        ) : (
          <p className={styles.name}>{name}</p>
        )}
        <p className={styles.price} id={`${id}-price`}>
          {formatPrice(price)}
        </p>
      </div>
      {price > 0 && (
        <input
          className={styles.quantity}
          id={id}
          aria-describedby={`${id}-price`}
          inputMode="numeric"
          enterKeyHint="next"
          maxLength={4}
          autoComplete="off"
          placeholder="0"
          value={quantity}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
          // A new number always takes the place of the old one. Chrome and
          // Safari would undo the selection when someone clicks once more.
          onMouseUp={(event) => event.preventDefault()}
          onClick={(event) => event.currentTarget.select()}
        />
      )}
    </li>
  );
}
