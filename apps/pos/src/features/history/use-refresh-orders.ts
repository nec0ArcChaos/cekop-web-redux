import { useQueryClient } from "@tanstack/react-query";

/** After a change to an order, paid or not, for every page that shows it. */
export function useRefreshOrders() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [["bills"], ["orders"]].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}
