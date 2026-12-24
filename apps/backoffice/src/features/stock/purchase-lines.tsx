import type { Ingredient } from "@cerita-kopi/api";
import { Plus } from "lucide-react";
import { use, useState } from "react";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { FormContext } from "@cerita-kopi/ui/form-context.ts";
import { MoneyField } from "@cerita-kopi/ui/money-field.tsx";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { purchaseField } from "./purchase-values.ts";
import { formatQuantity, readQuantity, unitLabels } from "./quantity.ts";
import styles from "./purchase-lines.module.css";

/** Only ingredients that are still used can be bought. */
export function PurchaseLines({ ingredients }: { ingredients: Ingredient[] }) {
  const { forget } = use(FormContext);
  const [keys, setKeys] = useState([0]);

  function remove(key: number) {
    forget();
    setKeys(keys.filter((one) => one !== key));
  }

  return (
    <fieldset className={styles.lines}>
      <legend>Yang dibeli</legend>
      {keys.map((key, row) => (
        <PurchaseRow
          key={key}
          row={row}
          ingredients={ingredients}
          onRemove={keys.length > 1 ? () => remove(key) : undefined}
        />
      ))}
      <div className={styles.add}>
        <Button
          look="secondary"
          onClick={() => setKeys([...keys, Math.max(...keys) + 1])}
        >
          <Plus size={20} aria-hidden="true" />
          Tambah baris
        </Button>
        <p>Satu baris untuk setiap bahan, dengan harga totalnya di nota.</p>
      </div>
    </fieldset>
  );
}

type PurchaseRowProps = {
  row: number;
  ingredients: Ingredient[];
  /** Missing if this is the only one. */
  onRemove?: () => void;
};

function PurchaseRow({ row, ingredients, onRemove }: PurchaseRowProps) {
  const { forget } = use(FormContext);
  const [chosen, setChosen] = useState("");
  const [packs, setPacks] = useState("");
  const [quantity, setQuantity] = useState("");
  const ingredient = ingredients.find(({ id }) => String(id) === chosen);
  const title = `Baris ${row + 1}`;

  /** Packs times what one holds is the amount, which can still be changed. */
  function countPacks(text: string, size: number) {
    setPacks(text);
    const count = readQuantity(text);
    if (count > 0) {
      forget();
      setQuantity(formatQuantity(Math.round(count * size * 1000) / 1000));
    }
  }

  return (
    <div className={styles.line} role="group" aria-label={title}>
      <SelectField
        label="Bahan"
        name={purchaseField(row, "ingredientId")}
        value={chosen}
        onChange={(event) => {
          setChosen(event.target.value);
          setPacks("");
        }}
        required
      >
        <option value="">Pilih</option>
        {ingredients.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      {ingredient?.packSize && (
        <TextField
          label={`Kemasan (isi ${formatQuantity(ingredient.packSize, ingredient.unit)})`}
          name={purchaseField(row, "packs")}
          value={packs}
          onChange={(event) =>
            countPacks(event.target.value, ingredient.packSize ?? 0)
          }
          inputMode="decimal"
          autoComplete="off"
        />
      )}
      <TextField
        label={
          ingredient ? `Jumlah (${unitLabels[ingredient.unit]})` : "Jumlah"
        }
        name={purchaseField(row, "quantity")}
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
        inputMode="decimal"
        autoComplete="off"
        required
      />
      <MoneyField
        label="Harga total"
        name={purchaseField(row, "price")}
        required
      />
      {onRemove && (
        <Button look="secondary" onClick={onRemove}>
          Hapus <span className="visually-hidden">{title}</span>
        </Button>
      )}
    </div>
  );
}
