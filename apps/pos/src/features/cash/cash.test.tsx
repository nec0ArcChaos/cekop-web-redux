import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { dayOf } from "../../lib/day.ts";
import {
  dika,
  openApp,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import type { PaidOrder, Payment } from "../payment/payment.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";
import type { CashRecord } from "./counts.ts";

const day = () => dayOf(new Date());

const paid = (number: number, payment: Payment): PaidOrder => ({
  id: `0193e1a0-0000-7000-8000-00000000000${number}`,
  number,
  day: day(),
  cashier: { id: dika.id, name: "Dika" },
  madeAt: new Date(Date.now() - 60_000),
  order: {
    items: [{ code: "M-0021", name: "Tubruk", quantity: 4, price: 12_500 }],
    customerName: "",
    service: "takeaway",
  },
  payment,
});

const count = (
  kind: CashRecord["kind"],
  amount: number,
  at = new Date(),
): CashRecord => ({
  id: crypto.randomUUID(),
  day: day(),
  kind,
  amount,
  note: "",
  by: { id: dika.id, name: "Dika" },
  at,
});

async function seed(counts: CashRecord[] = []) {
  await withStorage((storage) =>
    inOneStep(storage, ["orders", "counts"], async (step) => {
      await step
        .objectStore("orders")
        .put(paid(6, { method: "cash", received: 50_000 }));
      await step.objectStore("orders").put(paid(7, { method: "qris" }));
      for (const one of counts) await step.objectStore("counts").put(one);
    }),
  );
}

beforeEach(async () => {
  await seedAccounts([dika, sari], sari);
  await seedMenu();
});

async function openPage() {
  openApp("/kas");
  await screen.findByRole("heading", { name: "Uang awal" });
}

/** The oldest first. */
const savedCounts = async () =>
  (
    await withStorage((storage) =>
      storage.getAllFromIndex("counts", "day", day()),
    )
  ).sort((a, b) => a.at.getTime() - b.at.getTime());

const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const row = (name: string) =>
  screen.getByText(name).nextSibling?.textContent?.replace(/\s/g, " ");

async function fillIn(amount: string, note = "") {
  const field = await screen.findByLabelText("Uang di laci");
  await userEvent.clear(field);
  if (amount) await userEvent.type(field, amount);
  if (note) await userEvent.type(screen.getByLabelText(/^Catatan/), note);
  await tap("Simpan");
}

test("compares the drawer with what was sold", async () => {
  await seed();
  await openPage();
  expect(screen.queryByRole("heading", { name: "Waktu tutup" })).toBeNull();
  await screen.findByText(/^Hari ini sudah ada penjualan tunai/);
  for (const [text, mistake] of [
    ["", "Wajib diisi."],
    ["nol", "Isi dengan angka."],
    ["2.000.000.000", "Jumlahnya terlalu besar."],
  ]) {
    await fillIn(text);
    await screen.findByText(mistake);
  }
  await fillIn("200.000");
  await screen.findByRole("heading", { name: "Waktu tutup" });
  // What it should be would make it tempting not to count.
  expect(screen.queryByText("Seharusnya")).toBeNull();

  await fillIn("245000");
  await screen.findByText("Selisih");
  expect(row("Penjualan tunai")).toBe("Rp 50.000");
  expect(row("Seharusnya")).toBe("Rp 250.000");
  expect(row("Selisih")).toBe("Kurang Rp 5.000");
  expect(await savedCounts()).toEqual([
    expect.objectContaining({ kind: "opening", amount: 200_000 }),
    expect.objectContaining({
      kind: "closing",
      amount: 245_000,
      note: "",
      by: { id: sari.id, name: "Sari" },
    }),
  ]);

  // The same amount, now with the reason.
  await tap("Ubah waktu tutup");
  expect(screen.getByLabelText("Uang di laci")).toHaveProperty(
    "value",
    "245000",
  );
  await userEvent.type(screen.getByLabelText(/^Catatan/), "Beli es batu");
  await tap("Simpan");
  await screen.findByText("Catatan: Beli es batu");
  expect((await savedCounts()).at(-1)).toMatchObject({ note: "Beli es batu" });
});

test("asks for another count once more cash came in", async () => {
  const before = new Date(Date.now() - 120_000);
  await seed([
    count("opening", 200_000, before),
    count("closing", 200_000, before),
  ]);
  await openPage();
  await screen.findByText(/ada penjualan tunai lagi/);
  expect(row("Selisih")).toBe("Pas");
  await tap("Hitung lagi waktu tutup");
  expect(screen.getByLabelText("Uang di laci")).toHaveProperty("value", "");
  await tap("Batal");
  await screen.findByText("Selisih");
});

test("does not count the drawer of yesterday", async () => {
  await seed();
  await openPage();
  await userEvent.type(await screen.findByLabelText("Uang di laci"), "1000");
  vi.useFakeTimers({
    toFake: ["Date"],
    now: Date.now() + 86_400_000,
    shouldAdvanceTime: true,
  });
  await tap("Simpan");
  await screen.findByText(/^Harinya sudah berganti/);
  vi.useRealTimers();
  expect(await savedCounts()).toEqual([]);
});
