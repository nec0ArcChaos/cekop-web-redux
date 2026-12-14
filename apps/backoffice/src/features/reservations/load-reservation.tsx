import { ApiError, type Reservation } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { useParams } from "react-router";
import { Loaded } from "../../components/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { reservationQuery } from "./reservations.ts";

type LoadReservationProps = {
  children: (reservation: Reservation) => ReactNode;
};

/** Gets the reservation whose number is in the address. */
export function LoadReservation({ children }: LoadReservationProps) {
  const { id } = useParams();
  const reservation = useQuery(reservationQuery(Number(id)));
  const { error } = reservation;

  // 422 is for something that is not a number at all.
  if (error instanceof ApiError && [404, 422].includes(error.status)) {
    return (
      <Page
        title="Reservasi tidak ditemukan"
        parent={{ to: "/reservasi", label: "Reservasi" }}
      >
        <p>Alamatnya mungkin salah ketik.</p>
      </Page>
    );
  }
  return (
    <Loaded query={reservation}>
      {(found) => (
        // With another number in the address, the page has to start over.
        <Fragment key={found.id}>{children(found)}</Fragment>
      )}
    </Loaded>
  );
}
