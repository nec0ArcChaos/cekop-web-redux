import { ApiError } from "@cerita-kopi/api";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { meQuery } from "../features/auth/session.ts";

export function createQueryClient(): QueryClient {
  // The session can end at any moment, for example when the owner switches the
  // account off. RequireLogin then shows the login page. If it is only about
  // something the user may no longer do, the menu has to change as well.
  function onError(error: Error) {
    if (!(error instanceof ApiError)) return;
    if (error.status === 401) queryClient.setQueryData(meQuery.queryKey, null);
    if (error.status === 403)
      queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
  }

  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      // The server is in the café, so it also works without internet.
      queries: { networkMode: "always", retry: shouldRetry },
      mutations: { networkMode: "always" },
    },
  });
  return queryClient;
}

/** Trying again only helps if the server was busy or out of reach. */
function shouldRetry(failures: number, error: Error): boolean {
  const refused =
    error instanceof ApiError && error.status >= 400 && error.status < 500;
  return !refused && failures < 2;
}
