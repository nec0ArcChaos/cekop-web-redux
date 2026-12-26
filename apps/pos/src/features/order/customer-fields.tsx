import { FormContext, type Mistakes } from "@cerita-kopi/ui/form-context.ts";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useState, type Ref } from "react";
import { whatsAppNumber } from "../../lib/whatsapp-number.ts";
import type { Order } from "./order.ts";
import styles from "./customer-fields.module.css";

type Customer = Pick<Order, "customerName" | "customerPhone">;

type CustomerFieldsProps = {
  customer: Customer;
  /** Whether someone tried to go on without a name that is needed. */
  missesName: boolean;
  nameField: Ref<HTMLInputElement>;
  onChange: (change: Partial<Customer>) => void;
};

/** Who the order is for. Only an open bill needs a name. */
export function CustomerFields({
  customer,
  missesName,
  nameField,
  onChange,
}: CustomerFieldsProps) {
  const { customerName, customerPhone = "" } = customer;
  const [typing, setTyping] = useState(false);
  const mistakes: Mistakes = {};
  if (missesName) mistakes.customerName = "Isi dulu untuk open bill.";
  // The order can go on: sending the receipt checks the number again.
  if (!typing && customerPhone.trim() && !whatsAppNumber(customerPhone))
    mistakes.customerPhone = "Cek lagi nomornya.";

  return (
    <FormContext value={{ busy: false, mistakes, forget: () => {} }}>
      <div className={styles.customer}>
        <TextField
          label="Nama pelanggan"
          name="customerName"
          placeholder="Boleh kosong"
          maxLength={50}
          autoComplete="off"
          value={customerName}
          onChange={(event) => onChange({ customerName: event.target.value })}
          ref={nameField}
        />
        <TextField
          label="Nomor HP"
          name="customerPhone"
          type="tel"
          placeholder="Boleh kosong"
          maxLength={30}
          autoComplete="off"
          value={customerPhone}
          onChange={(event) =>
            onChange({ customerPhone: event.target.value || undefined })
          }
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
        />
      </div>
    </FormContext>
  );
}
