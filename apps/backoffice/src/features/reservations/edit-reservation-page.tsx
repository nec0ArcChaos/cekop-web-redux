import type { Reservation } from "@cerita-kopi/api";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { useToday } from "../../lib/use-today.ts";
import { readPreparation, readReservation } from "./form-values.ts";
import { LoadReservation } from "./load-reservation.tsx";
import { ReservationForm } from "./reservation-form.tsx";
import { useEditReservation } from "./reservations.ts";

export function EditReservationPage() {
  return (
    <LoadReservation>
      {(reservation) => <EditReservation reservation={reservation} />}
    </LoadReservation>
  );
}

function EditReservation({ reservation }: { reservation: Reservation }) {
  const today = useToday();
  // The fields keep what they started with, even if someone else changes the
  // reservation meanwhile. With this version, the server notices that.
  const [opened] = useState(reservation);
  const { id, version, name, status, editable } = opened;
  const edit = useEditReservation(id);
  const navigate = useNavigate();
  const page = `/reservasi/${id}`;

  return (
    <Page title="Ubah reservasi" parent={{ to: page, label: name }}>
      {editable ? (
        <Section title="Data reservasi">
          <ReservationForm
            from={today}
            reservation={opened}
            submit="Simpan"
            onSubmit={async (values) => {
              await edit.mutateAsync({
                ...readReservation(values),
                version,
                preparation:
                  status === "waiting" ? undefined : readPreparation(values),
              });
              await navigate(page, { replace: true });
            }}
          />
        </Section>
      ) : (
        <p>Reservasi ini sudah ditutup, jadi tidak bisa diubah.</p>
      )}
    </Page>
  );
}
