import type { Reservation } from "@cerita-kopi/api";
import { Button } from "../../components/button.tsx";
import { Section } from "../../components/page.tsx";
import { statusActions, type Status } from "./status.ts";
import styles from "./status-section.module.css";

type StatusSectionProps = {
  reservation: Reservation;
  busy: boolean;
  onChange: (status: Status) => void;
};

/** Buttons for what can happen next, as the server allows it. */
export function StatusSection({
  reservation,
  busy,
  onChange,
}: StatusSectionProps) {
  const { title, text, look } = describe(reservation);

  return (
    <Section title={title}>
      <p>{text}</p>
      <div className={styles.buttons}>
        {reservation.next.map((status, i) => (
          <Button
            key={status}
            look={i === 0 ? look : "secondary"}
            aria-busy={busy}
            onClick={() => {
              if (!busy) onChange(status);
            }}
          >
            {statusActions[status]}
          </Button>
        ))}
      </div>
    </Section>
  );
}

type Description = {
  title: string;
  text: string;
  /** Of the first button. */
  look: "primary" | "secondary";
};

function describe({ status, editable, name }: Reservation): Description {
  if (status === "waiting") {
    return {
      title: "Tidak jadi?",
      text: `Tolak kalau kafe tidak bisa menerimanya, atau batalkan kalau ${name} yang tidak jadi. Tempatnya langsung kosong untuk orang lain.`,
      look: "secondary",
    };
  }
  if (editable) {
    return {
      title: "Langkah berikutnya",
      text: `Batalkan kalau ${name} tidak jadi, supaya tempatnya kosong untuk orang lain.`,
      look: "primary",
    };
  }
  return {
    title: "Salah pencet?",
    text: "Kembalikan statusnya, lalu pilih yang benar.",
    look: "secondary",
  };
}
