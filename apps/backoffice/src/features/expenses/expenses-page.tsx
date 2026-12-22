import type { Expense } from "@cerita-kopi/api";
import { download, writeFile } from "@cerita-kopi/excel/format.ts";
import { expenseFormat } from "@cerita-kopi/excel/expenses.ts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Page, Section } from "../../components/page.tsx";
import { PeriodNav } from "../../components/period-nav.tsx";
import {
  addMonths,
  firstDayOf,
  formatMonths,
  formatShortDate,
  lastDayOf,
  monthOf,
} from "../../lib/dates.ts";
import { sum } from "../../lib/numbers.ts";
import { useToday } from "../../lib/use-today.ts";
import { useChosenMonth } from "../sales/use-chosen-month.ts";
import { fileName, rowsOf } from "./expense-file.ts";
import { expensesQuery } from "./expenses.ts";
import { nameOfUnit, pageOfMonth, unitOptions } from "./units.ts";
import styles from "./expenses-page.module.css";

export function ExpensesPage() {
  const today = useToday();
  const month = useChosenMonth();
  const thisMonth = monthOf(today);
  const first = firstDayOf(month);
  const last = month === thisMonth ? today : lastDayOf(month);
  const expenses = useQuery({
    ...expensesQuery(first, last),
    // An empty page in between would make the screen jump.
    placeholderData: keepPreviousData,
  });

  return (
    <Page
      title="Pengeluaran"
      intro="Semua yang dibayar untuk kafe dan reservasi."
      actions={
        <>
          <ButtonLink look="secondary" to="/pengeluaran/kategori">
            Kategori
          </ButtonLink>
          <ButtonLink look="secondary" to="/pengeluaran/impor">
            Impor
          </ButtonLink>
          <ButtonLink to="/pengeluaran/baru">Catat pengeluaran</ButtonLink>
        </>
      }
    >
      <div className={styles.month}>
        <nav aria-label="Bulan">
          <PeriodNav
            title={formatMonths(first, last)}
            previous={{
              to: pageOfMonth(addMonths(month, -1)),
              label: "Bulan sebelumnya",
            }}
            next={
              month === thisMonth
                ? undefined
                : {
                    to: pageOfMonth(addMonths(month, 1)),
                    label: "Bulan berikutnya",
                  }
            }
          />
        </nav>
        <div className={styles.loaded} aria-busy={expenses.isPlaceholderData}>
          {expenses.data && <Total expenses={counted(expenses.data)} />}
        </div>
      </div>
      <div className={styles.loaded} aria-busy={expenses.isPlaceholderData}>
        <Loaded query={expenses}>
          {(all) => <Month month={month} expenses={all} />}
        </Loaded>
      </div>
    </Page>
  );
}

const counted = (expenses: Expense[]) =>
  expenses.filter(({ cancelled }) => !cancelled);

function Total({ expenses }: { expenses: Expense[] }) {
  return (
    <>
      <p className={styles.total}>
        {formatRupiah(sum(expenses.map(({ amount }) => amount)))}
      </p>
      <p>
        {unitOptions
          .map(
            ({ value, label }) =>
              `${label} ${formatRupiah(
                sum(
                  expenses
                    .filter(({ unit }) => unit === value)
                    .map(({ amount }) => amount),
                ),
              )}`,
          )
          .join(" · ")}
      </p>
    </>
  );
}

type MonthProps = { month: string; expenses: Expense[] };

function Month({ month, expenses }: MonthProps) {
  const cancelled = expenses.filter((expense) => expense.cancelled);
  if (!expenses.length) return <p>Belum ada pengeluaran di bulan ini.</p>;

  return (
    <div className={styles.lists}>
      {counted(expenses).length > 0 && (
        <LinkList>
          {counted(expenses).map((expense) => (
            <ExpenseRow key={expense.id} expense={expense} />
          ))}
        </LinkList>
      )}
      <div>
        <Button
          look="secondary"
          onClick={() =>
            download(
              fileName(month),
              writeFile(expenseFormat, rowsOf(expenses)),
            )
          }
        >
          <Download size={18} aria-hidden="true" />
          Unduh bulan ini
        </Button>
      </div>
      {cancelled.length > 0 && (
        <Section title="Dibatalkan" intro="Tidak dihitung lagi." look="plain">
          <LinkList>
            {cancelled.map((expense) => (
              <ExpenseRow key={expense.id} expense={expense} />
            ))}
          </LinkList>
        </Section>
      )}
    </div>
  );
}

function ExpenseRow({ expense }: { expense: Expense }) {
  const { id, date, unit, category, description, amount, cancelled } = expense;
  return (
    <LinkRow
      to={`/pengeluaran/${id}`}
      title={description ? `${category}: ${description}` : category}
      value={formatRupiah(amount)}
    >
      <p>
        {formatShortDate(date)} · {nameOfUnit(unit)}
      </p>
      {cancelled && <p>Dibatalkan: {cancelled.reason}</p>}
    </LinkRow>
  );
}
