import type { Category, DaySales, SalesInput } from "@cerita-kopi/api";
import { useState, type KeyboardEvent } from "react";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Section } from "../../components/page.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatNumber, sum } from "../../lib/numbers.ts";
import { listMenuRows } from "./menu-rows.ts";
import { QuantityFields } from "./quantity-fields.tsx";
import { useQuantities } from "./use-quantities.ts";
import styles from "./sales-form.module.css";

type SalesFormProps = {
  day: DaySales;
  menu: Category[];
  onSubmit: (items: SalesInput["items"]) => Promise<void>;
};

export function SalesForm({ day, menu, onSubmit }: SalesFormProps) {
  const { quantities, resumed, change, startOver, forget } = useQuantities(day);
  const { categories, offMenu } = listMenuRows(menu, day.sale?.items ?? []);
  // After this, it only opens and closes when someone clicks on it.
  const [offMenuOpen] = useState(() =>
    offMenu.some(({ variantId }) => quantities[variantId]),
  );

  const sold = [...categories.flatMap(({ rows }) => rows), ...offMenu]
    .map(({ variantId, price }) => ({
      variantId,
      price,
      quantity: Number(quantities[variantId] ?? 0),
    }))
    .filter(({ quantity }) => quantity > 0);
  const quantity = sum(sold.map((item) => item.quantity));
  const total = sum(sold.map((item) => item.quantity * item.price));

  return (
    <Form
      onSubmit={async () => {
        await onSubmit(
          sold.map(({ variantId, quantity }) => ({ variantId, quantity })),
        );
        forget();
      }}
    >
      <div onKeyDown={goToNextField} onKeyUp={showField}>
        <div className={styles.sections}>
          {resumed && (
            <div className={styles.resumed}>
              <p>
                Lanjutkan angka yang tadi belum disimpan, atau mulai dari awal.
              </p>
              <Button look="secondary" onClick={startOver}>
                Mulai dari awal
              </Button>
            </div>
          )}
          {categories.map(({ name, rows }) => (
            <Section key={name} title={name}>
              <QuantityFields
                rows={rows}
                quantities={quantities}
                onChange={change}
              />
            </Section>
          ))}
          {offMenu.length > 0 && (
            <details className={styles.offMenu} open={offMenuOpen}>
              <summary>Tidak dijual lagi</summary>
              <QuantityFields
                rows={offMenu}
                quantities={quantities}
                onChange={change}
              />
            </details>
          )}
        </div>
        <div className={styles.bar}>
          <p>
            {formatNumber(quantity)} terjual
            <strong>{formatRupiah(total)}</strong>
          </p>
          <SubmitButton>Simpan</SubmitButton>
        </div>
      </div>
    </Form>
  );
}

/** Enter would otherwise save a count that is not finished yet. */
function goToNextField(event: KeyboardEvent<HTMLElement>) {
  const { key, target, currentTarget } = event;
  if (key !== "Enter" || !(target instanceof HTMLInputElement)) return;
  event.preventDefault();
  const stops = [
    ...currentTarget.querySelectorAll<HTMLElement>("input, [type=submit]"),
  ].filter((stop) => !stop.closest("details:not([open])"));
  const next = stops[stops.indexOf(target) + 1];
  next?.focus();
  if (next instanceof HTMLInputElement) next.select();
}

/** In Safari, Enter and Tab can go to a field that is behind the bar. */
function showField({ target }: KeyboardEvent<HTMLElement>) {
  if (target instanceof Element) target.scrollIntoView({ block: "nearest" });
}
