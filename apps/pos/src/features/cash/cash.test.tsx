import type { CashCount, Order, User } from "@cerita-kopi/api";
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
import { listWaitingCounts, readAnswer } from "../outbox/storage.ts";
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

const id = (number: number) =>
  `0193e1a0-0000-7000-8000-00000000000${number}` as const;
const route = (number: number) => `PUT /api/cash-counts/${id(number)}`;
const now = () => new Date().toISOString();

const paid = (number: number, payment: Order["payment"]): Order => ({
  id: id(number),
  number,
  madeBy: "Dika",
  madeAt: now(),
  customerName: "",
  service: "takeaway",
  items: [
    {
      variantId: 11,
      product: "Tubruk",
      variant: "",
      quantity: 4,
      price: 12_500,
    },
  ],
  discount: 0,
  total: 50_000,
  payment,
  ...(payment === "cash" && { cashReceived: 50_000 }),
});

const opening: CashCount = {
  id: id(1),
  kind: "opening",
  amount: 200_000,
  note: "",
  by: "Dika",
  at: now(),
};

beforeEach(() => {
  const next = [id(1), id(2), id(3)];
  vi.spyOn(crypto, "randomUUID").mockImplementation(() => next.shift()!);
  connect();
});

function connect(counts: CashCount[] = []) {
  answer("GET /api/me", { body: sari });
  answer("GET /api/menu", { body: [] });
  answer("GET /api/orders", { body: [paid(6, "cash"), paid(7, "qris")] });
  answer("GET /api/orders/today", {
    body: { now: new Date(), day: dayOf(new Date()), lastNumber: 7 },
  });
  answer("GET /api/cash-counts", { body: counts });
  for (const number of [1, 2, 3]) answer(route(number), { status: 204 });
}

/** Opens the page with only what the app kept on the device. */
async function openPage() {
  cleanup();
  const queryClient = createQueryClient();
  await keepAnswers(queryClient);
  const router = createMemoryRouter(routes, { initialEntries: ["/kas"] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Uang awal" });
}

const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const goOnline = () => act(() => window.dispatchEvent(new Event("online")));
const row = (name: string) =>
  screen.getByText(name).nextSibling?.textContent?.replace(/\s/g, " ");

async function count(amount: string, note = "") {
  const field = await screen.findByLabelText("Uang di laci");
  await userEvent.clear(field);
  if (amount) await userEvent.type(field, amount);
  if (note) await userEvent.type(screen.getByLabelText(/^Catatan/), note);
  await tap("Simpan");
}

test("compares the drawer with what was sold", async () => {
  await openPage();
  expect(screen.queryByRole("heading", { name: "Waktu tutup" })).toBeNull();
  await screen.findByText(/^Hari ini sudah ada penjualan tunai/);
  for (const [text, mistake] of [
    ["", "Wajib diisi."],
    ["nol", "Isi dengan angka."],
    ["2.000.000.000", "Jumlahnya terlalu besar."],
  ]) {
    await count(text);
    await screen.findByText(mistake);
  }
  await count("200.000");
  await screen.findByRole("heading", { name: "Waktu tutup" });
  // What it should be would make it tempting not to count.
  expect(screen.queryByText("Seharusnya")).toBeNull();

  await count("245000");
  await screen.findByText("Selisih");
  expect(row("Penjualan tunai")).toBe("Rp 50.000");
  expect(row("Seharusnya")).toBe("Rp 250.000");
  expect(row("Selisih")).toBe("Kurang Rp 5.000");
  await waitFor(() =>
    expect(sentTo(route(2))).toEqual({
      kind: "closing",
      amount: 245_000,
      note: "",
      by: 2,
      at: expect.stringMatching(/Z$/),
    }),
  );
  expect(sentTo(route(1))).toMatchObject({ kind: "opening", amount: 200_000 });

  // The same amount, now with the reason.
  await tap("Ubah waktu tutup");
  expect(screen.getByLabelText("Uang di laci")).toHaveProperty(
    "value",
    "245000",
  );
  await userEvent.type(screen.getByLabelText(/^Catatan/), "Beli es batu");
  await tap("Simpan");
  await screen.findByText("Catatan: Beli es batu");
  await waitFor(() =>
    expect(sentTo(route(3))).toMatchObject({ note: "Beli es batu" }),
  );
});

test("asks for another count once more cash came in", async () => {
  const before = new Date(Date.now() - 1000).toISOString();
  connect([
    opening,
    { ...opening, id: id(2), kind: "closing", at: before, amount: 200_000 },
  ]);
  await openPage();
  await screen.findByText(/ada penjualan tunai lagi/);
  expect(row("Selisih")).toBe("Pas");
  await tap("Hitung lagi waktu tutup");
  expect(screen.getByLabelText("Uang di laci")).toHaveProperty("value", "");
  await tap("Batal");
  await screen.findByText("Selisih");
});

test("counts without internet and sends it later", async () => {
  await openPage();
  await waitFor(async () =>
    expect(await readAnswer("cash-counts")).toEqual([]),
  );
  await waitFor(async () => expect(await readAnswer("orders")).toHaveLength(2));
  resetServer();
  await openPage();
  await count("200000");
  await screen.findByRole("heading", { name: "Waktu tutup" });
  await count("250000");
  await screen.findByText("Pas");
  await screen.findByRole("button", {
    name: "2 hitungan kas belum terkirim",
  });

  connect();
  refuse(route(1), 403, "Yang menghitung kas ini tidak punya akses.");
  await goOnline();
  await tap("1 hitungan kas belum terkirim");
  await screen.findByText(/^Ditolak: Yang menghitung/);
  expect(screen.getByText("Kas, uang awal")).toBeTruthy();
  expect(requestCount(route(2))).toBe(1);
  // Nothing is lost in the meantime.
  expect(row("Selisih")).toBe("Pas");

  answer(route(1), { status: 204 });
  await tap("Kirim sekarang");
  await screen.findByText("Semuanya sudah terkirim.");
  expect(await listWaitingCounts()).toEqual([]);
});

test("does not count the drawer of yesterday", async () => {
  await openPage();
  await userEvent.type(await screen.findByLabelText("Uang di laci"), "1000");
  vi.useFakeTimers({
    toFake: ["Date"],
    now: Date.now() + 86_400_000,
    shouldAdvanceTime: true,
  });
  await tap("Simpan");
  await waitFor(async () => expect(await listWaitingCounts()).toEqual([]));
  vi.useRealTimers();
  expect(requestCount(route(1))).toBe(0);
});
