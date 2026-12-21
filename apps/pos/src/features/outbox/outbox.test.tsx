import type { Category, OrderInput, User } from "@cerita-kopi/api";
import { createQueryClient } from "@cerita-kopi/ui/query-client.ts";
import {
  answer,
  refuse,
  requestCount,
  resetServer,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, expect, test, vi } from "vitest";
import { keepAnswers } from "../../app/keep-answers.ts";
import { routes } from "../../app/routes.tsx";
import { readAnswer } from "./storage.ts";
import { dayOf } from "./today.ts";

const sari: User = {
  id: 2,
  name: "Sari",
  username: "sari",
  role: "Kasir",
  passwordTemporary: false,
  owner: false,
  permissions: ["orders"],
};

const menu: Category[] = [
  {
    id: 1,
    name: "Kopi",
    products: [
      {
        id: 1,
        name: "Tubruk",
        active: true,
        version: 1,
        variants: [
          { id: 11, code: "M-0011", name: "", price: 12_500, soldOut: false },
        ],
      },
    ],
  },
];

const ids = [1, 2, 3].map(
  (number) => `0193e1a0-0000-7000-8000-00000000000${number}` as const,
);
const [first, second] = ids.map((id) => `PUT /api/orders/${id}`);

beforeEach(() => {
  const next = [...ids];
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => next.shift()!);
  connect();
  for (const route of [first, second]) answer(route, { status: 204 });
});

function connect(user = sari) {
  answer("GET /api/me", { body: user });
  answer("GET /api/menu", { body: menu });
  answer("GET /api/orders", { body: [] });
  answer("GET /api/cash-counts", { body: [] });
  answer("GET /api/orders/today", {
    body: { now: new Date(), day: dayOf(new Date()), lastNumber: 6 },
  });
}

/** Opens the app again with only what it kept on the device. */
async function openApp(title = "Menu") {
  cleanup();
  const queryClient = createQueryClient();
  await keepAnswers(queryClient);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={createMemoryRouter(routes)} />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: title });
}

/** Only once the POS knows the number of the last order. */
async function openConnected() {
  await openApp();
  await waitFor(async () =>
    expect(await readAnswer("today")).toMatchObject({ lastNumber: 6 }),
  );
}

const tap = (name: string | RegExp) =>
  userEvent.click(screen.getByRole("button", { name }));
const number = (value: number) =>
  screen.findByRole("heading", { name: `Pesanan ${value}` });
const goOnline = () => act(() => window.dispatchEvent(new Event("online")));
const status = (text: string) => screen.findByRole("button", { name: text });
const nothingWaits = () =>
  waitFor(() => expect(screen.queryByText(/belum terkirim/)).toBeNull());

async function sell() {
  await tap(/^Tubruk/);
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
}

test("sells without internet and sends it all later", async () => {
  await openConnected();
  resetServer();
  await sell();
  await number(7);
  await status("1 pesanan belum terkirim");
  await tap("Pesanan baru");
  await sell();
  await number(8);
  await status("2 pesanan belum terkirim");

  resetServer();
  connect();
  for (const route of [first, second]) answer(route, { status: 204 });
  await goOnline();
  await nothingWaits();
  for (const [route, number] of [
    [first, 7],
    [second, 8],
  ] as const) {
    expect(requestCount(route)).toBe(1);
    expect(sentTo(route)).toMatchObject({ number, madeBy: 2, total: 12_500 });
  }
});

test("opens without internet, where it was", async () => {
  await openConnected();
  resetServer();
  await tap(/^Tubruk/);
  await userEvent.type(screen.getByLabelText("Nama pelanggan"), "Rina");

  await openApp();
  expect(screen.getByLabelText("Nama pelanggan")).toHaveProperty(
    "value",
    "Rina",
  );
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
  await number(7);

  // The receipt is there too, and the order is not there to be paid again.
  await openApp("Pesanan 7");
  await status("1 pesanan belum terkirim");
  await tap("Pesanan baru");
  await screen.findByText("Ketuk menu untuk menambahkannya.");
  await sell();
  await number(8);
});

test("keeps what the server refuses, with the reason", async () => {
  refuse(first, 422, "Menu ini tidak dikenal.");
  await openConnected();
  await sell();
  await status("1 pesanan belum terkirim");
  await tap("Pesanan baru");
  await sell();
  await number(8);
  await waitFor(() => expect(requestCount(second)).toBe(1));
  expect(requestCount(first)).toBe(1);

  await tap("1 pesanan belum terkirim");
  expect(screen.getByText("Ditolak: Menu ini tidak dikenal.")).toBeTruthy();
  answer(first, { status: 204 });
  await tap("Kirim sekarang");
  await screen.findByText("Semuanya sudah terkirim.");
  expect(requestCount(first)).toBe(2);
});

test("does not hold back the rest for an order that fails", async () => {
  await openConnected();
  resetServer();
  await sell();
  await number(7);
  await tap("Pesanan baru");
  await sell();
  await status("2 pesanan belum terkirim");

  connect();
  refuse(first, 500, "Ada yang salah di server.");
  answer(second, { status: 204 });
  await goOnline();
  await status("1 pesanan belum terkirim");
  expect(sentTo(second)).toMatchObject({ number: 8 });
});

test("sends it after the next login, for whoever made it", async () => {
  await openConnected();
  const signedOut = "Sesi kamu sudah berakhir. Silakan masuk lagi.";
  for (const route of ["GET /api/me", "GET /api/orders/today", first])
    refuse(route, 401, signedOut);
  await sell();
  await screen.findByRole("heading", { name: "Masuk ke kasir" });
  await screen.findByText(/^1 pesanan masih tersimpan/);
  await waitFor(async () => expect(await readAnswer("me")).toBeUndefined());

  const bayu = { ...sari, id: 3, name: "Bayu", username: "bayu" };
  connect(bayu);
  answer(first, { status: 204 });
  answer("POST /api/login", { body: bayu });
  await userEvent.type(screen.getByLabelText("Username"), "bayu");
  await userEvent.type(screen.getByLabelText("Password"), "kopi susu");
  await tap("Masuk");
  // The receipt is still there, for the change.
  await number(7);
  await waitFor(() =>
    expect((sentTo(first) as OrderInput | undefined)?.madeBy).toBe(2),
  );
  await nothingWaits();
});
