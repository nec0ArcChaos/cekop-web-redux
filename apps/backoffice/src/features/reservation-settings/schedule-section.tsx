import type { ReservationSchedule } from "@cerita-kopi/api";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Section } from "../../components/page.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useEditSchedule } from "./reservation-settings.ts";

export function ScheduleSection({
  schedule: { times, places },
}: {
  schedule: ReservationSchedule;
}) {
  const edit = useEditSchedule();

  return (
    <Section
      title="Jam dan tempat"
      intro="Reservasi yang sudah ada tidak ikut berubah."
    >
      <Form<"times" | "places">
        onSubmit={async ({ times, places }) => {
          await edit.mutateAsync({
            times: times.split(/[\s,;]+/).filter(Boolean),
            places: Number(places),
          });
          return "Perubahan sudah disimpan.";
        }}
      >
        <TextField
          label="Jam reservasi"
          name="times"
          hint="Pisahkan dengan koma, misalnya 10:00, 13:00."
          defaultValue={times.join(", ")}
          maxLength={300}
          autoComplete="off"
          required
        />
        <TextField
          label="Tempat per hari"
          name="places"
          type="number"
          hint="Reservasi yang ditolak atau dibatalkan tidak dihitung."
          defaultValue={places}
          min={1}
          required
        />
        <SubmitButton>Simpan</SubmitButton>
      </Form>
    </Section>
  );
}
