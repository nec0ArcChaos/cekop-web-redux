import { ApiError, type Expense } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { useParams } from "react-router";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { expenseQuery } from "./expenses.ts";

type LoadExpenseProps = { children: (expense: Expense) => ReactNode };

/** Gets the expense whose number is in the address. */
export function LoadExpense({ children }: LoadExpenseProps) {
  const { id } = useParams();
  const expense = useQuery(expenseQuery(Number(id)));
  const { error } = expense;

  // 422 is for something that is not a number at all.
  if (error instanceof ApiError && [404, 422].includes(error.status)) {
    return (
      <Page
        title="Pengeluaran tidak ditemukan"
        parent={{ to: "/pengeluaran", label: "Pengeluaran" }}
      >
        <p>Alamatnya mungkin salah ketik.</p>
      </Page>
    );
  }
  return (
    <Loaded query={expense}>
      {(found) => (
        // With another number in the address, the page has to start over.
        <Fragment key={found.id}>{children(found)}</Fragment>
      )}
    </Loaded>
  );
}
