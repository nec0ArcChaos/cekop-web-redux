import { useQuery } from "@tanstack/react-query";
import { useToday } from "../../lib/day.ts";
import { ordersQuery } from "./orders.ts";

/** The orders of today, the latest first. */
export function useHistory() {
  const { data = [], isPending, error } = useQuery(ordersQuery(useToday()));
  return { orders: data, isPending, error };
}
