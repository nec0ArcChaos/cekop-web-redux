import { api, call, type RoleInput } from "@cerita-kopi/api";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

/** The roles that the user can give to employees. Owners get all of them. */
export const rolesQuery = queryOptions({
  queryKey: ["roles"],
  queryFn: () => call(api.GET("/roles")),
});

export function useAddRole() {
  return useMutation({
    mutationFn: (body: RoleInput) => call(api.POST("/roles", { body })),
    onSuccess: useRefresh(),
  });
}

export function useEditRole(id: number) {
  return useMutation({
    mutationFn: (body: RoleInput) =>
      call(api.PUT("/roles/{id}", { params: { path: { id } }, body })),
    onSuccess: useRefresh(),
  });
}

/** Leaves the list as it was, because the role's page still needs it then. */
export function useDeleteRole(id: number) {
  return useMutation({
    mutationFn: () =>
      call(api.DELETE("/roles/{id}", { params: { path: { id } } })),
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: rolesQuery.queryKey });
}
