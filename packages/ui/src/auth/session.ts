import { api, ApiError, call, type User } from "@cerita-kopi/api";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { createContext, use } from "react";

/** Who is logged in, or null if nobody is. */
export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async (): Promise<User | null> => {
    try {
      return await call(api.GET("/me"));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
  staleTime: 60_000,
});

export const UserContext = createContext<User | null>(null);

/** The user who is logged in. Only for pages behind the login. */
export function useUser(): User {
  const user = use(UserContext);
  if (!user) throw new Error("useUser needs a page behind the login");
  return user;
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { username: string; password: string }) =>
      call(api.POST("/login", { body })),
    onSuccess: (user) => {
      // The previous user on this device may have had access to more.
      queryClient.removeQueries({ type: "inactive" });
      queryClient.setQueryData(meQuery.queryKey, user);
    },
  });
}

export function useLogout(onLoggedOut?: () => Promise<void>) {
  return useMutation({
    mutationFn: () => call(api.POST("/logout")),
    // Loading the page again leaves nothing of this user in memory.
    onSuccess: async () => {
      await onLoggedOut?.();
      window.location.assign(import.meta.env.BASE_URL);
    },
  });
}

/** The current password is only needed if it is not a temporary one. */
export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { currentPassword?: string; newPassword: string }) =>
      call(api.PUT("/me/password", { body })),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  });
}
