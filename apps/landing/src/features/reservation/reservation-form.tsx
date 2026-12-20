"use client";

import { useRef, useState, type SubmitEvent } from "react";
import button from "@/components/button.module.css";
import { site } from "@/config/site";
import { sendReservation } from "./gateway";
import { RequestSent } from "./request-sent";
import { describeDays, describeTimes, type Schedule } from "./schedule";
import { SessionsFull } from "./sessions-full";
import { TextField } from "./text-field";
import type { Reservation } from "./types";
import { useAvailability } from "./use-availability";
import { whatsappLink } from "./whatsapp";
import { WhatsappHandoff } from "./whatsapp-handoff";
import { isWhatsAppNumber } from "./whatsapp-number";
import styles from "./reservation-form.module.css";

// In the order of the page, so that the first mistake gets the focus.
const fields = ["name", "whatsapp", "address", "story"] as const;
type Field = (typeof fields)[number];
type Errors = Partial<Record<Field, string>>;

const isField = (name: string): name is Field =>
  (fields as readonly string[]).includes(name);

const empty: Reservation = { name: "", whatsapp: "", address: "", story: "" };

const unreachable =
  "Reservasimu tidak bisa terkirim dari sini. Kirim lewat WhatsApp saja, ya, pesannya sudah kami siapkan.";

type Sent =
  | { via: "gateway"; whatsapp: string; replyTime: string }
  | { via: "whatsapp"; link: string };

// Everything is needed: the café answers through the number, and the
// bartender goes to the address.
function findErrors(reservation: Reservation): Errors {
  const { name, whatsapp, address, story } = reservation;
  const errors: Errors = {};
  if (!name) errors.name = "Isi namamu dulu ya.";
  if (!whatsapp) {
    errors.whatsapp = "Isi nomor WhatsApp-mu, ya. Kami membalas lewat situ.";
  } else if (!isWhatsAppNumber(whatsapp)) {
    errors.whatsapp = "Cek lagi nomornya, misalnya 0812-3456-7890.";
  }
  if (!address) errors.address = "Tulis alamatnya dulu ya.";
  if (!story) errors.story = "Cerita sedikit dulu ya, satu kata juga boleh.";
  return errors;
}

function Sessions({ schedule }: { schedule: Schedule }) {
  const { weekdays, times, hours } = schedule;
  return (
    <p className={styles.sessions}>
      Sesi ada {describeDays(weekdays)}, {describeTimes(times, hours)} WIB.
      Bartender kami datang ke alamatmu. Jadwalnya kami atur sesuai urutan
      daftar dan kami kabari lewat WhatsApp.
    </p>
  );
}

type ReservationFormProps = {
  /** The address of the server's gateway, or empty to use WhatsApp only. */
  gateway: string;
};

export function ReservationForm({ gateway }: ReservationFormProps) {
  const { availability, unavailable } = useAvailability(gateway);
  const [draft, setDraft] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  // Shown above the button: why the request goes through WhatsApp after all,
  // or a mistake that is not about one field.
  const [notice, setNotice] = useState("");
  const [refused, setRefused] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const throughGateway = !unavailable && !refused;

  function update(field: Field, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  /** Shows the mistakes and moves to the first one. Tells whether there are any. */
  function showMistakes(found: Errors): boolean {
    setErrors(found);
    const first = fields.find((field) => found[field]);
    if (first === undefined) return false;
    form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return true;
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const reservation: Reservation = {
      name: draft.name.trim(),
      whatsapp: draft.whatsapp.trim(),
      address: draft.address.trim(),
      story: draft.story.trim(),
    };
    if (showMistakes(findErrors(reservation))) return;

    if (throughGateway) {
      void send(reservation);
      return;
    }
    const link = whatsappLink(reservation);
    window.open(link, "_blank", "noopener");
    setSent({ via: "whatsapp", link });
  }

  async function send(reservation: Reservation) {
    setSending(true);
    setNotice("");
    const answer = await sendReservation(gateway, reservation);
    setSending(false);

    if (answer.status === "sent") {
      setSent({
        via: "gateway",
        whatsapp: reservation.whatsapp,
        replyTime: availability?.replyTime ?? "",
      });
    } else if (answer.status === "invalid") {
      const found: Errors = {};
      for (const [name, message] of Object.entries(answer.fields)) {
        if (isField(name)) found[name] = message;
      }
      // Such as that the last session was taken meanwhile.
      if (!showMistakes(found)) setNotice(answer.detail);
    } else {
      // WhatsApp still works.
      setRefused(true);
      setNotice(answer.status === "busy" ? answer.detail : unreachable);
    }
  }

  if (sent?.via === "gateway") {
    return <RequestSent whatsapp={sent.whatsapp} replyTime={sent.replyTime} />;
  }
  if (sent?.via === "whatsapp") {
    return <WhatsappHandoff link={sent.link} onEdit={() => setSent(null)} />;
  }
  if (availability?.open === false) return <SessionsFull />;

  let action = "Lanjut ke WhatsApp";
  if (sending) action = "Mengirim…";
  else if (throughGateway) action = "Kirim reservasi";

  return (
    <form ref={form} className={styles.form} onSubmit={handleSubmit} noValidate>
      {/* Until the gateway answers, and without it, as in site.ts. */}
      <Sessions schedule={availability ?? site.reservation} />

      <div className={styles.column}>
        <TextField
          name="name"
          label="Nama"
          autoComplete="name"
          maxLength={40}
          required
          value={draft.name}
          error={errors.name}
          onChange={(value) => update("name", value)}
        />
        <TextField
          name="whatsapp"
          type="tel"
          label="Nomor WhatsApp"
          hint="Jadwal sesimu kami kirim ke sini."
          autoComplete="tel"
          maxLength={30}
          required
          value={draft.whatsapp}
          error={errors.whatsapp}
          onChange={(value) => update("whatsapp", value)}
        />
        <TextField
          name="address"
          label="Alamat"
          hint="Ke sini bartender kami datang. Tulis patokannya juga, ya."
          autoComplete="street-address"
          rows={3}
          maxLength={300}
          required
          value={draft.address}
          error={errors.address}
          onChange={(value) => update("address", value)}
        />
      </div>

      <div className={styles.column}>
        <TextField
          name="story"
          label="Gimana perasaan kamu hari ini?"
          hint="Satu kata juga boleh, misal: capek. Menumu kami siapkan dari ceritamu."
          rows={4}
          maxLength={500}
          required
          value={draft.story}
          error={errors.story}
          onChange={(value) => update("story", value)}
        />

        <div className={styles.submit}>
          {notice && (
            <p className={styles.notice} role="alert">
              {notice}
            </p>
          )}
          <button
            className={button.primary}
            type="submit"
            aria-disabled={sending || undefined}
          >
            {action}
          </button>
        </div>
      </div>
    </form>
  );
}
