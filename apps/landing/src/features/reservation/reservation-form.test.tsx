// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { site } from "@/config/site";
import type { Availability } from "./gateway";
import { ReservationForm } from "./reservation-form";
import { describeDays, describeTimes } from "./schedule";
import type { Reservation } from "./types";

const gateway = "https://gateway.test";

// Not the schedule in site.ts, so that the tests can tell them apart.
const availability: Availability = {
  open: true,
  weekdays: [0, 6],
  times: ["16:00", "19:00"],
  hours: 2,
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
  answer("GET /reservations/availability", { status: 200, body: availability });
});

/** Waits until the form describes the sessions of the gateway. */
const loaded = () => screen.findByText(/tiap Sabtu dan Minggu/);

const labels = {
  name: "Nama",
  whatsapp: "Nomor WhatsApp",
  address: "Alamat",
  story: "Gimana perasaan kamu hari ini?",
};

async function fillIn(changes: Partial<Reservation> = {}) {
  const reservation: Reservation = {
    name: "Rina",
    whatsapp: "0812-3456-7890",
    address: "Jl. Kenanga 5, Bandung",
    story: "Lagi capek kuliah.",
    ...changes,
  };
  for (const [field, label] of Object.entries(labels)) {
    const value = reservation[field as keyof Reservation];
    if (value) await userEvent.type(screen.getByLabelText(label), value);
  }
}

const send = () =>
  userEvent.click(screen.getByRole("button", { name: "Kirim reservasi" }));

const sendThroughWhatsApp = () =>
  userEvent.click(screen.getByRole("button", { name: "Lanjut ke WhatsApp" }));

function openedMessage(): string {
  const [link] = vi.mocked(window.open).mock.calls[0];
  return new URL(String(link)).searchParams.get("text") ?? "";
}

test("describes the sessions as the café set them", async () => {
  render(<ReservationForm gateway={gateway} />);
  await screen.findByText(
    "Sesi ada tiap Sabtu dan Minggu, 16.00–18.00 atau 19.00–21.00 WIB. Bartender kami datang ke alamatmu. Jadwalnya kami atur sesuai urutan daftar dan kami kabari lewat WhatsApp.",
  );
});

test("sends the request to the café", async () => {
  answer("POST /reservations", { status: 201 });
  render(<ReservationForm gateway={gateway} />);
  await loaded();
  await fillIn({ name: " Rina " });
  await send();

  await screen.findByRole("heading", { name: "Reservasimu sudah kami terima" });
  screen.getByText(
    "Jadwal sesimu kami kirim lewat WhatsApp ke 0812-3456-7890 setelah kami cek. Kami balas di jam buka.",
  );
  expect(sentRequests()).toEqual([
    {
      route: "POST /reservations",
      body: {
        name: "Rina",
        whatsapp: "0812-3456-7890",
        address: "Jl. Kenanga 5, Bandung",
        story: "Lagi capek kuliah.",
      },
    },
  ]);
  expect(window.open).not.toHaveBeenCalled();
});

test("every field is needed, without a mark on its label", async () => {
  render(<ReservationForm gateway={gateway} />);
  await loaded();
  for (const label of Object.values(labels)) {
    const field = screen.getByLabelText(label);
    expect(field.getAttribute("aria-required")).toBe("true");
  }
  expect(document.querySelector("form")?.textContent).not.toContain("*");

  await send();
  screen.getByText("Isi namamu dulu ya.");
  screen.getByText("Isi nomor WhatsApp-mu, ya. Kami membalas lewat situ.");
  screen.getByText("Tulis alamatnya dulu ya.");
  screen.getByText("Cerita sedikit dulu ya, satu kata juga boleh.");
  const name = screen.getByLabelText("Nama");
  expect(document.activeElement).toBe(name);
  expect(name.getAttribute("aria-describedby")).toBe("name-error");
  expect(sentRequests()).toEqual([]);

  // A warning goes once its field is filled in.
  await userEvent.type(name, "Rina");
  expect(screen.queryByText("Isi namamu dulu ya.")).toBeNull();
  screen.getByText("Tulis alamatnya dulu ya.");
});

test("spaces alone do not count", async () => {
  render(<ReservationForm gateway={gateway} />);
  await loaded();
  await fillIn({ address: "   " });
  await send();

  screen.getByText("Tulis alamatnya dulu ya.");
  expect(document.activeElement).toBe(screen.getByLabelText("Alamat"));
  expect(sentRequests()).toEqual([]);
});

test("checks the number before it uses up a request", async () => {
  render(<ReservationForm gateway={gateway} />);
  await loaded();
  await fillIn({ whatsapp: "0812" });
  await send();

  screen.getByText("Cek lagi nomornya, misalnya 0812-3456-7890.");
  expect(document.activeElement).toBe(screen.getByLabelText("Nomor WhatsApp"));
  expect(sentRequests()).toEqual([]);
});

test("points at what the café refused", async () => {
  const message =
    "Nomor ini sudah punya reservasi yang belum selesai. Kalau mau mengubahnya, kabari kami lewat WhatsApp.";
  refuse("POST /reservations", 422, message, "whatsapp");
  render(<ReservationForm gateway={gateway} />);
  await loaded();
  await fillIn();
  await send();

  await screen.findByText(message);
  expect(document.activeElement).toBe(screen.getByLabelText("Nomor WhatsApp"));
});

test("a mistake about no field is shown above the button", async () => {
  const message =
    "Maaf, semua sesi untuk sekarang sudah terisi. Coba lagi beberapa hari lagi, ya.";
  refuse("POST /reservations", 422, message);
  render(<ReservationForm gateway={gateway} />);
  await loaded();
  await fillIn();
  await send();

  expect((await screen.findByRole("alert")).textContent).toBe(message);
});

test("says so before anyone fills it in when every session is taken", async () => {
  answer("GET /reservations/availability", {
    status: 200,
    body: { ...availability, open: false },
  });
  render(<ReservationForm gateway={gateway} />);

  await screen.findByRole("heading", { name: "Sesinya sedang penuh" });
  const chat = screen.getByRole("link", { name: "Chat kami di WhatsApp" });
  expect(chat.getAttribute("href")).toBe(`https://wa.me/${site.whatsapp}`);
  expect(screen.queryByLabelText("Nama")).toBeNull();
});

test("without a gateway, the request goes through WhatsApp", async () => {
  render(<ReservationForm gateway="" />);
  // It describes the sessions in site.ts instead.
  const { weekdays, times, hours } = site.reservation;
  screen.getByText(
    `Sesi ada ${describeDays(weekdays)}, ${describeTimes(times, hours)} WIB.`,
    { exact: false },
  );
  await fillIn();
  await sendThroughWhatsApp();

  await screen.findByRole("heading", { name: "Satu langkah lagi" });
  expect(openedMessage()).toContain(
    "Nama: Rina\nNomor WhatsApp: 0812-3456-7890\nAlamat: Jl. Kenanga 5, Bandung\n\nPerasaan saya hari ini:\nLagi capek kuliah.",
  );
  expect(requests).toEqual([]);

  // What was filled in is still there.
  await userEvent.click(screen.getByRole("button", { name: "Ubah reservasi" }));
  expect(screen.getByLabelText<HTMLInputElement>("Nama").value).toBe("Rina");
});

test("uses WhatsApp when the gateway does not answer", async () => {
  answer("GET /reservations/availability", "offline");
  render(<ReservationForm gateway={gateway} />);
  await screen.findByRole("button", { name: "Lanjut ke WhatsApp" });
  await fillIn();
  await sendThroughWhatsApp();

  await screen.findByRole("heading", { name: "Satu langkah lagi" });
  expect(sentRequests()).toEqual([]);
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
    await loaded();
    await fillIn();
    await send();

    expect((await screen.findByRole("alert")).textContent).toBe(notice);
    await sendThroughWhatsApp();
    await screen.findByRole("heading", { name: "Satu langkah lagi" });
    expect(openedMessage()).toContain(
      "Nama: Rina\nNomor WhatsApp: 0812-3456-7890",
    );
  },
);

test("asks again when the page comes back after a while", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T05:00:00Z") });
  render(<ReservationForm gateway={gateway} />);
  await loaded();
  const loads = () =>
    requests.filter(({ route }) => route === "GET /reservations/availability")
      .length;
  expect(loads()).toBe(1);

  vi.setSystemTime(new Date("2026-12-18T05:04:00Z"));
  document.dispatchEvent(new Event("visibilitychange"));
  expect(loads()).toBe(1);

  // Meanwhile, the last session was taken.
  answer("GET /reservations/availability", {
    status: 200,
    body: { ...availability, open: false },
  });
  vi.setSystemTime(new Date("2026-12-18T05:06:00Z"));
  document.dispatchEvent(new Event("visibilitychange"));
  await screen.findByRole("heading", { name: "Sesinya sedang penuh" });
  expect(loads()).toBe(2);
});
