"use client";

import { useState, type SubmitEvent } from "react";
import button from "@/components/button.module.css";
import { site } from "@/config/site";
import { DatePicker } from "./date-picker";
import { bookableDates, formatLongDate, openTimes } from "./schedule";
import { TimePicker } from "./time-picker";
import type { Reservation } from "./types";
import { useNow } from "./use-now";
import { whatsappLink } from "./whatsapp";
import { WhatsappHandoff } from "./whatsapp-handoff";
import styles from "./reservation-form.module.css";

const { times, daysAhead, maxPerDay } = site.reservation;
const requiredFields = ["date", "time", "name"] as const;

type Errors = Partial<Record<(typeof requiredFields)[number], string>>;

function describeSchedule(date: string, time: string): string {
  if (date && time) return `${formatLongDate(date)}, ${time} WIB`;
  if (date) return "Tinggal pilih jam.";
  if (time) return "Tinggal pilih tanggal.";
  return "Pilih tanggal dan jam dulu ya.";
}

function findErrors({ date, time, name }: Reservation): Errors {
  const errors: Errors = {};
  if (!date) errors.date = "Pilih tanggalnya dulu ya.";
  if (!time) errors.time = "Pilih jamnya dulu ya.";
  if (name.length < 2) errors.name = "Nama minimal 2 huruf.";
  return errors;
}

export function ReservationForm() {
  const now = useNow();
  const [draft, setDraft] = useState({
    date: "",
    time: "",
    name: "",
    note: "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [sentLink, setSentLink] = useState<string | null>(null);

  // A choice can expire while the page stays open, so check it on every render.
  const dates = now === null ? [] : bookableDates(times, daysAhead, now);
  const date = dates.includes(draft.date) ? draft.date : "";
  const available = date && now ? openTimes(times, date, now) : times;
  const time = available.includes(draft.time) ? draft.time : "";
  const schedule = describeSchedule(date, time);

  function update(field: keyof Reservation, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const reservation: Reservation = {
      date,
      time,
      name: draft.name.trim(),
      note: draft.note.trim(),
    };

    const found = findErrors(reservation);
    setErrors(found);
    const firstInvalid = requiredFields.find((field) => found[field]);
    if (firstInvalid) {
      event.currentTarget
        .querySelector<HTMLInputElement>(`[name="${firstInvalid}"]:enabled`)
        ?.focus();
      return;
    }

    const link = whatsappLink(reservation);
    window.open(link, "_blank", "noopener");
    setSentLink(link);
  }

  if (sentLink) {
    return (
      <WhatsappHandoff
        link={sentLink}
        schedule={schedule}
        onEdit={() => setSentLink(null)}
      />
    );
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.column}>
        <DatePicker
          dates={dates}
          count={daysAhead}
          selected={date}
          error={errors.date}
          onSelect={(value) => update("date", value)}
        />
        <TimePicker
          times={times}
          openTimes={available}
          selected={time}
          error={errors.time}
          onSelect={(value) => update("time", value)}
        />
        <p className={styles.hint}>
          Maksimal {maxPerDay} reservasi per hari. Kalau harinya sudah penuh,
          admin akan mengabari lewat WhatsApp.
        </p>
      </div>

      <div className={styles.column}>
        <div>
          <label className={styles.label} htmlFor="name">
            Nama panggilan
          </label>
          <p className={styles.hint} id="name-hint">
            Boleh nama samaran kok.
          </p>
          <input
            className={styles.input}
            id="name"
            name="name"
            autoComplete="nickname"
            maxLength={40}
            value={draft.name}
            onChange={(event) => update("name", event.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={
              errors.name ? "name-hint name-error" : "name-hint"
            }
          />
          {errors.name && (
            <p className={styles.error} id="name-error">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label className={styles.label} htmlFor="note">
            Catatan (opsional)
          </label>
          <p className={styles.hint} id="note-hint">
            Misal: lagi capek kuliah.
          </p>
          <textarea
            className={styles.input}
            id="note"
            name="note"
            rows={2}
            maxLength={120}
            value={draft.note}
            onChange={(event) => update("note", event.target.value)}
            aria-describedby="note-hint"
          />
        </div>

        <div className={styles.submit}>
          <p className={styles.schedule} aria-live="polite">
            {schedule}
          </p>
          <button className={button.primary} type="submit">
            Lanjut ke WhatsApp
          </button>
        </div>
      </div>
    </form>
  );
}
