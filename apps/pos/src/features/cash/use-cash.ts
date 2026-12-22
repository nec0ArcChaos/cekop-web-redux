import { useQuery } from "@tanstack/react-query";
import { useToday } from "../../lib/day.ts";
import { useHistory } from "../history/use-history.ts";
import { countsQuery } from "./counts.ts";
import { drawerOf } from "./drawer.ts";

/** The drawer of today. */
export function useCash() {
  const day = useToday();
  const history = useHistory();
  const counts = useQuery(countsQuery(day));

  return {
    ...drawerOf(counts.data ?? [], history.orders),
    day,
    isPending: history.isPending || counts.isPending,
    error: history.error ?? counts.error,
  };
}
