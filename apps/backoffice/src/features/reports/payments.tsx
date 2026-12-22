import type { DayTotal } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { paymentNames } from "@cerita-kopi/ui/order-names.ts";
import { Section } from "../../components/page.tsx";
import { sum } from "../../lib/numbers.ts";
import styles from "./payments.module.css";

/** How customers paid, which only the files from the POS say for sure. */
export function Payments({ days }: { days: DayTotal[] }) {
  const cash = sum(days.map((day) => day.cash));
  const qris = sum(days.map((day) => day.qris));
  const discount = sum(days.map((day) => day.discount));
  const unknown = sum(days.map((day) => day.total)) - cash - qris;
  if (cash + qris + discount === 0) return null;

  return (
    <Section title="Pembayaran di kasir">
      <dl className={styles.payments}>
        <Amount name={paymentNames.cash} amount={cash} />
        <Amount name={paymentNames.qris} amount={qris} />
        <Amount name="Diskon yang diberikan" amount={discount} />
      </dl>
      {unknown > 0 && (
        <p>
          {formatRupiah(unknown)} lagi dari penjualan yang diisi manual tanpa
          cara bayarnya.
        </p>
      )}
    </Section>
  );
}

function Amount({ name, amount }: { name: string; amount: number }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{formatRupiah(amount)}</dd>
    </div>
  );
}
