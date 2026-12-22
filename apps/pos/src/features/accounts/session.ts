import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { createContext, use } from "react";
import { listAccounts, logOut, readSession, type Profile } from "./accounts.ts";

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: readSession,
  staleTime: Infinity,
});

export const accountsQuery = queryOptions({
  queryKey: ["accounts"],
  queryFn: listAccounts,
});

export const AccountContext = createContext<Profile | null>(null);

/** Who is logged in. Only for pages behind the login. */
export function useAccount(): Profile {
  const account = use(AccountContext);
  if (!account) throw new Error("useAccount needs a page behind the login");
  return account;
}

export const isAdmin = ({ role }: Profile) => role === "admin";

/** After a change to accounts, also the one that is logged in. */
export function useRefreshAccounts() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [sessionQuery, accountsQuery].map(({ queryKey }) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}

/** The next one starts on the till, not on a page of the one before. */
export function useLogOut(goHome: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logOut,
    onSuccess: async () => {
      goHome();
      // Nothing of this account stays in memory for the next one.
      queryClient.removeQueries({ type: "inactive" });
      await queryClient.resetQueries({ queryKey: sessionQuery.queryKey });
    },
  });
}
