import type {
  Closing,
  ReservationDay,
  ReservationSettings,
} from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
import { answer, refuse, sentTo } from "@cerita-kopi/ui/test/server.ts";

const settings: ReservationSettings = {
  schedule: {
    weekdays: [5, 6],
    times: ["19:00", "23:00"],
    hours: 3,
    notice: 24,
    daysAhead: 14,
  },
  messages: {
    confirmed: "Sampai ketemu, {nama}!",
    onTheWay: "",
    declined: "Maaf, {nama}.",
  },
  website: { replyTime: "Kami balas di jam buka." },
  price: { fee: 50_000 },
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
  answer("GET /api/bartenders", { body: [] });
  answer("GET /api/reservations/waiting", { body: [] });
  answer("GET /api/reservations", { body: [] });
  const today: ReservationDay = {
    date: "2026-12-18",
    sessions: [],
    taken: 0,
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

test("changes when there are sessions", async () => {
  openPage("/reservasi", dika);
  await userEvent.click(
    await screen.findByRole("link", { name: "Pengaturan" }),
  );
  const schedule = await section("Jadwal sesi");
  const day = (name: string) =>
    schedule.getByRole<HTMLInputElement>("checkbox", { name });
  const field = (label: string) =>
    schedule.getByLabelText<HTMLInputElement>(label);
  const times = field("Jam mulai");
  const hours = field("Lama satu sesi");
  const notice = field("Jeda sebelum sesi");
  const daysAhead = field("Sampai berapa hari ke depan");
  const ticked = ["Senin", "Kamis", "Jumat", "Sabtu", "Minggu"].map(
    (name) => day(name).checked,
  );
  expect(ticked).toEqual([false, false, true, true, false]);
  expect([times, hours, notice, daysAhead].map(({ value }) => value)).toEqual([
    "19.00, 23.00",
    "3",
    "24",
    "14",
  ]);

  const message = "Pilih paling sedikit satu hari.";
  refuse("PUT /api/reservations/settings/schedule", 422, message, [
    { name: "weekdays", message },
  ]);
  await userEvent.click(day("Jumat"));
  await userEvent.click(day("Sabtu"));
  await userEvent.click(schedule.getByRole("button", { name: "Simpan" }));
  await schedule.findByText(message);
  expect(day("Senin").getAttribute("aria-invalid")).toBe("true");

  answer("PUT /api/reservations/settings/schedule", { status: 204 });
  await userEvent.click(day("Sabtu"));
  await userEvent.click(day("Minggu"));
  await replace(times, "10.00,14:30 , 19:00,");
  await replace(hours, "2");
  await replace(notice, "48");
  await replace(daysAhead, "21");
  await userEvent.click(schedule.getByRole("button", { name: "Simpan" }));
  await schedule.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/reservations/settings/schedule")).toEqual({
    weekdays: [6, 0],
    times: ["10.00", "14:30", "19:00"],
    hours: 2,
    notice: 48,
    daysAhead: 21,
  });
});

test("changes what the form on the website says", async () => {
  openPage("/reservasi/pengaturan", dika);
  const website = await section("Formulir di website");
  const reply = website.getByLabelText<HTMLInputElement>("Kapan kami membalas");
  expect(reply.value).toBe("Kami balas di jam buka.");

  await userEvent.clear(reply);
  await userEvent.click(website.getByRole("button", { name: "Simpan" }));
  await website.findByText("Wajib diisi.");

  answer("PUT /api/reservations/settings/website", { status: 204 });
  await replace(reply, "Kami balas sebelum jam 10.");
  await userEvent.click(website.getByRole("button", { name: "Simpan" }));
  await website.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/reservations/settings/website")).toEqual({
    replyTime: "Kami balas sebelum jam 10.",
  });
});

test("shows what customers will read while typing", async () => {
  openPage("/reservasi/pengaturan", dika);
  const messages = await section("Pesan WhatsApp");
  messages.getByText("Sampai ketemu, Rina!");
  // The one that is empty has no example.
  expect(messages.getAllByText("Contohnya:")).toHaveLength(2);

  answer("PUT /api/reservations/settings/messages", { status: 204 });
  await replace(
    messages.getByLabelText("Bartender berangkat"),
    "Ke {alamat}, jam {jam}, {nama}!",
  );
  messages.getByText("Ke Jl. Kenanga 5, Bandung, jam 19.00–22.00, Rina!");
  await userEvent.click(messages.getByRole("button", { name: "Simpan" }));
  await messages.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/reservations/settings/messages")).toEqual({
    ...settings.messages,
    onTheWay: "Ke {alamat}, jam {jam}, {nama}!",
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

test("keeps the names of the bartenders", async () => {
  answer("GET /api/bartenders", {
    body: [
      { id: 2, name: "Sari", active: true },
      { id: 9, name: "Tono", active: false },
    ],
  });
  openPage("/reservasi/pengaturan", dika);
  const bartenders = await section("Bartender");
  const rows = await bartenders.findAllByRole("listitem");
  expect(rows.map((row) => row.firstElementChild!.textContent)).toEqual([
    "Sari",
    "TonoSudah tidak bekerja di kafe",
  ]);

  answer("POST /api/bartenders", { status: 201 });
  await userEvent.type(bartenders.getByLabelText("Nama bartender"), "Bayu");
  await userEvent.click(
    bartenders.getByRole("button", { name: "Tambah bartender" }),
  );
  await bartenders.findByText("Bayu sudah ditambahkan.");
  expect(sentTo("POST /api/bartenders")).toEqual({ name: "Bayu" });

  answer("PUT /api/bartenders/2", { status: 204 });
  answer("PUT /api/bartenders/9", { status: 204 });
  await userEvent.click(
    bartenders.getByRole("button", { name: "Nonaktifkan Sari" }),
  );
  await vi.waitFor(() =>
    expect(sentTo("PUT /api/bartenders/2")).toEqual({
      name: "Sari",
      active: false,
    }),
  );
  await userEvent.click(
    bartenders.getByRole("button", { name: "Aktifkan lagi Tono" }),
  );

  await userEvent.click(
    bartenders.getByRole("button", { name: "Ganti nama Sari" }),
  );
  const window = within(
    await screen.findByRole("dialog", { name: "Ganti nama Sari" }),
  );
  await replace(window.getByLabelText("Nama"), "Sari Dewi");
  await userEvent.click(window.getByRole("button", { name: "Simpan" }));
  await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(sentTo("PUT /api/bartenders/2")).toEqual({
    name: "Sari Dewi",
    active: true,
  });
  expect(sentTo("PUT /api/bartenders/9")).toEqual({
    name: "Tono",
    active: true,
  });
});

test("lets only owners change the reservation fee", async () => {
  openPage("/reservasi/pengaturan", dika);
  const price = await section("Biaya reservasi");
  const fee = price.getByLabelText<HTMLInputElement>("Biaya reservasi");
  expect(fee.value).toBe("50000");

  answer("PUT /api/reservations/settings/price", { status: 204 });
  await replace(fee, "60.000");
  await userEvent.click(price.getByRole("button", { name: "Simpan" }));
  await price.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/reservations/settings/price")).toEqual({
    fee: 60_000,
  });
});

test("shows the fee to others who change the settings", async () => {
  openPage("/reservasi/pengaturan", {
    ...sari,
    permissions: ["reservations", "reservation_settings"],
  });
  const price = await section("Biaya reservasi");
  expect(price.queryByRole("textbox")).toBeNull();
  const text = price.getByText(/^Sekarang /).textContent;
  expect(text.replace(/\s/g, " ")).toBe(
    "Sekarang Rp 50.000. Hanya owner yang bisa mengubahnya.",
  );
});
