import type { ReservationSchedule } from "@cerita-kopi/api";
import { CheckboxGroup } from "../../components/checkbox-group.tsx";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Section } from "../../components/page.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useEditSchedule } from "./reservation-settings.ts";

/** The server counts from Sunday, which is 0. Weeks here start on Monday. */
const weekdays = [
  { value: "1", label: "Senin" },
  { value: "2", label: "Selasa" },
  { value: "3", label: "Rabu" },
  { value: "4", label: "Kamis" },
  { value: "5", label: "Jumat" },
  { value: "6", label: "Sabtu" },
  { value: "0", label: "Minggu" },
];

type Field = "weekdays" | "times" | "hours" | "notice" | "daysAhead";

export function ScheduleSection({
  schedule,
}: {
  schedule: ReservationSchedule;
}) {
  const edit = useEditSchedule();

  return (
    <Section
      title="Jadwal sesi"
      intro="Satu sesi untuk satu reservasi. Permintaan dari website dapat sesi kosong berikutnya, sesuai urutan daftar. Reservasi yang sudah ada tidak ikut berubah."
    >
      <Form<Field>
        onSubmit={async ({ times, hours, notice, daysAhead }, form) => {
          await edit.mutateAsync({
            weekdays: new FormData(form).getAll("weekdays").map(Number),
            times: times.split(/[\s,;]+/).filter(Boolean),
            hours: Number(hours),
            notice: Number(notice),
            daysAhead: Number(daysAhead),
          });
          return "Perubahan sudah disimpan.";
        }}
      >
        <CheckboxGroup
          label="Hari sesi"
          name="weekdays"
          options={weekdays}
          defaultValue={schedule.weekdays.map(String)}
          inline
        />
        <TextField
          label="Jam mulai"
          name="times"
          hint="Pisahkan dengan koma, misalnya 19.00, 23.00."
          defaultValue={schedule.times
            .map((time) => time.replace(":", "."))
            .join(", ")}
          maxLength={300}
          autoComplete="off"
          required
        />
        <TextField
          label="Lama satu sesi"
          name="hours"
          type="number"
          hint="Dalam jam. Sesi di hari yang sama tidak boleh bertabrakan."
          defaultValue={schedule.hours}
          min={1}
          max={12}
          required
        />
        <TextField
          label="Jeda sebelum sesi"
          name="notice"
          type="number"
          hint="Dalam jam. Permintaan dari website hanya dapat sesi yang mulai paling cepat sekian jam lagi. Kamu sendiri tetap bisa memilih sesi yang lebih dekat."
          defaultValue={schedule.notice}
          min={0}
          max={336}
          required
        />
        <TextField
          label="Sampai berapa hari ke depan"
          name="daysAhead"
          type="number"
          hint="Dihitung dari hari ini. Kalau semua sesinya sudah terisi, formulir di website bilang penuh."
          defaultValue={schedule.daysAhead}
          min={1}
          max={60}
          required
        />
        <SubmitButton>Simpan</SubmitButton>
      </Form>
    </Section>
  );
}
