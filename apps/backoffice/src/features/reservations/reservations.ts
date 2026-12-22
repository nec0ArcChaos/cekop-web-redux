import {
  api,
  call,
  type Reservation,
  type ReservationConfirmation,
  type ReservationEdit,
  type ReservationInput,
  type ReservationPayment,
  type ReservationPaymentCancellation,
  type ReservationPriceChange,
  type ReservationStatusChange,
} from "@cerita-kopi/api";
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

/** The start of the keys below, for loading everything again at once. */
export const reservationsKey = ["reservations"];

export const dateQuery = (date: string) =>
  queryOptions({
    queryKey: [...reservationsKey, "date", date],
    queryFn: () =>
      call(api.GET("/reservations", { params: { query: { date } } })),
  });

export const waitingQuery = queryOptions({
  queryKey: [...reservationsKey, "waiting"],
  queryFn: () => call(api.GET("/reservations/waiting")),
});

export const daysQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: [...reservationsKey, "days", from, to],
    queryFn: () =>
      call(api.GET("/reservations/days", { params: { query: { from, to } } })),
  });

export const reservationQuery = (id: number) =>
  queryOptions({
    queryKey: [...reservationsKey, "id", id],
    queryFn: () =>
      call(api.GET("/reservations/{id}", { params: { path: { id } } })),
  });

/** The times and bartenders to choose from, and the messages to customers. */
export const optionsQuery = queryOptions({
  queryKey: [...reservationsKey, "options"],
  queryFn: () => call(api.GET("/reservations/options")),
});

/** Asks every 15 seconds, also when another window is in front of this one. */
export const newsQuery = queryOptions({
  queryKey: ["reservation-news"],
  queryFn: () => call(api.GET("/reservations/news")),
  refetchInterval: 15_000,
  refetchIntervalInBackground: true,
});

export function useAddReservation() {
  return useMutation({
    mutationFn: (body: ReservationInput) =>
      call(api.POST("/reservations", { body })),
    ...useRefresh(),
  });
}

export function useEditReservation(id: number) {
  return useMutation({
    mutationFn: (body: ReservationEdit) =>
      call(api.PUT("/reservations/{id}", { params: { path: { id } }, body })),
    ...useRefresh(),
  });
}

export function useConfirm(id: number) {
  return useMutation({
    mutationFn: (body: ReservationConfirmation) =>
      call(
        api.PUT("/reservations/{id}/confirmation", {
          params: { path: { id } },
          body,
        }),
      ),
    ...useRefresh(),
  });
}

export function useSetStatus(id: number) {
  return useMutation({
    mutationFn: (body: ReservationStatusChange) =>
      call(
        api.PUT("/reservations/{id}/status", {
          params: { path: { id } },
          body,
        }),
      ),
    ...useRefresh(),
  });
}

/** Only owners can do this. */
export function useSetPrice(id: number) {
  return useMutation({
    mutationFn: (body: ReservationPriceChange) =>
      call(
        api.PUT("/reservations/{id}/price", { params: { path: { id } }, body }),
      ),
    ...useRefresh(),
  });
}

export function usePay(id: number) {
  return useMutation({
    mutationFn: (body: ReservationPayment) =>
      call(
        api.PUT("/reservations/{id}/payment", {
          params: { path: { id } },
          body,
        }),
      ),
    ...useRefresh(),
  });
}

/** Only owners can do this. */
export function useCancelPayment(id: number) {
  return useMutation({
    mutationFn: (body: ReservationPaymentCancellation) =>
      call(
        api.PUT("/reservations/{id}/payment/cancellation", {
          params: { path: { id } },
          body,
        }),
      ),
    ...useRefresh(),
  });
}

/**
 * Shows the saved reservation right away, and loads the rest again after that.
 * It also loads it again if the server refuses, because then someone else has
 * probably changed something.
 */
function useRefresh() {
  const queryClient = useQueryClient();
  return {
    onSuccess: (saved: Reservation) => {
      queryClient.setQueryData(reservationQuery(saved.id).queryKey, saved);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: reservationsKey });
      queryClient.invalidateQueries({ queryKey: newsQuery.queryKey });
    },
  };
}
