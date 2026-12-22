import {
  api,
  call,
  type BartenderEdit,
  type BartenderName,
  type ClosingInput,
  type ReservationMessages,
  type ReservationPrice,
  type ReservationSchedule,
  type ReservationWebsite,
} from "@cerita-kopi/api";
import { queryOptions, useMutation } from "@tanstack/react-query";
import { useRefresh } from "@cerita-kopi/ui/use-refresh.ts";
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

/** Also the ones who left, after the others. */
export const bartendersQuery = queryOptions({
  queryKey: [...reservationsKey, "bartenders"],
  queryFn: () => call(api.GET("/bartenders")),
});

// Every change loads all about reservations again, because the calendar and the
// forms depend on the settings too.

export function useEditSchedule() {
  return useMutation({
    mutationFn: (body: ReservationSchedule) =>
      call(api.PUT("/reservations/settings/schedule", { body })),
    ...useRefresh(reservationsKey),
  });
}

export function useEditMessages() {
  return useMutation({
    mutationFn: (body: ReservationMessages) =>
      call(api.PUT("/reservations/settings/messages", { body })),
    ...useRefresh(reservationsKey),
  });
}

export function useEditWebsite() {
  return useMutation({
    mutationFn: (body: ReservationWebsite) =>
      call(api.PUT("/reservations/settings/website", { body })),
    ...useRefresh(reservationsKey),
  });
}

export function useAddClosing() {
  return useMutation({
    mutationFn: (body: ClosingInput) =>
      call(api.POST("/reservations/closings", { body })),
    ...useRefresh(reservationsKey),
  });
}

export function useDeleteClosing(id: number) {
  return useMutation({
    mutationFn: () =>
      call(
        api.DELETE("/reservations/closings/{id}", { params: { path: { id } } }),
      ),
    ...useRefresh(reservationsKey),
  });
}

export function useAddBartender() {
  return useMutation({
    mutationFn: (body: BartenderName) =>
      call(api.POST("/bartenders", { body })),
    ...useRefresh(reservationsKey),
  });
}

export function useEditBartender(id: number) {
  return useMutation({
    mutationFn: (body: BartenderEdit) =>
      call(api.PUT("/bartenders/{id}", { params: { path: { id } }, body })),
    ...useRefresh(reservationsKey),
  });
}

/** Only owners can do this. */
export function useEditPrice() {
  return useMutation({
    mutationFn: (body: ReservationPrice) =>
      call(api.PUT("/reservations/settings/price", { body })),
    ...useRefresh(reservationsKey),
  });
}
