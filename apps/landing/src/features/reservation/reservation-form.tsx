"use client";

import { useRef, useState, type SubmitEvent } from "react";
import button from "@/components/button.module.css";
import { site } from "@/config/site";
import { DatePicker } from "./date-picker";
import { daysOfCalendar, daysOfSchedule, type Day } from "./days";
import { DeliveryChoice } from "./delivery-choice";
import { sendReservation, type Calendar } from "./gateway";
import { RequestSent } from "./request-sent";
import { formatLongDate } from "./schedule";
import { TextField } from "./text-field";
import { TimePicker } from "./time-picker";
import type { Reservation } from "./types";
import { useCalendar } from "./use-calendar";
import { useNow } from "./use-now";
import { chatLink, whatsappLink } from "./whatsapp";
import { WhatsappHandoff } from "./whatsapp-handoff";
import { isWhatsAppNumber } from "./whatsapp-number";
import styles from "./reservation-form.module.css";

// What the form offers when it cannot reach the gateway.
const withoutGateway = site.reservation;

// In the order of the page, so that the first mistake gets the focus.
const fields = [
  "date",
  "time",
  "address",
  "name",
  "whatsapp",
  "story",
] as const;
type Field = (typeof fields)[number];
type Errors = Partial<Record<Field, string>>;

const isField = (name: string): name is Field =>
  (fields as readonly string[]).includes(name);

const empty: Reservation = {
  date: "",
  time: "",
  name: "",
  whatsapp: "",
  delivery: false,
  address: "",
  story: "",
};

const unreachable =
  "Reservasimu tidak bisa terkirim dari sini. Kirim lewat WhatsApp saja, ya, pesannya sudah kami siapkan.";

type Sent =
  | { via: "gateway"; schedule: string; whatsapp: string; replyTime: string }
  | { via: "whatsapp"; schedule: string; link: string };

function describeSchedule(date: string, time: string, delivery: boolean) {
  if (date && time) {
    return `${formatLongDate(date)}, ${time} WIB${delivery ? ", diantar" : ""}`;
  }
  if (date) return "Tinggal pilih jam.";
  if (time) return "Tinggal pilih tanggal.";
  return "Pilih tanggal dan jam dulu ya.";
}

function findErrors(reservation: Reservation, needsNumber: boolean): Errors {
  const { date, time, delivery, address, name, whatsapp, story } = reservation;
  const errors: Errors = {};
  if (!date) errors.date = "Pilih tanggalnya dulu ya.";
  if (!time) errors.time = "Pilih jamnya dulu ya.";
  if (delivery && !address) errors.address = "Tulis alamatnya dulu ya.";
  if (name.length < 2) errors.name = "Nama minimal 2 huruf.";
  if (needsNumber && !whatsapp) {
    errors.whatsapp = "Isi nomor WhatsApp-mu, ya. Kami membalas lewat situ.";
  } else if (needsNumber && !isWhatsAppNumber(whatsapp)) {
    errors.whatsapp = "Cek lagi nomornya, misalnya 0812-3456-7890.";
  }
  if (!story) errors.story = "Cerita sedikit dulu ya, satu kata juga boleh.";
  return errors;
}

type ScheduleHintProps = { days: Day[]; calendar: Calendar | null };

function ScheduleHint({ days, calendar }: ScheduleHintProps) {
  if (days.length > 0 && !days.some((day) => day.status === "open")) {
    return (
      <p className={styles.hint}>
        Belum ada tanggal yang bisa dipilih.{" "}
        <a href={chatLink} target="_blank" rel="noopener">
          Kabari kami lewat WhatsApp
        </a>
        , ya.
      </p>
    );
  }
  if (!calendar) {
    return (
      <p className={styles.hint}>
        Maksimal {withoutGateway.maxPerDay} reservasi per hari. Kalau harinya
        sudah penuh, admin akan mengabari lewat WhatsApp.
      </p>
    );
  }
  return (
    <p className={styles.hint}>
      Maksimal {calendar.places} reservasi per hari.
      {days.some((day) => day.status === "full") &&
        " Tanggal yang abu-abu sudah penuh."}
    </p>
  );
}

type ReservationFormProps = {
  /** The address of the server's gateway, or empty to use WhatsApp only. */
  gateway: string;
};

export function ReservationForm({ gateway }: ReservationFormProps) {
  const now = useNow();
  const { calendar, unavailable, reload } = useCalendar(gateway);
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
  const loading = calendar === null && !unavailable;

  // A choice can expire while the page stays open, so check it on every render.
  let days: Day[] = [];
  if (now !== null && calendar) days = daysOfCalendar(calendar, now);
  else if (now !== null && !loading) {
    days = daysOfSchedule(withoutGateway.times, withoutGateway.daysAhead, now);
  }
  const day = days.find(
    (option) => option.date === draft.date && option.status === "open",
  );
  const times = calendar?.times ?? withoutGateway.times;
  const available = day?.times ?? times;
  const date = day?.date ?? "";
  const time = available.includes(draft.time) ? draft.time : "";
  const delivery = Boolean(calendar?.delivery) && draft.delivery;
  const schedule = describeSchedule(date, time, delivery);

  function update<K extends keyof Reservation>(
    field: K,
    value: Reservation[K],
  ) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  /** Shows the mistakes and moves to the first one. Tells whether there are any. */
  function showMistakes(found: Errors): boolean {
    setErrors(found);
    const first = fields.find((field) => found[field]);
    if (first === undefined) return false;
    form.current
      ?.querySelector<HTMLElement>(`[name="${first}"]:enabled`)
      ?.focus();
    return true;
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const reservation: Reservation = {
      date,
      time,
      name: draft.name.trim(),
      whatsapp: throughGateway ? draft.whatsapp.trim() : "",
      delivery,
      address: delivery ? draft.address.trim() : "",
      story: draft.story.trim(),
    };
    if (showMistakes(findErrors(reservation, throughGateway))) return;

    if (throughGateway) {
      void send(reservation);
      return;
    }
    const link = whatsappLink(reservation);
    window.open(link, "_blank", "noopener");
    setSent({ via: "whatsapp", schedule, link });
  }

  async function send(reservation: Reservation) {
    setSending(true);
    setNotice("");
    const answer = await sendReservation(gateway, reservation);
    setSending(false);

    if (answer.status === "sent") {
      setSent({
        via: "gateway",
        schedule,
        whatsapp: reservation.whatsapp,
        replyTime: calendar?.replyTime ?? "",
      });
    } else if (answer.status === "invalid") {
      // Someone may have taken the last place, or the café changed what it
      // offers, so the calendar is out of date.
      const { date, time, delivery } = answer.fields;
      if (date || time || delivery) reload();

      const found: Errors = {};
      for (const [name, message] of Object.entries(answer.fields)) {
        if (isField(name)) found[name] = message;
      }
      if (!showMistakes(found)) setNotice(answer.detail);
    } else {
      // WhatsApp still works.
      setRefused(true);
      setNotice(answer.status === "busy" ? answer.detail : unreachable);
    }
  }

  if (sent?.via === "gateway") {
    return (
      <RequestSent
        schedule={sent.schedule}
        whatsapp={sent.whatsapp}
        replyTime={sent.replyTime}
      />
    );
  }
  if (sent?.via === "whatsapp") {
    return (
      <WhatsappHandoff
        link={sent.link}
        schedule={sent.schedule}
        onEdit={() => setSent(null)}
      />
    );
  }

  let action = "Lanjut ke WhatsApp";
  if (sending) action = "Mengirim…";
  else if (throughGateway) action = "Kirim reservasi";

  return (
    <form ref={form} className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.column}>
        <DatePicker
          days={days}
          count={withoutGateway.daysAhead}
          selected={date}
          error={errors.date}
          onSelect={(value) => update("date", value)}
        />
        <TimePicker
          label={delivery ? "Jam diantar (WIB)" : "Jam kedatangan (WIB)"}
          times={times}
          openTimes={available}
          selected={time}
          error={errors.time}
          onSelect={(value) => update("time", value)}
        />
        <ScheduleHint days={days} calendar={calendar} />
        {calendar?.delivery && (
          <DeliveryChoice
            delivery={delivery}
            address={draft.address}
            addressError={errors.address}
            onDelivery={(value) => update("delivery", value)}
            onAddress={(value) => update("address", value)}
          />
        )}
      </div>

      <div className={styles.column}>
        <TextField
          name="name"
          label="Nama panggilan"
          hint="Boleh nama samaran kok."
          autoComplete="nickname"
          maxLength={40}
          value={draft.name}
          error={errors.name}
          onChange={(value) => update("name", value)}
        />
        {throughGateway && (
          <TextField
            name="whatsapp"
            type="tel"
            label="Nomor WhatsApp"
            hint="Konfirmasinya kami kirim ke sini."
            autoComplete="tel"
            maxLength={30}
            value={draft.whatsapp}
            error={errors.whatsapp}
            onChange={(value) => update("whatsapp", value)}
          />
        )}
        <TextField
          name="story"
          label="Gimana perasaan kamu hari ini?"
          hint="Satu kata juga boleh, misal: capek. Menumu kami siapkan dari ceritamu."
          rows={4}
          maxLength={500}
          value={draft.story}
          error={errors.story}
          onChange={(value) => update("story", value)}
        />

        <div className={styles.submit}>
          <p className={styles.schedule} aria-live="polite">
            {schedule}
          </p>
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
