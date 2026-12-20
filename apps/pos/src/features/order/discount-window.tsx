import { Button } from "@cerita-kopi/ui/button.tsx";
import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { MoneyField } from "@cerita-kopi/ui/money-field.tsx";
import { formatRupiah, readRupiah } from "@cerita-kopi/ui/money.ts";
import { useState } from "react";
import { Segmented } from "../../components/segmented.tsx";
import type { Discount } from "./order.ts";
import styles from "./discount-window.module.css";

const kinds: { value: Discount["kind"]; label: string }[] = [
  { value: "percent", label: "Persen" },
  { value: "amount", label: "Rupiah" },
];

type DiscountWindowProps = {
  subtotal: number;
  discount: Discount | undefined;
  onChoose: (discount: Discount | undefined) => void;
  onClose: () => void;
};

export function DiscountWindow({
  subtotal,
  discount,
  onChoose,
  onClose,
}: DiscountWindowProps) {
  const [kind, setKind] = useState(discount?.kind ?? "percent");
  const [text, setText] = useState(discount ? String(discount.value) : "");
  const value = readRupiah(text);

  return (
    <Dialog title="Diskon" compact onClose={onClose}>
      <div className={styles.content}>
        <Form
          onSubmit={async (_, form) => {
            onChoose({ kind, value });
            closeDialog({ currentTarget: form });
          }}
        >
          <Segmented
            label="Persen atau rupiah"
            options={kinds}
            value={kind}
            onChange={(chosen) => {
              setKind(chosen);
              setText("");
            }}
          />
          <MoneyField
            label={kind === "percent" ? "Berapa persen" : "Berapa rupiah"}
            name={kind}
            hint={`Dari ${formatRupiah(subtotal)}.`}
            required
            value={text}
            onChange={(event) => setText(event.target.value)}
            ref={(input) =>
              input?.setCustomValidity(mistakeIn({ kind, value }, subtotal))
            }
          />
          <SubmitButton>Pakai</SubmitButton>
          {discount && (
            <Button
              look="secondary"
              onClick={(event) => {
                onChoose(undefined);
                closeDialog(event);
              }}
            >
              Hapus diskon
            </Button>
          )}
        </Form>
      </div>
    </Dialog>
  );
}

/** Empty if it is right. */
function mistakeIn({ kind, value }: Discount, subtotal: number): string {
  if (kind === "percent")
    return value < 1 || value > 100 ? "Isi antara 1 dan 100." : "";
  if (value < 1) return "Isi lebih dari 0.";
  return value > subtotal ? `Paling banyak ${formatRupiah(subtotal)}.` : "";
}
