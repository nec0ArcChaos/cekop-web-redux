import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useState } from "react";
import { MOST_OF_ONE, type OrderItem } from "./order.ts";
import styles from "./quantity-window.module.css";

type QuantityWindowProps = {
  item: OrderItem;
  /** Then there can be fewer, but not more. */
  soldOut: boolean;
  onChoose: (quantity: number) => void;
  onClose: () => void;
};

/** For many of one item, which would take many taps on the plus. */
export function QuantityWindow({
  item,
  soldOut,
  onChoose,
  onClose,
}: QuantityWindowProps) {
  const [text, setText] = useState(String(item.quantity));
  const quantity = readQuantity(text);
  const most = soldOut ? item.quantity : MOST_OF_ONE;

  return (
    <Dialog title={`Jumlah ${item.name}`} compact onClose={onClose}>
      <div className={styles.content}>
        <Form
          onSubmit={async (_, form) => {
            onChoose(quantity);
            closeDialog({ currentTarget: form });
          }}
        >
          <TextField
            label="Jumlah"
            name="quantity"
            hint={
              soldOut ? "Sedang habis, jadi hanya bisa dikurangi." : undefined
            }
            inputMode="numeric"
            maxLength={3}
            autoComplete="off"
            required
            value={text}
            onChange={(event) => setText(event.target.value)}
            onFocus={(event) => event.target.select()}
            ref={(input) =>
              input?.setCustomValidity(mistakeIn(quantity, most, soldOut))
            }
          />
          <SubmitButton>Pakai</SubmitButton>
        </Form>
      </div>
    </Dialog>
  );
}

/** NaN if it is not a whole number. */
function readQuantity(text: string): number {
  const written = text.trim();
  return /^\d+$/.test(written) ? Number(written) : NaN;
}

/** Empty if it is right. */
function mistakeIn(quantity: number, most: number, soldOut: boolean): string {
  if (!(quantity >= 1)) return "Isi angka 1 atau lebih.";
  if (quantity <= most) return "";
  return soldOut
    ? `Sedang habis, jadi paling banyak ${most}.`
    : `Paling banyak ${most}.`;
}
