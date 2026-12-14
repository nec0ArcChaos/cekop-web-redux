import type { Closing } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ActionButton } from "../../components/action-button.tsx";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Loaded } from "../../components/loaded.tsx";
import { Section } from "../../components/page.tsx";
import { TextField } from "../../components/text-field.tsx";
import { formatPeriod, formatShortDate } from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";
import { pageOn } from "../reservations/use-chosen-date.ts";
import {
  closingsQuery,
  useAddClosing,
  useDeleteClosing,
} from "./reservation-settings.ts";
import styles from "./closings-section.module.css";

export function ClosingsSection() {
  const closings = useQuery(closingsQuery);

  return (
    <Section
      title="Hari tutup"
      intro="Di hari tutup, reservasi baru tidak bisa masuk."
    >
      <Loaded query={closings}>
        {(all) =>
          all.length > 0 && (
            <ul className={styles.list}>
              {all.map((closing) => (
                <ClosingRow key={closing.id} closing={closing} />
              ))}
            </ul>
          )
        }
      </Loaded>
      <AddClosing />
    </Section>
  );
}

function ClosingRow({ closing }: { closing: Closing }) {
  const { id, from, to, reason, booked } = closing;
  const remove = useDeleteClosing(id);

  return (
    <li className={styles.closing}>
      <div>
        <p className={styles.period}>{formatPeriod(from, to)}</p>
        {reason && <p className={styles.note}>{reason}</p>}
      </div>
      <ActionButton action={remove} onClick={() => remove.mutate()}>
        Hapus <span className="visually-hidden">{formatPeriod(from, to)}</span>
      </ActionButton>
      {booked.length > 0 && (
        <div className={styles.booked}>
          <p>
            Masih ada reservasi di tanggal ini. Pindahkan atau batalkan, lalu
            kabari pelanggannya.
          </p>
          <ul>
            {booked.map((date) => (
              <li key={date}>
                <Link to={pageOn(date)}>{formatShortDate(date)}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

function AddClosing() {
  const today = useToday();
  const add = useAddClosing();

  return (
    <Form<"from" | "to" | "reason">
      onSubmit={async ({ from, to, reason }, form) => {
        await add.mutateAsync({ from, to: to || from, reason });
        form.reset();
        return "Hari tutup sudah ditambahkan.";
      }}
    >
      <TextField
        label="Mulai tanggal"
        name="from"
        type="date"
        min={today}
        required
      />
      <TextField
        label="Sampai tanggal"
        name="to"
        type="date"
        hint="Kosongkan kalau cuma tutup satu hari."
        min={today}
      />
      <TextField
        label="Keterangan"
        name="reason"
        hint="Cuma dilihat karyawan, misalnya Libur Lebaran. Boleh kosong."
        maxLength={100}
        autoComplete="off"
      />
      <SubmitButton>Tambah hari tutup</SubmitButton>
    </Form>
  );
}
