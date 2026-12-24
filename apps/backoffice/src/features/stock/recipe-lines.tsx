import type { Batch, Ingredient, RecipeLine } from "@cerita-kopi/api";
import { Plus } from "lucide-react";
import { use, useState } from "react";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { FormContext } from "@cerita-kopi/ui/form-context.ts";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { formatQuantity, unitLabels } from "./quantity.ts";
import { choiceOf, lineField } from "./recipe-values.ts";
import styles from "./recipe-lines.module.css";

/** New lines have a negative key, so that a key is never used twice. */
type Row = { key: number; line?: RecipeLine };

type RecipeLinesProps = {
  /** What the recipe has now. */
  lines?: RecipeLine[];
  ingredients: Ingredient[];
  batches: Batch[];
  /** The batch whose recipe this is, which cannot go into itself. */
  batchId?: number;
};

export function RecipeLines({
  lines,
  ingredients,
  batches,
  batchId,
}: RecipeLinesProps) {
  const { forget } = use(FormContext);
  const [rows, setRows] = useState<Row[]>(
    lines?.map((line, i) => ({ key: i, line })) ?? [{ key: -1 }],
  );

  function add() {
    const key = Math.min(0, ...rows.map((row) => row.key)) - 1;
    setRows([...rows, { key }]);
  }

  function remove(key: number) {
    forget();
    setRows(rows.filter((row) => row.key !== key));
  }

  return (
    <fieldset className={styles.lines}>
      <legend>Isi resep</legend>
      {rows.map(({ key, line }, i) => (
        <LineRow
          key={key}
          row={i}
          line={line}
          ingredients={ingredients}
          batches={batches.filter(({ id }) => id !== batchId)}
          onRemove={rows.length > 1 ? () => remove(key) : undefined}
        />
      ))}
      <div className={styles.add}>
        <Button look="secondary" onClick={add}>
          <Plus size={20} aria-hidden="true" />
          Tambah baris
        </Button>
        <p>Satu baris untuk setiap bahan atau batch yang masuk.</p>
      </div>
    </fieldset>
  );
}

type LineRowProps = {
  row: number;
  line?: RecipeLine;
  ingredients: Ingredient[];
  batches: Batch[];
  /** Missing if this is the only one. */
  onRemove?: () => void;
};

function LineRow({ row, line, ingredients, batches, onRemove }: LineRowProps) {
  const kept = line && choiceOf(line);
  const [choice, setChoice] = useState(kept ?? "");
  const title = `Baris ${row + 1}`;
  // What is switched off stays a choice for a line that already has it.
  const offered = <Item extends Ingredient | Batch>(
    items: Item[],
    kind: string,
  ) => items.filter(({ id, active }) => active || `${kind}-${id}` === kept);
  const options = {
    Bahan: offered(ingredients, "ingredient").map((item) => ({
      ...item,
      value: `ingredient-${item.id}`,
    })),
    Batch: offered(batches, "batch").map((item) => ({
      ...item,
      value: `batch-${item.id}`,
    })),
  };
  const chosen = [...options.Bahan, ...options.Batch].find(
    ({ value }) => value === choice,
  );

  return (
    <div className={styles.line} role="group" aria-label={title}>
      <SelectField
        label="Bahan atau batch"
        name={lineField(row, "item")}
        value={choice}
        onChange={(event) => setChoice(event.target.value)}
        required
      >
        <option value="">Pilih</option>
        {Object.entries(options).map(
          ([label, items]) =>
            items.length > 0 && (
              <optgroup key={label} label={label}>
                {items.map(({ value, name, active }) => (
                  <option key={value} value={value}>
                    {active ? name : `${name} (tidak dipakai lagi)`}
                  </option>
                ))}
              </optgroup>
            ),
        )}
      </SelectField>
      <TextField
        label={chosen ? `Jumlah (${unitLabels[chosen.unit]})` : "Jumlah"}
        name={lineField(row, "quantity")}
        defaultValue={line && formatQuantity(line.quantity)}
        inputMode="decimal"
        autoComplete="off"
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
