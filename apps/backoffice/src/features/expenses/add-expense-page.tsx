import type { ExpenseCategory, ExpenseUnit } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { RadioGroup } from "@cerita-kopi/ui/checkbox-group.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { MoneyField } from "@cerita-kopi/ui/money-field.tsx";
import { formatRupiah, readRupiah } from "@cerita-kopi/ui/money.ts";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { Page, Section } from "../../components/page.tsx";
import { useToday } from "../../lib/use-today.ts";
import { categoriesQuery, useAddExpense } from "./expenses.ts";
import { unitOptions } from "./units.ts";

type Field = "date" | "unit" | "categoryId" | "description" | "amount";

export function AddExpensePage() {
  const categories = useQuery(categoriesQuery);

  return (
    <Page
      title="Catat pengeluaran"
      parent={{ to: "/pengeluaran", label: "Pengeluaran" }}
    >
      <Section title="Pengeluaran">
        <Loaded query={categories}>
          {(all) => <ExpenseForm categories={all} />}
        </Loaded>
        <p>
          Kategorinya belum ada?{" "}
          <Link to="/pengeluaran/kategori">Tambah di halaman Kategori</Link>.
        </p>
      </Section>
    </Page>
  );
}

function ExpenseForm({ categories }: { categories: ExpenseCategory[] }) {
  const today = useToday();
  const add = useAddExpense();

  return (
    <Form<Field>
      onSubmit={async (values, form) => {
        const added = await add.mutateAsync({
          date: values.date,
          unit: values.unit as ExpenseUnit,
          categoryId: Number(values.categoryId),
          description: values.description,
          amount: readRupiah(values.amount),
        });
        // The next one is often from the same day, for the same thing.
        for (const name of ["description", "amount"]) {
          const field = form.elements.namedItem(name) as HTMLInputElement;
          field.value = "";
        }
        return `${added.category} ${formatRupiah(added.amount)} sudah dicatat.`;
      }}
    >
      <TextField
        label="Tanggal"
        name="date"
        type="date"
        hint="Hari uangnya keluar."
        defaultValue={today}
        min="2020-01-01"
        max={today}
        required
      />
      <RadioGroup
        label="Untuk"
        name="unit"
        options={unitOptions}
        inline
        required
      />
      <SelectField label="Kategori" name="categoryId" defaultValue="" required>
        <option value="" disabled>
          Pilih kategori
        </option>
        {categories.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Keterangan"
        name="description"
        hint="Misalnya Susu 10 liter. Boleh kosong."
        maxLength={200}
        autoComplete="off"
      />
      <MoneyField label="Jumlah" name="amount" required />
      <SubmitButton>Simpan</SubmitButton>
    </Form>
  );
}
