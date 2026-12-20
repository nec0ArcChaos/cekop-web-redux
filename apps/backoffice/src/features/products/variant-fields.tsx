import type { Variant } from "@cerita-kopi/api";
import { Plus } from "lucide-react";
import { use, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { FormContext } from "@cerita-kopi/ui/form-context.ts";
import { MoneyField } from "@cerita-kopi/ui/money-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { variantField } from "./form-values.ts";
import styles from "./variant-fields.module.css";

/** New variants have a negative key, so that it is never the id of another. */
type Row = { key: number; variant?: Variant };

/** With only one variant, the price is enough. More of them need a name. */
export function VariantFields({ variants }: { variants?: Variant[] }) {
  const { forget } = use(FormContext);
  const fields = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Row[]>(
    variants?.map((variant) => ({ key: variant.id, variant })) ?? [{ key: -1 }],
  );

  function add() {
    const key = Math.min(0, ...rows.map((row) => row.key)) - 1;
    flushSync(() => setRows([...rows, { key }]));
    // The first variant may not have had a name until now.
    const inputs = fields.current?.querySelectorAll("input") ?? [];
    [...inputs].find(({ type, value }) => type !== "hidden" && !value)?.focus();
  }

  function remove(key: number) {
    forget();
    setRows(rows.filter((row) => row.key !== key));
  }

  return (
    <div className={styles.variants} ref={fields}>
      {rows.map(({ key, variant }, i) => (
        <VariantRow
          key={key}
          row={i}
          variant={variant}
          onRemove={rows.length > 1 ? () => remove(key) : undefined}
        />
      ))}
      <div className={styles.add}>
        <Button look="secondary" onClick={add}>
          <Plus size={20} aria-hidden="true" />
          Tambah varian
        </Button>
        <p>Kalau ada beberapa pilihan, misalnya Panas dan Dingin.</p>
      </div>
    </div>
  );
}

type VariantRowProps = {
  row: number;
  variant?: Variant;
  /** Missing if this is the only one. */
  onRemove?: () => void;
};

function VariantRow({ row, variant, onRemove }: VariantRowProps) {
  const user = useUser();
  const title = `Varian ${row + 1}`;

  return (
    <div
      className={styles.variant}
      role={onRemove && "group"}
      aria-label={onRemove && title}
    >
      <input
        type="hidden"
        name={variantField(row, "id")}
        value={variant?.id ?? ""}
      />
      {onRemove && (
        <>
          <div className={styles.heading}>
            <p>{title}</p>
            <Button look="secondary" onClick={onRemove}>
              Hapus <span className="visually-hidden">{title}</span>
            </Button>
          </div>
          <TextField
            label="Nama varian"
            name={variantField(row, "name")}
            defaultValue={variant?.name}
            maxLength={50}
            autoComplete="off"
            required
          />
        </>
      )}
      {user.permissions.includes("prices") && (
        <MoneyField
          label="Harga"
          name={variantField(row, "price")}
          hint={onRemove ? "" : "Dalam rupiah, misalnya 18000."}
          defaultValue={variant?.price || ""}
          required
        />
      )}
    </div>
  );
}
