import {
  api,
  call,
  type ClosingInput,
  type ReservationMessages,
  type ReservationSchedule,
} from "@cerita-kopi/api";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { reservationsKey } from "../reservations/reservations.ts";

export const settingsQuery = queryOptions({
  queryKey: [...reservationsKey, "settings"],
  queryFn: () => call(api.GET("/reservations/settings")),
});

/** When the café is closed, from today on. */
export const closingsQuery = queryOptions({
  queryKey: [...reservationsKey, "closings"],
  queryFn: () => call(api.GET("/reservations/closings")),
});

export function useEditSchedule() {
  return useMutation({
    mutationFn: (body: ReservationSchedule) =>
      call(api.PUT("/reservations/settings/schedule", { body })),
    ...useRefresh(),
  });
}

export function useEditMessages() {
  return useMutation({
    mutationFn: (body: ReservationMessages) =>
      call(api.PUT("/reservations/settings/messages", { body })),
    ...useRefresh(),
  });
}

export function useAddClosing() {
  return useMutation({
    mutationFn: (body: ClosingInput) =>
      call(api.POST("/reservations/closings", { body })),
    ...useRefresh(),
  });
}

export function useDeleteClosing(id: number) {
  return useMutation({
    mutationFn: () =>
      call(
        api.DELETE("/reservations/closings/{id}", { params: { path: { id } } }),
      ),
    ...useRefresh(),
  });
}

/**
 * Loads all about reservations again, because the calendar and the forms depend
 * on the settings too. An error is shown without waiting for that.
 */
function useRefresh() {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: reservationsKey });
  return { onSuccess: refresh, onError: () => void refresh() };
}
