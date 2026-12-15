import type {
  Reservation,
  ReservationDay,
  ReservationOptions,
} from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { heading, openPage, sari } from "../../test/app.tsx";
import { answer, refuse, requestCount, sentTo } from "../../test/server.ts";
import { playChime } from "./chime.ts";

vi.mock("./chime.ts");

const rina: Reservation = {
  id: 7,
  version: 1,
  status: "waiting",
  next: ["declined", "cancelled"],
  editable: true,
  date: "2026-12-19",
  time: "13:00",
  name: "Rina",
  delivery: false,
  whatsapp: "6281234567890",
  address: "",
  story: "Capek kuliah.",
  menu: "",
  total: 0,
  erased: false,
};

const confirmed: Reservation = {
  ...rina,
  version: 2,
  status: "confirmed",
  next: ["done", "no_show", "cancelled"],
  bartenderId: 2,
  bartender: "Sari",
  menu: "kopi susu gula aren",
};

const delivery: Reservation = {
  ...confirmed,
  next: ["on_the_way", "done", "cancelled"],
  delivery: true,
  address: "Jl. Melati No. 8",
  total: 25_000,
};

const options: ReservationOptions = {
  times: ["10:00", "13:00"],
  bartenders: [
    { id: 2, name: "Sari", role: "Bartender" },
    { id: 5, name: "Bayu", role: "Admin" },
  ],
  messages: {
    visit: "Sampai ketemu, {nama}!",
    delivery: "Kami antar, {nama}.",
    onTheWay: "Sudah di jalan, {nama}.",
    declined: "",
  },
};

/** Two weeks from the date, with one reservation on every day. */
function daysFrom(
  from: string,
  special: Record<string, Partial<ReservationDay>> = {},
): ReservationDay[] {
  return Array.from({ length: 14 }, (_, i) => {
    const moment = new Date(from);
    moment.setUTCDate(moment.getUTCDate() + i);
    const date = moment.toISOString().slice(0, 10);
    const day = { date, taken: 1, places: 5, closed: false, reason: "" };
    return { ...day, ...special[date] };
  });
}

const openWindow = vi.spyOn(window, "open").mockReturnValue(null);

/** Where WhatsApp was opened last, with the message that is ready to send. */
function openedChat() {
  const [url, target] = openWindow.mock.lastCall!;
  expect(target).toBe("_blank");
  const { pathname, searchParams } = new URL(String(url));
  return { number: pathname.slice(1), message: searchParams.get("text") };
}

beforeEach(() => {
  // It is Friday morning in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T03:00:00Z") });
  answer("GET /api/reservations/options", { body: options });
  answer("GET /api/reservations/waiting", { body: [] });
  answer("GET /api/reservations/days", { body: daysFrom("2026-12-18") });
  answer("GET /api/reservations", { body: [] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const button = (name: string) => screen.findByRole("button", { name });
const link = (name: string | RegExp) => screen.findByRole("link", { name });
// The menu of the app is called that as well.
const menuField = () => screen.getByRole("textbox", { name: "Menu" });

async function rowsUnder(title: string) {
  const section = (await heading(title)).closest("section")!;
  const rows = await within(section).findAllByRole("listitem");
  return rows.map((row) => row.textContent);
}

test("shows what needs an answer, and who comes on a date", async () => {
  answer("GET /api/reservations/waiting", { body: [rina] });
  answer("GET /api/reservations/days?from=2026-12-18&to=2026-12-31", {
    body: daysFrom("2026-12-18", { "2026-12-19": { taken: 5 } }),
  });
  answer("GET /api/reservations?date=2026-12-19", {
    body: [{ ...delivery, time: "10:00", name: "Bayu" }, rina],
  });
  openPage("/reservasi", sari);

  expect(await rowsUnder("Menunggu konfirmasi")).toEqual([
    "Rina“Capek kuliah.”Sab, 19 Des, 13:00",
  ]);
  await heading("Hari ini, Jumat, 18 Desember 2026");
  await screen.findByText("Belum ada reservasi.");

  const full = await link("Sabtu, 19 Desember 2026, 5 dari 5 tempat terisi");
  expect(within(full).getByText("Penuh")).toBeTruthy();
  await userEvent.click(full);
  await screen.findByText("10:00 Bayu");
  expect(await rowsUnder("Sabtu, 19 Desember 2026")).toEqual([
    "10:00 BayuDiantarkopi susu gula aren, bartender SariDikonfirmasi",
    "13:00 Rina“Capek kuliah.”Menunggu",
  ]);
});

test("shows when the café is closed, and who is still coming then", async () => {
  const holiday = { closed: true, reason: "Libur Natal" };
  answer("GET /api/reservations/days", {
    body: daysFrom("2026-12-18", {
      "2026-12-24": { ...holiday, taken: 2 },
      "2026-12-25": { ...holiday, taken: 0 },
      "2026-12-26": { closed: true, taken: 0 },
    }),
  });
  openPage("/reservasi?tanggal=2026-12-24", sari);

  const label = async (date: string) =>
    (await link(date)).lastElementChild!.textContent;
  const eve =
    "Kamis, 24 Desember 2026, Tutup (Libur Natal), 2 dari 5 tempat terisi";
  expect(await label(eve)).toBe("24Tutup2/5");
  expect(await label("Jumat, 25 Desember 2026, Tutup (Libur Natal)")).toBe(
    "25Tutup",
  );
  expect(await label("Sabtu, 26 Desember 2026, Tutup")).toBe("26Tutup");
  await heading("Kamis, 24 Desember 2026");
  await screen.findByText("Tutup (Libur Natal), 2 dari 5 tempat terisi");
});

test("goes to other weeks", async () => {
  answer("GET /api/reservations/days?from=2026-12-04&to=2026-12-17", {
    body: daysFrom("2026-12-04"),
  });
  openPage("/reservasi?tanggal=2026-12-17", sari);
  await heading("Kamis, 17 Desember 2026");
  await link("Jumat, 4 Desember 2026, 1 dari 5 tempat terisi");

  await userEvent.click(await link("Dua minggu berikutnya"));
  await heading("Kamis, 31 Desember 2026");
  await link("Jumat, 18 Desember 2026, 1 dari 5 tempat terisi");
});

test("adds a reservation on the chosen date", async () => {
  openPage("/reservasi?tanggal=2026-12-19", sari);
  await userEvent.click(await link("Tambah"));
  const add = await button("Tambah reservasi");
  await userEvent.click(add);
  // The date is there already.
  expect(screen.getAllByText("Wajib diisi.")).toHaveLength(2);

  await userEvent.selectOptions(screen.getByLabelText("Jam"), "13:00");
  await userEvent.type(screen.getByLabelText("Nama"), "Rina");
  expect(screen.queryByLabelText("Alamat")).toBeNull();
  await userEvent.selectOptions(
    screen.getByLabelText("Datang atau diantar"),
    "Diantar",
  );
  await userEvent.type(screen.getByLabelText("Alamat"), "Jl. Melati No. 8");

  const message = "Cek lagi nomornya, misalnya 0812-3456-7890.";
  refuse("POST /api/reservations", 422, message, [
    { name: "whatsapp", message },
  ]);
  const whatsapp = screen.getByLabelText("Nomor WhatsApp");
  await userEvent.type(whatsapp, "0812");
  await userEvent.click(add);
  await screen.findByText(message);

  answer("POST /api/reservations", { status: 201, body: rina });
  answer("GET /api/reservations/7", { body: rina });
  await userEvent.type(whatsapp, "34567890");
  await userEvent.type(screen.getByLabelText("Cerita"), "Capek kuliah.");
  await userEvent.click(add);
  await heading("Rina");
  expect(sentTo("POST /api/reservations")).toEqual({
    date: "2026-12-19",
    time: "13:00",
    name: "Rina",
    delivery: true,
    address: "Jl. Melati No. 8",
    whatsapp: "081234567890",
    story: "Capek kuliah.",
  });
});

test("does not suggest a date that has passed", async () => {
  openPage("/reservasi/baru?tanggal=2026-12-01", sari);
  const date = await screen.findByLabelText<HTMLInputElement>("Tanggal");
  expect(date.value).toBe("2026-12-18");
});

test("confirms with a bartender and a menu, and opens WhatsApp", async () => {
  answer("GET /api/reservations/7", { body: rina });
  openPage("/reservasi/7", sari);
  const confirm = await button("Konfirmasi");
  // Details that a visit does not have are left out.
  expect(screen.getByText("WhatsApp")).toBeTruthy();
  expect(screen.queryByText("Alamat")).toBeNull();

  await userEvent.click(confirm);
  expect(screen.getAllByText("Wajib diisi.")).toHaveLength(2);

  answer("PUT /api/reservations/7/confirmation", { body: confirmed });
  answer("GET /api/reservations/7", { body: confirmed });
  await userEvent.selectOptions(
    screen.getByLabelText("Bartender"),
    "Sari (Bartender)",
  );
  await userEvent.type(menuField(), "kopi susu gula aren");
  await userEvent.click(confirm);

  await screen.findByText("Status sekarang: Dikonfirmasi.");
  expect(sentTo("PUT /api/reservations/7/confirmation")).toEqual({
    version: 1,
    bartenderId: 2,
    menu: "kopi susu gula aren",
    total: 0,
  });
  expect(openedChat()).toEqual({
    number: "6281234567890",
    message: "Sampai ketemu, Rina!",
  });
  expect(screen.queryByRole("button", { name: "Konfirmasi" })).toBeNull();
  expect(await button("Tidak datang")).toBeTruthy();
});

test("asks for the price of a delivery", async () => {
  answer("GET /api/reservations/7", { body: { ...rina, delivery: true } });
  openPage("/reservasi/7", sari);

  await userEvent.selectOptions(await screen.findByLabelText("Bartender"), "5");
  await userEvent.type(menuField(), "wedang jahe");
  await userEvent.type(screen.getByLabelText("Total harga"), "Rp 25.000");
  answer("PUT /api/reservations/7/confirmation", { body: delivery });
  answer("GET /api/reservations/7", { body: delivery });
  await userEvent.click(await button("Konfirmasi"));
  await screen.findByText("Status sekarang: Dikonfirmasi.");
  expect(sentTo("PUT /api/reservations/7/confirmation")).toEqual({
    version: 1,
    bartenderId: 5,
    menu: "wedang jahe",
    total: 25_000,
  });
});

test("says so if someone else was first", async () => {
  const message = "Reservasi ini baru saja diubah orang lain.";
  answer("GET /api/reservations/7", { body: rina });
  openPage("/reservasi/7", sari);
  await userEvent.selectOptions(await screen.findByLabelText("Bartender"), "5");
  await userEvent.type(menuField(), "es kopi pandan");

  refuse("PUT /api/reservations/7/confirmation", 409, message);
  answer("GET /api/reservations/7", { body: confirmed });
  await userEvent.click(await button("Konfirmasi"));

  // The form is gone now, but not what it had to say.
  await screen.findByText("kopi susu gula aren");
  expect(screen.queryByRole("textbox", { name: "Menu" })).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(message);
  expect(openWindow).not.toHaveBeenCalled();
});

test("tells the customer that a delivery is coming, but not if it is not", async () => {
  const onTheWay: Reservation = {
    ...delivery,
    version: 3,
    status: "on_the_way",
    next: ["done", "cancelled", "confirmed"],
  };
  answer("GET /api/reservations/7", { body: delivery });
  openPage("/reservasi/7", sari);

  const leave = await button("Sedang diantar");
  answer("PUT /api/reservations/7/status", { body: onTheWay });
  answer("GET /api/reservations/7", { body: onTheWay });
  await userEvent.click(leave);
  const back = await button("Kembalikan ke Dikonfirmasi");
  expect(openedChat().message).toBe("Sudah di jalan, Rina.");
  expect(sentTo("PUT /api/reservations/7/status")).toEqual({
    version: 2,
    status: "on_the_way",
  });

  answer("PUT /api/reservations/7/status", { body: delivery });
  answer("GET /api/reservations/7", { body: delivery });
  await userEvent.click(back);
  await screen.findByText("Status sekarang: Dikonfirmasi.");
  expect(openWindow).toHaveBeenCalledTimes(1);
});

test("does not open WhatsApp without a number", async () => {
  const unknown = { ...delivery, whatsapp: "" };
  const onTheWay: Reservation = { ...unknown, status: "on_the_way" };
  answer("GET /api/reservations/7", { body: unknown });
  openPage("/reservasi/7", sari);

  const leave = await button("Sedang diantar");
  answer("PUT /api/reservations/7/status", { body: onTheWay });
  answer("GET /api/reservations/7", { body: onTheWay });
  await userEvent.click(leave);
  await screen.findByText("Sudah di jalan, Rina.");
  await screen.findByText(/Nomor WhatsApp-nya tidak dicatat/);
  expect(openWindow).not.toHaveBeenCalled();
});

test("does not open WhatsApp without a message", async () => {
  const declined: Reservation = {
    ...rina,
    version: 2,
    status: "declined",
    next: ["waiting"],
    editable: false,
  };
  answer("GET /api/reservations/7", { body: rina });
  openPage("/reservasi/7", sari);

  const decline = await button("Tolak");
  answer("PUT /api/reservations/7/status", { body: declined });
  answer("GET /api/reservations/7", { body: declined });
  await userEvent.click(decline);
  await screen.findByText("Status sekarang: Ditolak.");
  expect(openWindow).not.toHaveBeenCalled();
  expect(screen.queryByText(/Pesan untuk/)).toBeNull();
  expect(screen.queryByRole("link", { name: "Ubah" })).toBeNull();

  const message = "Tanggal ini sudah penuh.";
  refuse("PUT /api/reservations/7/status", 422, message);
  await userEvent.click(await button("Kembalikan ke Menunggu"));
  expect((await screen.findByRole("alert")).textContent).toBe(message);
});

test("saves changes to what was on the screen", async () => {
  answer("GET /api/reservations/7", { body: { ...confirmed, time: "09:00" } });
  openPage("/reservasi/7/ubah", sari);
  // A time that is no longer offered can stay.
  const time = await screen.findByLabelText<HTMLSelectElement>("Jam");
  expect([...time.options].map(({ text }) => text)).toEqual([
    "09:00",
    "10:00",
    "13:00",
  ]);

  // Someone else changes it meanwhile, and the page loads that.
  const route = "GET /api/reservations/7";
  const before = requestCount(route);
  answer(route, { body: { ...confirmed, version: 3, name: "Rani" } });
  window.dispatchEvent(new Event("visibilitychange"));
  await vi.waitFor(() => expect(requestCount(route)).toBe(before + 1));

  const message = "Reservasi ini baru saja diubah orang lain.";
  refuse("PUT /api/reservations/7", 409, message);
  const menu = menuField();
  await userEvent.clear(menu);
  await userEvent.type(menu, "matcha latte");
  await userEvent.click(await button("Simpan"));
  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(sentTo("PUT /api/reservations/7")).toEqual({
    version: 2,
    date: "2026-12-19",
    time: "09:00",
    name: "Rina",
    delivery: false,
    address: "",
    whatsapp: "+62 812-3456-7890",
    story: "Capek kuliah.",
    preparation: { bartenderId: 2, menu: "matcha latte", total: 0 },
  });
});

test("keeps a bartender who has left", async () => {
  const left = { ...confirmed, bartenderId: 9, bartender: "Tono" };
  answer("GET /api/reservations/7", { body: left });
  openPage("/reservasi/7/ubah", sari);
  const field = await screen.findByLabelText<HTMLSelectElement>("Bartender");
  expect(field.selectedOptions[0].text).toBe("Tono");
});

test.each([
  [undefined, "Pelanggan, lewat website"],
  ["Bayu", "Bayu"],
])("says who wrote it down: %s", async (addedBy, shown) => {
  answer("GET /api/reservations/7", { body: { ...rina, addedBy } });
  openPage("/reservasi/7", sari);
  const name = await screen.findByText("Dicatat oleh");
  expect(name.nextElementSibling?.textContent).toBe(shown);
});

test("explains why an old reservation has no story", async () => {
  const old = { ...confirmed, whatsapp: "", story: "", erased: true };
  answer("GET /api/reservations/7", { body: old });
  openPage("/reservasi/7", sari);
  await screen.findByText(/dihapus 30 hari setelah kunjungan/);
  expect(screen.queryByText(/Pesan untuk/)).toBeNull();
});

test.each([
  ["99", "GET /api/reservations/99", 404],
  ["baruu", "GET /api/reservations/NaN", 422],
])("says so if there is no reservation %s", async (id, route, status) => {
  refuse(route, status, "");
  openPage(`/reservasi/${id}`, sari);
  await heading("Reservasi tidak ditemukan");
});

test("shows new requests by itself, with a number and a sound", async () => {
  const news = { waiting: 1, newest: 6, version: 10 };
  answer("GET /api/reservations/news", { body: news });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  openPage("/reservasi", sari);
  await link(/Reservasi 1 menunggu/);
  await screen.findByText("Belum ada reservasi.");
  expect(playChime).not.toHaveBeenCalled();

  answer("GET /api/reservations/waiting", { body: [rina] });
  answer("GET /api/reservations/news", {
    body: { waiting: 2, newest: 7, version: 11 },
  });
  await vi.advanceTimersByTimeAsync(15_000);
  await link(/Reservasi 2 menunggu/);
  await heading("Menunggu konfirmasi");
  expect(playChime).toHaveBeenCalledTimes(1);

  // One that someone else answers needs no sound.
  answer("GET /api/reservations/waiting", { body: [] });
  answer("GET /api/reservations/news", {
    body: { waiting: 0, newest: 0, version: 12 },
  });
  await vi.advanceTimersByTimeAsync(15_000);
  await link("Reservasi");
  expect(screen.queryByText("Menunggu konfirmasi")).toBeNull();
  expect(playChime).toHaveBeenCalledTimes(1);
});
