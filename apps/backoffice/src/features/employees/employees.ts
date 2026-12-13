import { api, call, type EmployeeInput } from "@cerita-kopi/api";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { meQuery } from "../auth/session.ts";

export const employeesQuery = queryOptions({
  queryKey: ["employees"],
  queryFn: () => call(api.GET("/employees")),
});

export const rolesQuery = queryOptions({
  queryKey: ["roles"],
  queryFn: () => call(api.GET("/roles")),
});

export function useAddEmployee() {
  return useMutation({
    mutationFn: (body: EmployeeInput) => call(api.POST("/employees", { body })),
    onSuccess: useRefresh(),
  });
}

export function useEditEmployee(id: number) {
  return useMutation({
    mutationFn: (body: EmployeeInput) =>
      call(api.PUT("/employees/{id}", { params: { path: { id } }, body })),
    onSuccess: useRefresh(),
  });
}

export function useSetActive(id: number) {
  return useMutation({
    mutationFn: (active: boolean) =>
      call(
        api.PUT("/employees/{id}/active", {
          params: { path: { id } },
          body: { active },
        }),
      ),
    onSuccess: useRefresh(),
  });
}

export function useResetPassword(id: number) {
  return useMutation({
    mutationFn: () =>
      call(
        api.POST("/employees/{id}/temporary-password", {
          params: { path: { id } },
        }),
      ),
    onSuccess: useRefresh(),
  });
}

/** Loads the list again, and the user, who may have changed their own name. */
function useRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [employeesQuery, meQuery].map(({ queryKey }) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}
