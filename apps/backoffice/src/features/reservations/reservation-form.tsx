import {
  ApiError,
  type Reservation,
  type ReservationDay,
} from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextAreaField } from "@cerita-kopi/ui/text-area-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { addDays, formatShortDate } from "../../lib/dates.ts";
import type { PreparationField, ReservationField } from "./form-values.ts";
import { formatPhone } from "./messages.ts";
import { PreparationFields } from "./preparation-fields.tsx";
import { daysQuery, optionsQuery } from "./reservations.ts";
import { firstFreeSession, formatSession, sessionValue } from "./sessions.ts";

type FieldName = ReservationField | PreparationField;

/** Eight weeks of sessions to choose from. */
const daysToChoose = 56;

type ReservationFormProps = {
  /** The first date with sessions to choose from. */
  from: string;
  /** Leave it out to add a new one. */
  reservation?: Reservation;
  /** What the button says. */
  submit: string;
  onSubmit: (values: Record<FieldName, string>) => Promise<void>;
};

export function ReservationForm({
  from,
  reservation,
  submit,
  onSubmit,
}: ReservationFormProps) {
  const options = useQuery(optionsQuery);
  const days = useQuery(daysQuery(from, addDays(from, daysToChoose - 1)));

  return (
    <Loaded query={options}>
      {({ bartenders, notice }) => (
        <Loaded query={days}>
          {(all) => (
            <Form<FieldName>
              onSubmit={(values) => pointAtSession(onSubmit(values))}
            >
              <SessionField
                days={all}
                notice={notice}
                reservation={reservation}
              />
              <TextField
                label="Nama"
                name="name"
                defaultValue={reservation?.name}
                maxLength={100}
                autoComplete="off"
                required
              />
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
                label="Alamat"
                name="address"
                hint="Ke sini bartender datang."
                defaultValue={reservation?.address}
                maxLength={300}
                autoComplete="off"
                required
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
                  bartenders={bartenders}
                  fee={reservation.fee}
                />
              )}
              <SubmitButton>{submit}</SubmitButton>
            </Form>
          )}
        </Loaded>
      )}
    </Loaded>
  );
}

type SessionFieldProps = {
  days: ReservationDay[];
  /** Hours between a request and its session, at least. */
  notice: number;
  reservation?: Reservation;
};

/**
 * A new reservation starts with the session that a request from the website
 * would get. One that exists keeps its own, also if that is no longer one of
 * the sessions.
 */
function SessionField({ days, notice, reservation }: SessionFieldProps) {
  const own = reservation && sessionValue(reservation.date, reservation.time);
  const chosen = own ?? firstFreeSession(days, notice);
  // Its own session is taken by itself. A closed day only has that one.
  const choices = days.flatMap(({ date, sessions, closed }) =>
    sessions
      .map(({ time, end, taken }) => {
        const value = sessionValue(date, time);
        const label = describeSession(date, time, end);
        return { value, label, taken: taken && value !== own };
      })
      .filter(({ value }) => !closed || value === own),
  );
  const listed = choices.some(({ value }) => value === own);

  return (
    <SelectField
      label="Sesi"
      name="session"
      hint={
        !reservation && chosen
          ? "Sudah dipilihkan sesi kosong berikutnya, sama seperti untuk permintaan dari website."
          : undefined
      }
      defaultValue={chosen ?? ""}
      required
    >
      {!chosen && <option value="">Pilih sesi</option>}
      {reservation && !listed && (
        <option value={own}>
          {describeSession(reservation.date, reservation.time, reservation.end)}
        </option>
      )}
      {choices.map(({ value, label, taken }) => (
        <option key={value} value={value} disabled={taken}>
          {taken ? `${label} (terisi)` : label}
        </option>
      ))}
    </SelectField>
  );
}

/** "Jum, 25 Des, 19.00–22.00" */
const describeSession = (date: string, time: string, end: string) =>
  `${formatShortDate(date)}, ${formatSession(time, end)}`;

/**
 * The server checks the date and the time, which are one field here, so its
 * messages about them go to that field.
 */
async function pointAtSession(saving: Promise<void>) {
  try {
    await saving;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const { date, time, ...others } = error.fields;
    const session = date ?? time;
    if (!session) throw error;
    const fields = { ...others, session };
    throw new ApiError(error.status, {
      status: error.status,
      detail: error.message,
      fields: Object.entries(fields).map(([name, message]) => ({
        name,
        message,
      })),
    });
  }
}
