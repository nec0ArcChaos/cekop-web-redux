import type { Ingredient, StockPurchase } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { RadioGroup } from "@cerita-kopi/ui/checkbox-group.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { Page, Section } from "../../components/page.tsx";
import { monthOf } from "../../lib/dates.ts";
import { sum } from "../../lib/numbers.ts";
import { useToday } from "../../lib/use-today.ts";
import { purchasesOfMonth, purchasesPage } from "./paths.ts";
import { PurchaseLines } from "./purchase-lines.tsx";
import { readPurchaseLines, type PurchaseField } from "./purchase-values.ts";
import { ingredientsQuery, useAddPurchases } from "./stock.ts";

type Field = "date" | "kind" | "shop" | "note" | PurchaseField;

const kinds = [
  { value: "purchase", label: "Belanja" },
  {
    value: "opening",
    label: "Stok awal",
    hint: "Yang sudah ada waktu stok mulai dicatat. Tidak dihitung sebagai uang keluar.",
  },
];

export function AddPurchasePage() {
  const ingredients = useQuery(ingredientsQuery);

  return (
    <Page title="Catat belanja" parent={purchasesPage}>
      <Loaded query={ingredients}>
        {(all) => {
          const used = all.filter(({ active }) => active);
          return used.length > 0 ? (
            <PurchaseForm ingredients={used} />
          ) : (
            <Section title="Tambah bahan dulu">
              <p>Yang dibeli dicatat per bahan, misalnya biji kopi dan susu.</p>
              <div>
                <ButtonLink to="/stok/bahan/baru">Tambah bahan</ButtonLink>
              </div>
            </Section>
          );
        }}
      </Loaded>
    </Page>
  );
}

/** Goes on with the next receipt, on the same day. */
function PurchaseForm({ ingredients }: { ingredients: Ingredient[] }) {
  const today = useToday();
  const add = useAddPurchases();
  const [saved, setSaved] = useState<StockPurchase[][]>([]);
  const last = saved.at(-1);

  return (
    // The key empties the form after each receipt.
    <Section key={saved.length} title="Nota">
      {last && <Saved purchases={last} />}
      <Form<Field>
        onSubmit={async (values) => {
          const added = await add.mutateAsync({
            date: values.date,
            opening: values.kind === "opening",
            shop: values.shop,
            note: values.note,
            lines: readPurchaseLines(values),
          });
          setSaved([...saved, added]);
        }}
      >
        <TextField
          label="Tanggal"
          name="date"
          type="date"
          defaultValue={last?.[0].date ?? today}
          min="2020-01-01"
          max={today}
          required
        />
        <RadioGroup
          label="Jenis"
          name="kind"
          options={kinds}
          defaultValue={last?.[0].opening ? "opening" : "purchase"}
          required
        />
        <TextField
          label="Toko"
          name="shop"
          hint="Misalnya Pasar Kosambi atau Shopee. Boleh kosong."
          maxLength={100}
          autoComplete="off"
        />
        <PurchaseLines ingredients={ingredients} />
        <TextField
          label="Catatan"
          name="note"
          hint="Boleh kosong."
          maxLength={200}
          autoComplete="off"
        />
        <SubmitButton>Simpan</SubmitButton>
      </Form>
    </Section>
  );
}

function Saved({ purchases }: { purchases: StockPurchase[] }) {
  const [{ date, opening }] = purchases;
  const names = purchases.map(({ ingredient }) => ingredient).join(", ");
  const total = sum(purchases.map(({ price }) => price));
  return (
    <Notice kind="success">
      {opening ? "Stok awal" : "Belanja"} sudah dicatat: {names}. Totalnya{" "}
      {formatRupiah(total)}.{" "}
      <Link to={purchasesOfMonth(monthOf(date))}>Lihat semua belanja</Link>
    </Notice>
  );
}
