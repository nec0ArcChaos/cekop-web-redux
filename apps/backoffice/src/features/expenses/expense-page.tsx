import type { Expense } from "@cerita-kopi/api";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { Details } from "../../components/details.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatLongDate, formatMoment, monthOf } from "../../lib/dates.ts";
import { useCancelExpense } from "./expenses.ts";
import { LoadExpense } from "./load-expense.tsx";
import { nameOfUnit, pageOfMonth } from "./units.ts";

export function ExpensePage() {
  return (
    <LoadExpense>{(expense) => <ShowExpense expense={expense} />}</LoadExpense>
  );
}

function ShowExpense({ expense }: { expense: Expense }) {
  const { id, version, date, unit, category, description, amount } = expense;
  const { addedBy, addedAt, cancelled } = expense;
  const cancel = useCancelExpense(id);

  return (
    <Page
      title={formatRupiah(amount)}
      intro={description ? `${category}: ${description}` : category}
      parent={{ to: pageOfMonth(monthOf(date)), label: "Pengeluaran" }}
    >
      {cancel.isSuccess && (
        <Notice kind="success">Pengeluarannya sudah dibatalkan.</Notice>
      )}
      <Section title="Pengeluaran">
        <Details
          items={{
            Tanggal: formatLongDate(date),
            Untuk: nameOfUnit(unit),
            Kategori: category,
            Keterangan: description,
            Jumlah: formatRupiah(amount),
            Dicatat: `${addedBy}, ${formatMoment(addedAt)}`,
          }}
        />
      </Section>
      {cancelled ? (
        <Section title="Dibatalkan" intro="Tidak dihitung lagi.">
          <Details
            items={{
              Alasan: cancelled.reason,
              Oleh: `${cancelled.by}, ${formatMoment(cancelled.at)}`,
            }}
          />
        </Section>
      ) : (
        <Section title="Salah catat?">
          <p>
            Batalkan pengeluaran ini, lalu catat lagi yang benar. Yang
            dibatalkan tidak dihitung lagi, tapi catatannya tetap ada.
          </p>
          <Form<"reason">
            onSubmit={async ({ reason }) => {
              await cancel.mutateAsync({ version, reason });
            }}
          >
            <TextField
              label="Alasan"
              name="reason"
              maxLength={200}
              autoComplete="off"
              required
            />
            <SubmitButton look="secondary">Batalkan pengeluaran</SubmitButton>
          </Form>
        </Section>
      )}
    </Page>
  );
}
