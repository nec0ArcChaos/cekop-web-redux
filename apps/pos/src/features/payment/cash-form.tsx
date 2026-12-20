import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { FormContext } from "@cerita-kopi/ui/form-context.ts";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { MoneyField } from "@cerita-kopi/ui/money-field.tsx";
import { formatRupiah, readRupiah } from "@cerita-kopi/ui/money.ts";
import { use, useState } from "react";
import { likelyAmounts } from "./payment.ts";
import styles from "./cash-form.module.css";

type CashFormProps = {
  total: number;
  onPay: (received: number) => void;
};

/** Asks what the customer hands over, and says what to give back. */
export function CashForm({ total, onPay }: CashFormProps) {
  const [text, setText] = useState("");
  const received = readRupiah(text);
  const missing = total - received;

  return (
    <Form
      onSubmit={async (_, form) => {
        closeDialog({ currentTarget: form });
        onPay(received);
      }}
    >
      <MoneyField
        label="Uang yang diterima"
        name="received"
        required
        value={text}
        onChange={(event) => setText(event.target.value)}
        ref={(input) =>
          input?.setCustomValidity(
            missing > 0 ? `Kurang ${formatRupiah(missing)}.` : "",
          )
        }
      />
      <Amounts total={total} onChoose={(amount) => setText(String(amount))} />
      <p className={styles.change} aria-live="polite">
        Kembalian: <strong>{formatRupiah(Math.max(-missing, 0))}</strong>
      </p>
      <SubmitButton>Selesai</SubmitButton>
    </Form>
  );
}

type AmountsProps = {
  total: number;
  onChoose: (amount: number) => void;
};

/** Saves typing. */
function Amounts({ total, onChoose }: AmountsProps) {
  const { forget } = use(FormContext);
  return (
    <div className={styles.amounts}>
      {[total, ...likelyAmounts(total)].map((amount) => (
        <button
          key={amount}
          type="button"
          onClick={() => {
            onChoose(amount);
            forget();
          }}
        >
          {amount === total ? "Uang pas" : formatRupiah(amount)}
        </button>
      ))}
    </div>
  );
}
