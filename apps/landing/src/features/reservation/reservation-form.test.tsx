// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import type { Calendar } from "./gateway";
import { ReservationForm } from "./reservation-form";

const gateway = "https://gateway.test";
const times = ["10:00", "13:00", "16:00", "19:00"];

const calendar: Calendar = {
  days: [
    { date: "2026-12-18", status: "open", times: ["13:00", "16:00", "19:00"] },
    { date: "2026-12-19", status: "full", times: [] },
    { date: "2026-12-20", status: "closed", times: [] },
    { date: "2026-12-21", status: "open", times },
  ],
  times,
  places: 5,
  delivery: false,
  replyTime: "Kami balas di jam buka.",
};

type Answer = { status: number; body?: unknown } | "offline";

const answers = new Map<string, Answer>();
const requests: { route: string; body: unknown }[] = [];

/** Sets what the gateway answers, for example to "POST /reservations". */
function answer(route: string, response: Answer) {
  answers.set(route, response);
}

function refuse(route: string, status: number, detail: string, field?: string) {
  const fields = field ? [{ name: field, message: detail }] : undefined;
  answer(route, { status, body: { status, detail, fields } });
}

const sentRequests = () =>
  requests.filter(({ route }) => route === "POST /reservations");

beforeEach(() => {
  // It is Friday at noon in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T05:00:00Z") });
  answers.clear();
  requests.length = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const route = `${init.method ?? "GET"} ${new URL(url).pathname}`;
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ route, body });
    const response = answers.get(route);
    if (!response || response === "offline") {
      throw new TypeError("Failed to fetch");
    }
    const text =
      response.body === undefined ? null : JSON.stringify(response.body);
    return new Response(text, { status: response.status });
  });
  vi.spyOn(window, "open").mockReturnValue(null);
  answer("GET /reservations/calendar", { status: 200, body: calendar });
});

type Filled = { date?: string; time?: string; whatsapp?: string };

async function fillIn({
  date = "Jumat, 18 Desember 2026",
  time = "13:00",
  whatsapp = "0812-3456-7890",
}: Filled = {}) {
  await userEvent.click(await screen.findByRole("radio", { name: date }));
  await userEvent.click(screen.getByRole("radio", { name: time }));
  await userEvent.type(screen.getByLabelText("Nama panggilan"), "Rina");
  if (whatsapp) {
    await userEvent.type(screen.getByLabelText("Nomor WhatsApp"), whatsapp);
  }
  await userEvent.type(
    screen.getByLabelText("Gimana perasaan kamu hari ini?"),
    "Lagi capek kuliah.",
  );
}

const send = () =>
  userEvent.click(screen.getByRole("button", { name: "Kirim reservasi" }));

const radio = (name: string) =>
  screen.getByRole<HTMLInputElement>("radio", { name });

function openedMessage(): string {
  const [link] = vi.mocked(window.open).mock.calls[0];
  return new URL(String(link)).searchParams.get("text") ?? "";
}

test("sends the request to the café", async () => {
  answer("POST /reservations", { status: 201 });
  render(<ReservationForm gateway={gateway} />);
  await fillIn();
  await send();

  await screen.findByRole("heading", { name: "Reservasimu sudah kami terima" });
  screen.getByText("Jumat, 18 Desember 2026, 13:00 WIB");
  screen.getByText(
    "Konfirmasinya kami kirim lewat WhatsApp ke 0812-3456-7890. Kami balas di jam buka.",
  );
  expect(sentRequests()).toEqual([
    {
      route: "POST /reservations",
      body: {
        date: "2026-12-18",
        time: "13:00",
        name: "Rina",
        whatsapp: "0812-3456-7890",
        story: "Lagi capek kuliah.",
      },
    },
  ]);
  expect(window.open).not.toHaveBeenCalled();
});

test("shows which days are full or closed", async () => {
  render(<ReservationForm gateway={gateway} />);
  await screen.findByRole("radio", { name: "Jumat, 18 Desember 2026" });
  expect(radio("Jumat, 18 Desember 2026").disabled).toBe(false);
  const full = radio("Sabtu, 19 Desember 2026, reservasi penuh");
  expect(full.disabled).toBe(true);
  expect(radio("Minggu, 20 Desember 2026, tutup").disabled).toBe(true);
  screen.getByText("Tutup");
  screen.getByText(
    "Maksimal 5 reservasi per hari. Tanggal yang abu-abu sudah penuh.",
  );

  // Phones have no hover, so a tap shows the bubble.
  const day = full.closest("label")!;
  await userEvent.click(day);
  expect(day.hasAttribute("data-tapped")).toBe(true);
  expect(day.textContent).toContain("Reservasi Penuh!");
});

test("checks the number before it uses up a request", async () => {
  render(<ReservationForm gateway={gateway} />);
  await fillIn({ whatsapp: "0812" });
  await send();

  screen.getByText("Cek lagi nomornya, misalnya 0812-3456-7890.");
  expect(document.activeElement).toBe(screen.getByLabelText("Nomor WhatsApp"));
  expect(sentRequests()).toEqual([]);
});

test("points at what the café refused", async () => {
  const message =
    "Nomor ini sudah punya reservasi di tanggal itu. Kalau mau mengubahnya, kabari kami lewat WhatsApp.";
  refuse("POST /reservations", 422, message, "whatsapp");
  render(<ReservationForm gateway={gateway} />);
  await fillIn();
  await send();

  await screen.findByText(message);
  expect(document.activeElement).toBe(screen.getByLabelText("Nomor WhatsApp"));
});

test("a day that filled up meanwhile turns grey", async () => {
  render(<ReservationForm gateway={gateway} />);
  await fillIn();
  // Someone else took the last place.
  const [today, ...later] = calendar.days;
  const full = { ...today, status: "full", times: [] };
  answer("GET /reservations/calendar", {
    status: 200,
    body: { ...calendar, days: [full, ...later] },
  });
  refuse("POST /reservations", 422, "Tanggal ini sudah penuh.", "date");
  await send();

  await screen.findByRole("radio", {
    name: "Jumat, 18 Desember 2026, reservasi penuh",
  });
  screen.getByText("Tanggal ini sudah penuh.");
  screen.getByText("Tinggal pilih tanggal.");
});

test("a mistake about no field is shown above the button", async () => {
  answer("GET /reservations/calendar", {
    status: 200,
    body: { ...calendar, delivery: true },
  });
  refuse(
    "POST /reservations",
    422,
    "Untuk sekarang kami belum bisa mengantar.",
    "delivery",
  );
  render(<ReservationForm gateway={gateway} />);
  await userEvent.click(await screen.findByRole("radio", { name: "Diantar" }));
  await userEvent.type(
    await screen.findByLabelText("Alamat pengantaran"),
    "Jl. Mawar 3",
  );
  await fillIn();
  answer("GET /reservations/calendar", { status: 200, body: calendar });
  await send();

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Untuk sekarang kami belum bisa mengantar.",
  );
  // The calendar no longer offers it.
  await screen.findByRole("group", { name: "Jam kedatangan (WIB)" });
  expect(screen.queryByRole("radio", { name: "Diantar" })).toBeNull();
});

test("takes a delivery when the café offers one", async () => {
  answer("GET /reservations/calendar", {
    status: 200,
    body: { ...calendar, delivery: true },
  });
  answer("POST /reservations", { status: 201 });
  render(<ReservationForm gateway={gateway} />);
  await userEvent.click(await screen.findByRole("radio", { name: "Diantar" }));
  screen.getByRole("group", { name: "Jam diantar (WIB)" });
  await fillIn();
  await send();

  screen.getByText("Tulis alamatnya dulu ya.");
  const address = screen.getByLabelText("Alamat pengantaran");
  expect(document.activeElement).toBe(address);
  await userEvent.type(address, "Jl. Mawar 3, Bandung");
  await send();

  await screen.findByText("Jumat, 18 Desember 2026, 13:00 WIB, diantar");
  expect(sentRequests()[0].body).toMatchObject({
    delivery: true,
    address: "Jl. Mawar 3, Bandung",
  });
});

test("offers no delivery unless the café does", async () => {
  render(<ReservationForm gateway={gateway} />);
  await screen.findByRole("radio", { name: "Jumat, 18 Desember 2026" });
  expect(screen.queryByRole("radio", { name: "Diantar" })).toBeNull();
});

test("without a gateway, the request goes through WhatsApp", async () => {
  render(<ReservationForm gateway="" />);
  expect(screen.queryByLabelText("Nomor WhatsApp")).toBeNull();
  await fillIn({ date: "Sabtu, 19 Desember 2026", whatsapp: "" });
  await userEvent.click(
    screen.getByRole("button", { name: "Lanjut ke WhatsApp" }),
  );

  await screen.findByRole("heading", { name: "Satu langkah lagi" });
  expect(openedMessage()).toContain("Tanggal: Sabtu, 19 Desember 2026");
  expect(requests).toEqual([]);
});

test("uses WhatsApp when the gateway does not answer", async () => {
  answer("GET /reservations/calendar", "offline");
  render(<ReservationForm gateway={gateway} />);
  await screen.findByRole("button", { name: "Lanjut ke WhatsApp" });
  expect(screen.queryByLabelText("Nomor WhatsApp")).toBeNull();

  // Without the calendar, the form does not know which days are full.
  await fillIn({ date: "Sabtu, 19 Desember 2026", whatsapp: "" });
  await userEvent.click(
    screen.getByRole("button", { name: "Lanjut ke WhatsApp" }),
  );
  await screen.findByRole("heading", { name: "Satu langkah lagi" });
});

test.each([
  [
    "does not get through",
    "offline" as const,
    "Reservasimu tidak bisa terkirim dari sini. Kirim lewat WhatsApp saja, ya, pesannya sudah kami siapkan.",
  ],
  [
    "is one too many",
    {
      status: 429,
      body: {
        status: 429,
        detail:
          "Kamu sudah beberapa kali mengirim. Coba lagi nanti, atau kabari kami lewat WhatsApp.",
      },
    },
    "Kamu sudah beberapa kali mengirim. Coba lagi nanti, atau kabari kami lewat WhatsApp.",
  ],
])(
  "a request that %s can still go through WhatsApp",
  async (_, response, notice) => {
    answer("POST /reservations", response);
    render(<ReservationForm gateway={gateway} />);
    await fillIn();
    await send();

    expect((await screen.findByRole("alert")).textContent).toBe(notice);
    expect(screen.queryByLabelText("Nomor WhatsApp")).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Lanjut ke WhatsApp" }),
    );
    await screen.findByRole("heading", { name: "Satu langkah lagi" });
    expect(openedMessage()).toContain(
      "Nama: Rina\nTanggal: Jumat, 18 Desember 2026\nJam: 13:00 WIB",
    );
  },
);

test("loads the days again when the page comes back after a while", async () => {
  render(<ReservationForm gateway={gateway} />);
  await screen.findByRole("radio", { name: "Jumat, 18 Desember 2026" });
  const loads = () =>
    requests.filter(({ route }) => route === "GET /reservations/calendar")
      .length;
  expect(loads()).toBe(1);

  vi.setSystemTime(new Date("2026-12-18T05:04:00Z"));
  document.dispatchEvent(new Event("visibilitychange"));
  expect(loads()).toBe(1);

  vi.setSystemTime(new Date("2026-12-18T05:06:00Z"));
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.waitFor(() => expect(loads()).toBe(2));
});
