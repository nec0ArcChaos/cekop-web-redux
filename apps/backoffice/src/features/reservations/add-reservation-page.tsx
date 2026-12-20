import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { useToday } from "../../lib/use-today.ts";
import { readReservation } from "./form-values.ts";
import { ReservationForm } from "./reservation-form.tsx";
import { useAddReservation } from "./reservations.ts";
import { pageOn, useChosenDate } from "./use-chosen-date.ts";

export function AddReservationPage() {
  const today = useToday();
  const date = useChosenDate();
  const add = useAddReservation();
  const navigate = useNavigate();

  return (
    <Page
      title="Tambah reservasi"
      intro="Untuk yang pesan lewat chat, telepon, atau langsung di kafe."
      parent={{ to: pageOn(date), label: "Reservasi" }}
    >
      <Section title="Data reservasi">
        <ReservationForm
          from={date < today ? today : date}
          submit="Tambah reservasi"
          onSubmit={async (values) => {
            const { id } = await add.mutateAsync(readReservation(values));
            await navigate(`/reservasi/${id}`, { replace: true });
          }}
        />
      </Section>
    </Page>
  );
}
