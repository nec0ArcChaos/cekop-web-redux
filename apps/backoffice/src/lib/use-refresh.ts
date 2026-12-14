import { useQueryClient, type QueryKey } from "@tanstack/react-query";

/**
 * For a mutation: loads everything whose key starts like this again after it. If
 * the server refused, someone else has probably changed something. The error is
 * shown without waiting for that.
 */
export function useRefresh(queryKey: QueryKey) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  return { onSuccess: refresh, onError: () => void refresh() };
}
