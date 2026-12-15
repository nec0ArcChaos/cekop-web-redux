import type {
  Closing,
  ReservationDay,
  ReservationSettings,
} from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
import { answer, refuse, sentTo } from "../../test/server.ts";

const settings: ReservationSettings = {
  schedule: { times: ["10:00", "13:00"], places: 5 },
  messages: {
    visit: "Sampai ketemu, {nama}!",
    delivery: "Totalnya {total}.",
    onTheWay: "",
    declined: "Maaf, {nama}.",
  },
  website: {
    daysAhead: 14,
    delivery: false,
    replyTime: "Kami balas di jam buka.",
  },
};

const christmas: Closing = {
  id: 3,
  from: "2026-12-24",
  to: "2026-12-26",
  reason: "Libur Natal",
  booked: ["2026-12-24", "2026-12-26"],
};

beforeEach(() => {
  // It is Friday morning in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T03:00:00Z") });
  answer("GET /api/reservations/settings", { body: settings });
  answer("GET /api/reservations/closings", { body: [] });
  answer("GET /api/reservations/waiting", { body: [] });
  answer("GET /api/reservations", { body: [] });
  const today: ReservationDay = {
    date: "2026-12-18",
    taken: 0,
    places: 5,
    closed: false,
    reason: "",
  };
  answer("GET /api/reservations/days", { body: [today] });
});

afterEach(() => {
  vi.useRealTimers();
});

async function section(title: string) {
  return within((await heading(title)).closest("section")!);
}

async function replace(field: HTMLElement, text: string) {
  await userEvent.clear(field);
  await userEvent.click(field);
  await userEvent.paste(text);
}

test("changes the times and the number of places", async () => {
  openPage("/reservasi", dika);
  await userEvent.click(
    await screen.findByRole("link", { name: "Pengaturan" }),
  );
  const schedule = await section("Jam dan tempat");
  const times = schedule.getByLabelText<HTMLInputElement>("Jam reservasi");
  const places = schedule.getByLabelText<HTMLInputElement>("Tempat per hari");
  expect([times.value, places.value]).toEqual(["10:00, 13:00", "5"]);

  const message = "“sore” bukan jam.";
  refuse("PUT /api/reservations/settings/schedule", 422, message, [
    { name: "times", message },
  ]);
  await replace(times, "10:00, sore");
  await userEvent.click(schedule.getByRole("button", { name: "Simpan" }));
  await schedule.findByText(message);

  answer("PUT /api/reservations/settings/schedule", { status: 204 });
  await replace(times, "10.00,14:30 , 19:00,");
  await replace(places, "8");
  await userEvent.click(schedule.getByRole("button", { name: "Simpan" }));
  await schedule.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/reservations/settings/schedule")).toEqual({
    times: ["10.00", "14:30", "19:00"],
    places: 8,
  });
});

test("changes what the form on the website offers", async () => {
  openPage("/reservasi/pengaturan", dika);
  const website = await section("Formulir di website");
  const days = website.getByLabelText<HTMLInputElement>(
    "Bisa dipesan untuk berapa hari ke depan",
  );
  const delivery = website.getByLabelText<HTMLInputElement>(
    "Pelanggan bisa minta diantar",
  );
  const reply = website.getByLabelText<HTMLInputElement>("Kapan kami membalas");
  expect([days.value, delivery.checked, reply.value]).toEqual([
    "14",
    false,
    "Kami balas di jam buka.",
  ]);

  const message = "Maksimal 60.";
  refuse("PUT /api/reservations/settings/website", 422, message, [
    { name: "daysAhead", message },
  ]);
  await replace(days, "90");
  await userEvent.click(website.getByRole("button", { name: "Simpan" }));
  await website.findByText(message);

  answer("PUT /api/reservations/settings/website", { status: 204 });
  await replace(days, "30");
  await userEvent.click(delivery);
  await replace(reply, "Kami balas sebelum jam 10.");
  await userEvent.click(website.getByRole("button", { name: "Simpan" }));
  await website.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/reservations/settings/website")).toEqual({
    daysAhead: 30,
    delivery: true,
    replyTime: "Kami balas sebelum jam 10.",
  });
});

test("shows what customers will read while typing", async () => {
  openPage("/reservasi/pengaturan", dika);
  const messages = await section("Pesan WhatsApp");
  messages.getByText("Sampai ketemu, Rina!");
  // The one that is empty has no example.
  expect(messages.getAllByText("Contohnya:")).toHaveLength(3);

  answer("PUT /api/reservations/settings/messages", { status: 204 });
  await replace(
    messages.getByLabelText("Sedang diantar"),
    "{menu} di jalan, {nama}!",
  );
  messages.getByText("kopi susu gula aren di jalan, Rina!");
  await userEvent.click(messages.getByRole("button", { name: "Simpan" }));
  await messages.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/reservations/settings/messages")).toEqual({
    ...settings.messages,
    onTheWay: "{menu} di jalan, {nama}!",
  });
});

test("closes the café for a day", async () => {
  openPage("/reservasi/pengaturan", dika);
  const closings = await section("Hari tutup");
  const from = closings.getByLabelText<HTMLInputElement>("Mulai tanggal");
  const add = closings.getByRole("button", { name: "Tambah hari tutup" });
  await userEvent.click(add);
  await closings.findByText("Wajib diisi.");

  answer("POST /api/reservations/closings", { status: 204 });
  const closing = { ...christmas, to: "2026-12-24", booked: [] };
  answer("GET /api/reservations/closings", { body: [closing] });
  await userEvent.type(from, "2026-12-24");
  await userEvent.type(closings.getByLabelText("Keterangan"), "Libur Natal");
  await userEvent.click(add);
  await closings.findByText("Hari tutup sudah ditambahkan.");
  await closings.findByRole("button", {
    name: "Hapus Kamis, 24 Desember 2026",
  });
  expect(closings.queryByText(/Masih ada reservasi/)).toBeNull();
  expect(from.value).toBe("");
  expect(sentTo("POST /api/reservations/closings")).toEqual({
    from: "2026-12-24",
    to: "2026-12-24",
    reason: "Libur Natal",
  });
});

test("points out who is still coming, and opens the café again", async () => {
  answer("GET /api/reservations/closings", { body: [christmas] });
  openPage("/reservasi/pengaturan", dika);
  const closings = await section("Hari tutup");
  await closings.findByText("Masih ada reservasi", { exact: false });
  closings.getByText("Libur Natal");
  const dates = closings.getAllByRole("link");
  expect(dates.map((date) => date.textContent)).toEqual([
    "Kam, 24 Des",
    "Sab, 26 Des",
  ]);

  const name = "Hapus 24–26 Desember 2026";
  const message = "Hari tutup ini sudah dihapus.";
  refuse("DELETE /api/reservations/closings/3", 404, message);
  await userEvent.click(closings.getByRole("button", { name }));
  await closings.findByText(message);

  answer("DELETE /api/reservations/closings/3", { status: 204 });
  answer("GET /api/reservations/closings", { body: [] });
  await userEvent.click(closings.getByRole("button", { name }));
  await expect.poll(() => closings.queryByRole("button", { name })).toBeNull();
});

test("stays closed for others", async () => {
  openPage("/reservasi", sari);
  await screen.findByRole("link", { name: "Tambah" });
  expect(screen.queryByRole("link", { name: "Pengaturan" })).toBeNull();
});

test("is not for everyone who answers requests", async () => {
  openPage("/reservasi/pengaturan", sari);
  await heading("Kamu belum punya akses ke halaman ini");
});
