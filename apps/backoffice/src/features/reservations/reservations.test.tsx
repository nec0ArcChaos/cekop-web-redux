import type {
  Category,
  Reservation,
  ReservationDay,
  ReservationOptions,
} from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { addDays } from "../../lib/dates.ts";
import { heading, openPage, sari } from "../../test/app.tsx";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";
import { playChime } from "./chime.ts";

vi.mock("./chime.ts");

const rina: Reservation = {
  id: 7,
  version: 1,
  status: "waiting",
  next: ["declined", "cancelled"],
  editable: true,
  date: "2026-12-19",
  time: "19:00",
  end: "22:00",
  name: "Rina",
  whatsapp: "6281234567890",
  address: "Jl. Melati No. 8",
  story: "Capek kuliah.",
  menu: "",
  total: 0,
  erased: false,
};

const confirmed: Reservation = {
  ...rina,
  version: 2,
  status: "confirmed",
  next: ["on_the_way", "done", "no_show", "cancelled"],
  bartenderId: 2,
  bartender: "Sari",
  menu: "kopi susu gula aren",
};

const options: ReservationOptions = {
  bartenders: [
    { id: 2, name: "Sari", role: "Bartender" },
    { id: 5, name: "Bayu", role: "Admin" },
  ],
  notice: 24,
  messages: {
    confirmed: "Sampai ketemu {tanggal}, jam {jam}, {nama}!",
    onTheWay: "Bartender kami berangkat, {nama}.",
    declined: "",
  },
};

const menu: Category[] = [
  {
    id: 1,
    name: "Kopi",
    products: [
      {
        id: 3,
        version: 1,
        name: "Latte",
        active: true,
        variants: [
          {
            id: 31,
            code: "M-0031",
            name: "Panas",
            price: 20_000,
            soldOut: false,
          },
          {
            id: 32,
            code: "M-0032",
            name: "Dingin",
            price: 22_000,
            soldOut: true,
          },
        ],
      },
      {
        id: 4,
        version: 1,
        name: "Mocha",
        active: false,
        variants: [
          { id: 41, code: "M-0041", name: "", price: 25_000, soldOut: false },
        ],
      },
    ],
  },
  {
    id: 3,
    name: "Makanan",
    products: [
      {
        id: 8,
        version: 1,
        name: "Roti bakar",
        active: true,
        variants: [
          { id: 81, code: "M-0081", name: "", price: 15_000, soldOut: false },
        ],
      },
    ],
  },
];

/** The two sessions of Friday and Saturday, with the ones that are taken. */
function sessions(...taken: string[]) {
  return [
    { time: "19:00", end: "22:00", taken: taken.includes("19:00") },
    { time: "23:00", end: "02:00", taken: taken.includes("23:00") },
  ];
}

/** Days from a date, which have sessions on Friday and Saturday. */
function daysFrom(
  from: string,
  count = 14,
  special: Record<string, Partial<ReservationDay>> = {},
): ReservationDay[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(from, i);
    const weekend = [5, 6].includes(new Date(date).getUTCDay());
    const day = { date, taken: 0, closed: false, reason: "" };
    return { ...day, sessions: weekend ? sessions() : [], ...special[date] };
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
  answer("GET /api/menu", { body: menu });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const button = (name: string) => screen.findByRole("button", { name });
const link = (name: string | RegExp) => screen.findByRole("link", { name });
const menuField = () => screen.getByRole("button", { name: /^Menu: / });
const menuWindow = () => screen.findByRole("dialog", { name: "Pilih menu" });

/** Ticks or unticks these in the window, and closes it. */
async function chooseMenu(...names: RegExp[]) {
  await userEvent.click(menuField());
  const choices = within(await menuWindow());
  for (const name of names) {
    await userEvent.click(await choices.findByRole("checkbox", { name }));
  }
  await userEvent.click(choices.getByRole("button", { name: "Pakai" }));
}
const sessionField = () => screen.findByLabelText<HTMLSelectElement>("Sesi");

async function rowsUnder(title: string) {
  const section = (await heading(title)).closest("section")!;
  const rows = await within(section).findAllByRole("listitem");
  return rows.map((row) => row.textContent);
}

/** What a day in the calendar shows, below its number. */
async function labelOf(day: string) {
  return (await link(day)).lastElementChild!.textContent;
}

test("shows what needs an answer, and who comes on a date", async () => {
  answer("GET /api/reservations/waiting", { body: [rina] });
  answer("GET /api/reservations/days?from=2026-12-18&to=2026-12-31", {
    body: daysFrom("2026-12-18", 14, {
      "2026-12-19": { sessions: sessions("19:00", "23:00"), taken: 2 },
    }),
  });
  const bayu = { ...confirmed, id: 8, name: "Bayu", address: "Jl. Kenanga 5" };
  answer("GET /api/reservations?date=2026-12-19", {
    body: [rina, { ...bayu, time: "23:00", end: "02:00" }],
  });
  openPage("/reservasi", sari);

  expect(await rowsUnder("Menunggu konfirmasi")).toEqual([
    "RinaJl. Melati No. 8“Capek kuliah.”Sab, 19 Des, 19.00–22.00",
  ]);
  await heading("Hari ini, Jumat, 18 Desember 2026");
  await screen.findByText("0 dari 2 sesi terisi");
  await screen.findByText("Belum ada reservasi.");
  // A day without sessions shows only its number.
  expect(await labelOf("Minggu, 20 Desember 2026, Tidak ada sesi")).toBe("20");

  const full = await link("Sabtu, 19 Desember 2026, 2 dari 2 sesi terisi");
  expect(within(full).getByText("Penuh")).toBeTruthy();
  await userEvent.click(full);
  await screen.findByText("19.00–22.00 Rina");
  expect(await rowsUnder("Sabtu, 19 Desember 2026")).toEqual([
    "19.00–22.00 RinaJl. Melati No. 8“Capek kuliah.”Menunggu",
    "23.00–02.00 BayuJl. Kenanga 5kopi susu gula aren, bartender SariDikonfirmasi",
  ]);
});

test("shows when the café is closed, and who is still coming then", async () => {
  const holiday = { closed: true, reason: "Libur Natal" };
  answer("GET /api/reservations/days", {
    body: daysFrom("2026-12-18", 14, {
      // From before the sessions, on days that have none.
      "2026-12-23": { taken: 1 },
      "2026-12-24": { ...holiday, taken: 1 },
      "2026-12-25": { ...holiday, sessions: sessions("19:00"), taken: 1 },
      "2026-12-26": { closed: true },
    }),
  });
  openPage("/reservasi?tanggal=2026-12-25", sari);

  expect(await labelOf("Rabu, 23 Desember 2026, 1 reservasi")).toBe("23Ada");
  expect(
    await labelOf("Kamis, 24 Desember 2026, Tutup (Libur Natal), 1 reservasi"),
  ).toBe("24TutupAda");
  const christmas =
    "Jumat, 25 Desember 2026, Tutup (Libur Natal), 1 dari 2 sesi terisi";
  expect(await labelOf(christmas)).toBe("25Tutup1/2");
  expect(await labelOf("Sabtu, 26 Desember 2026, Tutup")).toBe("26Tutup");
  await heading("Jumat, 25 Desember 2026");
  await screen.findByText("Tutup (Libur Natal), 1 dari 2 sesi terisi");
});

test("goes to other weeks", async () => {
  answer("GET /api/reservations/days?from=2026-12-04&to=2026-12-17", {
    body: daysFrom("2026-12-04"),
  });
  openPage("/reservasi?tanggal=2026-12-17", sari);
  await heading("Kamis, 17 Desember 2026");
  await link("Jumat, 4 Desember 2026, 0 dari 2 sesi terisi");

  await userEvent.click(await link("Dua minggu berikutnya"));
  await heading("Kamis, 31 Desember 2026");
  await link("Jumat, 18 Desember 2026, 0 dari 2 sesi terisi");
});

test("adds a reservation in the session that a request would get", async () => {
  answer("GET /api/reservations/days", {
    body: daysFrom("2026-12-18", 14, {
      "2026-12-19": { sessions: sessions("19:00"), taken: 1 },
    }),
  });
  openPage("/reservasi", sari);
  await userEvent.click(await link("Tambah"));
  const add = await button("Tambah reservasi");

  // Friday is less than a day away, and Saturday evening is taken.
  const session = await sessionField();
  expect(session.selectedOptions[0].text).toBe("Sab, 19 Des, 23.00–02.00");
  expect(
    [...session.options]
      .slice(0, 4)
      .map(({ text, disabled }) => (disabled ? `${text}, disabled` : text)),
  ).toEqual([
    "Jum, 18 Des, 19.00–22.00",
    "Jum, 18 Des, 23.00–02.00",
    "Sab, 19 Des, 19.00–22.00 (terisi), disabled",
    "Sab, 19 Des, 23.00–02.00",
  ]);
  await userEvent.click(add);
  expect(screen.getAllByText("Wajib diisi.")).toHaveLength(2);

  await userEvent.type(screen.getByLabelText("Nama"), "Rina");
  await userEvent.type(screen.getByLabelText("Alamat"), "Jl. Melati No. 8");
  const wrong = "Cek lagi nomornya, misalnya 0812-3456-7890.";
  refuse("POST /api/reservations", 422, wrong, [
    { name: "whatsapp", message: wrong },
  ]);
  const whatsapp = screen.getByLabelText("Nomor WhatsApp");
  await userEvent.type(whatsapp, "0812");
  await userEvent.click(add);
  await screen.findByText(wrong);

  // Someone else took the session meanwhile.
  const taken = "Sesi ini sudah terisi. Pilih sesi lain, ya.";
  refuse("POST /api/reservations", 422, taken, [
    { name: "time", message: taken },
  ]);
  await userEvent.type(whatsapp, "34567890");
  await userEvent.click(add);
  await screen.findByText(taken);
  expect(session.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(session);

  answer("POST /api/reservations", { status: 201, body: rina });
  answer("GET /api/reservations/7", { body: rina });
  await userEvent.selectOptions(session, "2026-12-25 19:00");
  await userEvent.type(screen.getByLabelText("Cerita"), "Capek kuliah.");
  await userEvent.click(add);
  await heading("Rina");
  expect(sentTo("POST /api/reservations")).toEqual({
    date: "2026-12-25",
    time: "19:00",
    name: "Rina",
    address: "Jl. Melati No. 8",
    whatsapp: "081234567890",
    story: "Capek kuliah.",
  });
});

test.each([
  ["2026-12-26", "2026-12-26 19:00"],
  // A date that has passed is not offered.
  ["2026-12-01", "2026-12-19 19:00"],
])("suggests a session from %s on", async (date, suggested) => {
  answer("GET /api/reservations/days?from=2026-12-26&to=2027-02-19", {
    body: daysFrom("2026-12-26", 56),
  });
  openPage(`/reservasi/baru?tanggal=${date}`, sari);
  expect((await sessionField()).value).toBe(suggested);
});

test("asks for a session when every one is taken", async () => {
  const taken = sessions("19:00", "23:00");
  answer("GET /api/reservations/days", {
    body: daysFrom("2026-12-18").map((day) =>
      day.sessions.length > 0 ? { ...day, sessions: taken, taken: 2 } : day,
    ),
  });
  openPage("/reservasi/baru", sari);
  const session = await sessionField();
  expect(session.value).toBe("");
  expect(session.options[0].text).toBe("Pilih sesi");
});

test("confirms with a bartender and a menu, and opens WhatsApp", async () => {
  answer("GET /api/reservations/7", { body: rina });
  openPage("/reservasi/7", sari);
  const confirm = await button("Konfirmasi");
  screen.getByText("Sabtu, 19 Desember 2026, 19.00–22.00");
  const address = screen.getByText("Alamat").nextElementSibling;
  expect(address?.textContent).toBe("Jl. Melati No. 8");

  await userEvent.click(confirm);
  expect(screen.getAllByText("Wajib diisi.")).toHaveLength(2);

  answer("PUT /api/reservations/7/confirmation", { body: confirmed });
  answer("GET /api/reservations/7", { body: confirmed });
  await userEvent.selectOptions(
    screen.getByLabelText("Bartender"),
    "Sari (Bartender)",
  );
  await chooseMenu(/Latte, Panas/, /Roti bakar/);
  expect(menuField().textContent).toBe("Latte, Panas + Roti bakar");
  expect(screen.queryByText("Wajib diisi.")).toBeNull();
  await userEvent.click(confirm);

  await screen.findByText("Status sekarang: Dikonfirmasi.");
  expect(sentTo("PUT /api/reservations/7/confirmation")).toEqual({
    version: 1,
    bartenderId: 2,
    menu: "Latte, Panas + Roti bakar",
  });
  expect(openedChat()).toEqual({
    number: "6281234567890",
    message: "Sampai ketemu Sabtu, 19 Desember 2026, jam 19.00–22.00, Rina!",
  });
  expect(screen.queryByRole("button", { name: "Konfirmasi" })).toBeNull();
  expect(await button("Tidak bisa ditemui")).toBeTruthy();
});

test("searches the menu, and only keeps a choice that is used", async () => {
  answer("GET /api/reservations/7", { body: rina });
  openPage("/reservasi/7", sari);
  await userEvent.click(await button("Konfirmasi"));
  await userEvent.selectOptions(screen.getByLabelText("Bartender"), "2");
  await userEvent.click(await button("Konfirmasi"));
  // The first field that is not right gets the focus.
  expect(document.activeElement).toBe(menuField());

  await userEvent.click(menuField());
  const choices = within(await menuWindow());
  const listed = () =>
    choices
      .queryAllByRole("checkbox")
      .map((box) => box.closest("label")!.textContent);
  await choices.findByText("Makanan");
  // Mocha is no longer sold.
  expect(listed()).toEqual([
    expect.stringMatching(/^Latte, Panas .*20\.000$/),
    expect.stringMatching(/^Latte, Dingin Habis.*22\.000$/),
    expect.stringMatching(/^Roti bakar .*15\.000$/),
  ]);

  const search = choices.getByRole("searchbox", { name: "Cari menu" });
  expect(document.activeElement).toBe(search);
  // Enter must not send the form behind the window.
  await userEvent.type(search, "dingin LATTE{Enter}");
  expect(listed()).toEqual([expect.stringMatching(/^Latte, Dingin/)]);
  expect(sentTo("PUT /api/reservations/7/confirmation")).toBeUndefined();
  await userEvent.click(choices.getByRole("checkbox"));
  await userEvent.clear(search);
  await userEvent.type(search, "teh");
  choices.getByText("Tidak ada menu yang cocok dengan pencarian ini.");
  // What was ticked is still there, although the search hides it.
  choices.getByText("Latte, Dingin");

  await userEvent.click(choices.getByRole("button", { name: "Tutup" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(menuField().textContent).toBe("Pilih menu");
});

test("says so if someone else was first", async () => {
  const message = "Reservasi ini baru saja diubah orang lain.";
  answer("GET /api/reservations/7", { body: rina });
  openPage("/reservasi/7", sari);
  await userEvent.selectOptions(await screen.findByLabelText("Bartender"), "5");
  await chooseMenu(/Roti bakar/);

  refuse("PUT /api/reservations/7/confirmation", 409, message);
  answer("GET /api/reservations/7", { body: confirmed });
  await userEvent.click(await button("Konfirmasi"));

  // The form is gone now, but not what it had to say.
  await screen.findByText("kopi susu gula aren");
  expect(screen.queryByRole("button", { name: /^Menu: / })).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe(message);
  expect(openWindow).not.toHaveBeenCalled();
});

test("tells the customer that the bartender is coming, but not if it is not", async () => {
  const onTheWay: Reservation = {
    ...confirmed,
    version: 3,
    status: "on_the_way",
    next: ["done", "no_show", "cancelled", "confirmed"],
  };
  answer("GET /api/reservations/7", { body: confirmed });
  openPage("/reservasi/7", sari);

  const leave = await button("Bartender berangkat");
  answer("PUT /api/reservations/7/status", { body: onTheWay });
  answer("GET /api/reservations/7", { body: onTheWay });
  await userEvent.click(leave);
  const back = await button("Kembalikan ke Dikonfirmasi");
  expect(openedChat().message).toBe("Bartender kami berangkat, Rina.");
  expect(sentTo("PUT /api/reservations/7/status")).toEqual({
    version: 2,
    status: "on_the_way",
  });

  answer("PUT /api/reservations/7/status", { body: confirmed });
  answer("GET /api/reservations/7", { body: confirmed });
  await userEvent.click(back);
  await screen.findByText("Status sekarang: Dikonfirmasi.");
  expect(openWindow).toHaveBeenCalledTimes(1);
});

test("does not open WhatsApp without a number", async () => {
  const unknown = { ...confirmed, whatsapp: "" };
  const onTheWay: Reservation = { ...unknown, status: "on_the_way" };
  answer("GET /api/reservations/7", { body: unknown });
  openPage("/reservasi/7", sari);

  const leave = await button("Bartender berangkat");
  answer("PUT /api/reservations/7/status", { body: onTheWay });
  answer("GET /api/reservations/7", { body: onTheWay });
  await userEvent.click(leave);
  await screen.findByText("Bartender kami berangkat, Rina.");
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

  const message = "Sesi ini sudah terisi. Pilih sesi lain, ya.";
  refuse("PUT /api/reservations/7/status", 422, message);
  await userEvent.click(await button("Kembalikan ke Menunggu"));
  expect((await screen.findByRole("alert")).textContent).toBe(message);
});

test("saves changes to what was on the screen", async () => {
  const before = { ...confirmed, time: "13:00", end: "16:00" };
  answer("GET /api/reservations/7", { body: before });
  openPage("/reservasi/7/ubah", sari);
  // A time from before the sessions can stay.
  const session = await sessionField();
  expect(session.value).toBe("2026-12-19 13:00");
  expect([...session.options].slice(0, 3).map(({ text }) => text)).toEqual([
    "Sab, 19 Des, 13.00–16.00",
    "Jum, 18 Des, 19.00–22.00",
    "Jum, 18 Des, 23.00–02.00",
  ]);

  // Someone else changes it meanwhile, and the page loads that.
  const route = "GET /api/reservations/7";
  const count = requestCount(route);
  answer(route, { body: { ...before, version: 3, name: "Rani" } });
  window.dispatchEvent(new Event("visibilitychange"));
  await vi.waitFor(() => expect(requestCount(route)).toBe(count + 1));

  const message = "Reservasi ini baru saja diubah orang lain.";
  refuse("PUT /api/reservations/7", 409, message);
  // What was written down before the window can be taken out.
  await chooseMenu(/kopi susu gula aren/, /Latte, Dingin/);
  await userEvent.click(await button("Simpan"));
  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(sentTo("PUT /api/reservations/7")).toEqual({
    version: 2,
    date: "2026-12-19",
    time: "13:00",
    name: "Rina",
    address: "Jl. Melati No. 8",
    whatsapp: "+62 812-3456-7890",
    story: "Capek kuliah.",
    preparation: { bartenderId: 2, menu: "Latte, Dingin" },
  });
});

test("keeps its own session, which only looks taken", async () => {
  answer("GET /api/reservations/days", {
    body: daysFrom("2026-12-18", 14, {
      "2026-12-19": { sessions: sessions("19:00"), taken: 1 },
    }),
  });
  answer("GET /api/reservations/7", { body: confirmed });
  openPage("/reservasi/7/ubah", sari);
  const session = await sessionField();
  expect(session.value).toBe("2026-12-19 19:00");
  expect(session.selectedOptions[0].disabled).toBe(false);
  expect(session.options).toHaveLength(8);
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
  const old = { ...confirmed, whatsapp: "", address: "", story: "" };
  answer("GET /api/reservations/7", { body: { ...old, erased: true } });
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
