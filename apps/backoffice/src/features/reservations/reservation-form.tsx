import type { Reservation } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Loaded } from "../../components/loaded.tsx";
import { SelectField } from "../../components/select-field.tsx";
import { TextAreaField } from "../../components/text-area-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useToday } from "../../lib/use-today.ts";
import type { PreparationField, ReservationField } from "./form-values.ts";
import { formatPhone } from "./messages.ts";
import { PreparationFields } from "./preparation-fields.tsx";
import { optionsQuery } from "./reservations.ts";

type FieldName = ReservationField | PreparationField;

type ReservationFormProps = {
  /** The date to start with. */
  date: string;
  /** Leave it out to add a new one. */
  reservation?: Reservation;
  /** What the button says. */
  submit: string;
  onSubmit: (values: Record<FieldName, string>) => Promise<void>;
};

export function ReservationForm({
  date,
  reservation,
  submit,
  onSubmit,
}: ReservationFormProps) {
  const today = useToday();
  const options = useQuery(optionsQuery);
  const [delivery, setDelivery] = useState(reservation?.delivery ?? false);

  return (
    <Loaded query={options}>
      {({ times, bartenders }) => (
        <Form<FieldName> onSubmit={onSubmit}>
          <TextField
            label="Tanggal"
            name="date"
            type="date"
            defaultValue={date}
            min={date < today ? date : today}
            required
          />
          <SelectField
            label="Jam"
            name="time"
            defaultValue={reservation?.time ?? ""}
            required
          >
            {!reservation && <option value="">Pilih jam</option>}
            {reservation && !times.includes(reservation.time) && (
              <option>{reservation.time}</option>
            )}
            {times.map((time) => (
              <option key={time}>{time}</option>
            ))}
          </SelectField>
          <TextField
            label="Nama"
            name="name"
            hint="Nama samaran juga boleh."
            defaultValue={reservation?.name}
            maxLength={100}
            autoComplete="off"
            required
          />
          <SelectField
            label="Datang atau diantar"
            name="way"
            defaultValue={delivery ? "delivery" : "visit"}
            onChange={(event) =>
              setDelivery(event.currentTarget.value === "delivery")
            }
          >
            <option value="visit">Datang ke kafe</option>
            <option value="delivery">Diantar</option>
          </SelectField>
          {delivery && (
            <TextAreaField
              label="Alamat"
              name="address"
              defaultValue={reservation?.address}
              maxLength={300}
              autoComplete="off"
              required
            />
          )}
          <TextField
            label="Nomor WhatsApp"
            name="whatsapp"
            type="tel"
            hint="Untuk mengirim konfirmasi. Kosongkan kalau tidak ada."
            defaultValue={formatPhone(reservation?.whatsapp ?? "")}
            maxLength={30}
            autoComplete="off"
          />
          <TextAreaField
            label="Cerita"
            name="story"
            hint="Gimana perasaannya hari ini? Menunya dipilih dari sini."
            defaultValue={reservation?.story}
            maxLength={2000}
          />
          {reservation && reservation.status !== "waiting" && (
            <PreparationFields
              reservation={reservation}
              delivery={delivery}
              bartenders={bartenders}
            />
          )}
          <SubmitButton>{submit}</SubmitButton>
        </Form>
      )}
    </Loaded>
  );
}
