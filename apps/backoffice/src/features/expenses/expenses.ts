import {
  api,
  call,
  type ExpenseCancellation,
  type ExpenseCategoryInput,
  type ExpenseInput,
  type ExpenseRow,
} from "@cerita-kopi/api";
import { queryOptions, useMutation } from "@tanstack/react-query";
import { useRefresh } from "@cerita-kopi/ui/use-refresh.ts";

/**
 * The start of every key below. A new or renamed category changes the
 * expenses too, so everything is loaded again after any change.
 */
const expensesKey = ["expenses"];

/** The expenses from one day to another, the newest first. */
export const expensesQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: [...expensesKey, "list", from, to],
    queryFn: () =>
      call(api.GET("/expenses", { params: { query: { from, to } } })),
  });

export const expenseQuery = (id: number) =>
  queryOptions({
    queryKey: [...expensesKey, "id", id],
    queryFn: () =>
      call(api.GET("/expenses/{id}", { params: { path: { id } } })),
  });

export const categoriesQuery = queryOptions({
  queryKey: [...expensesKey, "categories"],
  queryFn: () => call(api.GET("/expense-categories")),
});

export function useAddExpense() {
  return useMutation({
    mutationFn: (body: ExpenseInput) => call(api.POST("/expenses", { body })),
    ...useRefresh(expensesKey),
  });
}

export function useCancelExpense(id: number) {
  return useMutation({
    mutationFn: (body: ExpenseCancellation) =>
      call(
        api.PUT("/expenses/{id}/cancellation", {
          params: { path: { id } },
          body,
        }),
      ),
    ...useRefresh(expensesKey),
  });
}

/** Says what a file would add. Nothing is saved. */
export function usePreviewExpenses() {
  return useMutation({
    mutationFn: (rows: ExpenseRow[]) =>
      call(api.POST("/expenses/import", { body: { rows, dryRun: true } })),
  });
}

export function useImportExpenses() {
  return useMutation({
    mutationFn: (rows: ExpenseRow[]) =>
      call(api.POST("/expenses/import", { body: { rows } })),
    ...useRefresh(expensesKey),
  });
}

export function useAddCategory() {
  return useMutation({
    mutationFn: (body: ExpenseCategoryInput) =>
      call(api.POST("/expense-categories", { body })),
    ...useRefresh(expensesKey),
  });
}

export function useRenameCategory(id: number) {
  return useMutation({
    mutationFn: (body: ExpenseCategoryInput) =>
      call(
        api.PUT("/expense-categories/{id}", { params: { path: { id } }, body }),
      ),
    ...useRefresh(expensesKey),
  });
}

export function useDeleteCategory(id: number) {
  return useMutation({
    mutationFn: () =>
      call(
        api.DELETE("/expense-categories/{id}", { params: { path: { id } } }),
      ),
    ...useRefresh(expensesKey),
  });
}
