import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { dayOf } from "../../lib/day.ts";
import { useAccount } from "../accounts/session.ts";
import { useRefreshOrders } from "../history/use-refresh-orders.ts";
import type { Order } from "../order/order.ts";
import type { Payment } from "../payment/payment.ts";
import { isCancelled } from "./bill.ts";
import {
  billsQuery,
  cancelBill,
  changeBill,
  openBill,
  payBill,
  type BillChange,
} from "./bills.ts";

/** All that are still to be paid, and what was cancelled on a day. */
export function useBills(day: string) {
  const { data = [], isPending, error } = useQuery(billsQuery);
  return {
    open: data.filter((bill) => !isCancelled(bill)),
    cancelled: data
      .filter(isCancelled)
      .filter(({ cancellation }) => dayOf(cancellation.at) === day),
    isPending,
    error,
  };
}

/** Whoever does it, and the pages to read again after it. */
function useStaff() {
  const { id, name } = useAccount();
  return { me: { id, name }, refresh: useRefreshOrders() };
}

export function useOpenBill() {
  const { me, refresh } = useStaff();
  return useMutation({
    mutationFn: (order: Order) =>
      openBill({
        id: crypto.randomUUID(),
        openedBy: me,
        openedAt: new Date(),
        order,
      }),
    onSuccess: refresh,
  });
}

/** Also runs while someone types, so it only reads the bills again. */
export function useChangeBill(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: BillChange) => changeBill(id, change),
    onSuccess: () => queryClient.invalidateQueries(billsQuery),
  });
}

export function usePayBill(id: string) {
  const { me, refresh } = useStaff();
  return useMutation({
    mutationFn: ({ order, payment }: { order: Order; payment: Payment }) =>
      payBill(id, { cashier: me, madeAt: new Date(), order, payment }),
    onSuccess: refresh,
  });
}

export function useCancelBill(id: string) {
  const { me, refresh } = useStaff();
  return useMutation({
    mutationFn: (reason: string) =>
      cancelBill(id, { by: me, at: new Date(), reason }),
    onSuccess: refresh,
  });
}
