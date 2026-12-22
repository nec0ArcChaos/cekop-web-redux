import { Button } from "@cerita-kopi/ui/button.tsx";
import type { CashCount, CashKind } from "@cerita-kopi/ui/cash.ts";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { MoneyField } from "@cerita-kopi/ui/money-field.tsx";
import { readRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useState } from "react";
import { useCountCash } from "./use-count-cash.ts";
import styles from "./cash-page.module.css";

/** More is surely a typing mistake. */
const MOST = 1_000_000_000;

type CountFormProps = {
  day: string;
  kind: CashKind;
  /** What the fields start with. */
  start?: Partial<Pick<CashCount, "amount" | "note">>;
  onSaved: () => void;
  onStop?: () => void;
};

export function CountForm({
  day,
  kind,
  start,
  onSaved,
  onStop,
}: CountFormProps) {
  const [text, setText] = useState(start?.amount?.toString() ?? "");
  const count = useCountCash(day);

  return (
    <Form<"amount" | "note">
      onSubmit={async ({ note = "" }) => {
        const amount = readRupiah(text);
        try {
          await count.mutateAsync({ kind, amount, note: note.trim() });
        } catch {
          return; // shown below
        }
        onSaved();
      }}
    >
      <MoneyField
        label="Uang di laci"
        name="amount"
        required
        value={text}
        onChange={(event) => setText(event.target.value)}
        ref={(input) => input?.setCustomValidity(mistakeIn(text))}
      />
      {kind === "closing" && (
        <TextField
          label="Catatan (tidak wajib)"
          name="note"
          hint="Misalnya uang yang diambil untuk beli es batu."
          maxLength={200}
          autoComplete="off"
          defaultValue={start?.note}
        />
      )}
      {count.error && <Notice kind="error">{count.error.message}</Notice>}
      <div className={styles.buttons}>
        <SubmitButton>Simpan</SubmitButton>
        {onStop && (
          <Button look="secondary" onClick={onStop}>
            Batal
          </Button>
        )}
      </div>
    </Form>
  );
}

function mistakeIn(text: string): string {
  if (!/\d/.test(text)) return "Isi dengan angka.";
  return readRupiah(text) > MOST ? "Jumlahnya terlalu besar." : "";
}
