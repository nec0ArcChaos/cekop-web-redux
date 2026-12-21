import type { Category, Order, User } from "@cerita-kopi/api";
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
import { listWaiting, readAnswer } from "../outbox/storage.ts";
import { dayOf } from "../outbox/today.ts";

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

const id = (number: number) =>
  `0193e1a0-0000-7000-8000-00000000000${number}` as const;
const order = (number: number) => `PUT /api/orders/${id(number)}`;
const cancellation = (number: number) => `${order(number)}/cancellation`;

const saved: Order = {
  id: id(6),
  number: 6,
  madeBy: "Dika",
  madeAt: new Date().toISOString(),
  customerName: "Rina",
  service: "takeaway",
  items: [
    {
      variantId: 12,
      product: "Latte",
      variant: "Panas",
      quantity: 2,
      price: 20_000,
    },
  ],
  discount: 4_000,
  discountPercent: 10,
  total: 36_000,
  payment: "cash",
  cashReceived: 50_000,
};

beforeEach(() => {
  vi.spyOn(crypto, "randomUUID").mockReturnValue(id(7));
  connect();
});

function connect(orders = [saved]) {
  answer("GET /api/me", { body: sari });
  answer("GET /api/menu", { body: menu });
  answer("GET /api/orders", { body: orders });
  answer("GET /api/cash-counts", { body: [] });
  answer("GET /api/orders/today", {
    body: { now: new Date(), day: dayOf(new Date()), lastNumber: 6 },
  });
  for (const route of [order(7), cancellation(6), cancellation(7)])
    answer(route, { status: 204 });
}

/** Opens the app with only what it kept on the device. */
async function openApp(path = "/") {
  cleanup();
  const queryClient = createQueryClient();
  await keepAnswers(queryClient);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const heading = (name: string | RegExp) =>
  screen.findByRole("heading", { name });
const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const follow = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("link", { name }));
const goOnline = () => act(() => window.dispatchEvent(new Event("online")));
const textOf = (element: Element) => element.textContent.replace(/\s/g, " ");
const rows = () => screen.queryAllByRole("listitem").map(textOf);

async function sell() {
  await tap(/^Tubruk/);
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
  await heading("Pesanan 7");
}

async function cancelIt(reason: string) {
  await tap("Batalkan pesanan");
  await userEvent.type(screen.getByLabelText("Alasan"), reason);
  // The one in the window.
  const buttons = screen.getAllByRole("button", { name: "Batalkan pesanan" });
  await userEvent.click(buttons.at(-1)!);
  await screen.findByText("Dibatalkan");
}

test("shows today's orders with their receipts, and cancels one", async () => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString();
  connect([saved, { ...saved, id: id(5), number: 5, madeAt: yesterday }]);
  await openApp("/riwayat");
  await follow(/^Pesanan 6, Rina/);
  await heading("Pesanan 6");
  const receipt = textOf(screen.getByRole("region", { name: "Struk" }));
  for (const text of ["2 × Rp 20.000", "Diskon 10%", "Rp 36.000", "Rp 14.000"])
    expect(receipt).toContain(text);

  await tap("Batalkan pesanan");
  expect(screen.getByText(/^Jangan lupa kembalikan/)).toBeTruthy();
  await tap("Tutup");
  answer("GET /api/orders", {
    body: [
      {
        ...saved,
        cancellation: {
          by: "Sari",
          at: new Date().toISOString(),
          reason: "Salah pesan",
        },
      },
    ],
  });
  await cancelIt("Salah pesan");
  await waitFor(() => expect(requestCount(cancellation(6))).toBe(1));
  expect(requestCount(order(6))).toBe(0);
  expect(sentTo(cancellation(6))).toEqual({
    by: 2,
    at: expect.stringMatching(/Z$/),
    reason: "Salah pesan",
  });
  await waitFor(() => expect(screen.queryByText("Belum terkirim")).toBeNull());
  expect(screen.queryByRole("button", { name: "Batalkan pesanan" })).toBeNull();

  await follow("Kembali");
  await heading("Riwayat");
  expect(rows()).toEqual([expect.stringMatching(/Rina.*Dibatalkan/)]);
});

test("shows and cancels orders without internet", async () => {
  await openApp();
  await heading("Menu");
  await waitFor(async () => expect(await readAnswer("orders")).toHaveLength(1));
  resetServer();
  await openApp();
  await sell();
  await follow("Riwayat");
  await screen.findByRole("link", { name: /^Pesanan 7.*Belum terkirim/ });
  expect(rows()).toHaveLength(2);

  // One that the server has, and one that it does not have yet.
  for (const number of [6, 7]) {
    await follow(new RegExp(`^Pesanan ${number}`));
    await cancelIt(`Salah ${number}`);
    await follow("Kembali");
  }
  await screen.findByRole("button", { name: "2 pesanan belum terkirim" });

  connect();
  await goOnline();
  await waitFor(async () => expect(await listWaiting()).toEqual([]));
  expect(requestCount(order(6))).toBe(0);
  expect(sentTo(order(7))).toMatchObject({ number: 7, total: 12_500 });
  for (const number of [6, 7]) {
    expect(sentTo(cancellation(number))).toMatchObject({
      by: 2,
      reason: `Salah ${number}`,
    });
  }
});

test("keeps in sight what was sent since the last list", async () => {
  await openApp();
  await heading("Menu");
  await waitFor(async () => expect(await readAnswer("orders")).toHaveLength(1));
  refuse("GET /api/orders", 500, "Ada gangguan di server.");
  await sell();
  await waitFor(() => expect(requestCount(order(7))).toBe(1));
  await waitFor(async () => expect(await listWaiting()).toEqual([]));
  await follow("Riwayat");
  await screen.findByRole("link", { name: /^Pesanan 7/ });
  expect(screen.queryByText("Belum terkirim")).toBeNull();
});

test("does not cancel an order of the day before", async () => {
  await openApp(`/riwayat/${saved.id}`);
  await heading("Pesanan 6");
  await tap("Batalkan pesanan");
  await userEvent.type(screen.getByLabelText("Alasan"), "Salah");
  vi.useFakeTimers({
    toFake: ["Date"],
    now: Date.now() + 86_400_000,
    shouldAdvanceTime: true,
  });
  const buttons = screen.getAllByRole("button", { name: "Batalkan pesanan" });
  await userEvent.click(buttons.at(-1)!);
  await waitFor(async () => expect(await listWaiting()).toEqual([]));
  vi.useRealTimers();
  expect(requestCount(cancellation(6))).toBe(0);
});

test("says so if the order is not from today", async () => {
  await openApp(`/riwayat/${id(9)}`);
  await screen.findByText("Pesanan ini tidak ada di riwayat hari ini.");
});

test("marks what has run out", async () => {
  const route = "PUT /api/variants/11/sold-out";
  await openApp();
  await tap("Tandai habis");
  const box = () => screen.getByRole("checkbox", { name: /^Tubruk/ });
  refuse(route, 500, "Ada gangguan di server.");
  await userEvent.click(box());
  await screen.findByText("Ada gangguan di server.");
  expect(box()).toHaveProperty("checked", false);

  answer(route, { status: 204 });
  const [coffee] = structuredClone(menu);
  coffee.products[0].variants[0].soldOut = true;
  answer("GET /api/menu", { body: [coffee] });
  await userEvent.click(box());
  await screen.findByRole("checkbox", { name: /^Tubruk ?Habis$/ });
  expect(sentTo(route)).toEqual({ soldOut: true });
  await tap("Tutup");
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: /^Tubruk Habis/ }),
    ).toHaveProperty("disabled", true),
  );
});

test("keeps the order while someone looks at the others", async () => {
  await openApp();
  await tap(/^Tubruk/);
  await userEvent.type(screen.getByLabelText("Nama pelanggan"), "Rina");
  await follow("Riwayat");
  await heading("Riwayat");
  await follow("Kasir");
  expect(await screen.findByLabelText("Nama pelanggan")).toHaveProperty(
    "value",
    "Rina",
  );
});
