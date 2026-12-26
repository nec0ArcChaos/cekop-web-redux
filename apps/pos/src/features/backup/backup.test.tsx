import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test } from "vitest";
import { dayOf } from "../../lib/day.ts";
import { catchDownloads } from "../../test/downloads.ts";
import {
  dika,
  openApp,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import type { Bill } from "../bills/bill.ts";
import { cashierKey } from "../cashier-key/cashier-key.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { inOneStep, settled, withStorage } from "../storage/storage.ts";
import { emptyDatabase } from "../../test/memory-database.ts";
import { countLost, makeBackup, readBackup, restore } from "./backup.ts";

const DAY = 86_400_000;

const paid = (number: number, madeAt: Date): PaidOrder => ({
  id: `0193e1a0-0000-7000-8000-00000000020${number}`,
  number,
  day: dayOf(madeAt),
  cashier: { id: sari.id, name: "Sari" },
  madeAt,
  order: {
    items: [{ code: "M-0021", name: "Tubruk", price: 12_500, quantity: 2 }],
    customerName: "Rina",
    customerPhone: "0812-3456-7890",
    service: "takeaway",
    discount: { kind: "amount", value: 5_000 },
  },
  payment: { method: "cash", received: 20_000 },
});

const bill: Bill = {
  id: "0193e1a0-0000-7000-8000-000000000301",
  number: 8,
  day: dayOf(new Date()),
  openedBy: { id: sari.id, name: "Sari" },
  openedAt: new Date(),
  order: {
    items: [{ code: "M-0021", name: "Tubruk", price: 12_500, quantity: 1 }],
    customerName: "Bayu",
    service: "dine_in",
  },
  progress: {
    made: [{ code: "M-0021", quantity: 1 }],
    by: { id: sari.id, name: "Sari" },
    at: new Date(),
  },
};

const addOrders = (...orders: PaidOrder[]) =>
  inOneStep(async (step) => {
    for (const order of orders) await step.put("orders", order);
  });

const everything = () =>
  withStorage(async (storage) => ({
    accounts: await storage.all("accounts"),
    bills: await storage.all("bills"),
    orders: await storage.all("orders"),
    menu: await storage.state("menu"),
  }));

/** Starts again with an empty tablet. */
async function newTablet() {
  cleanup();
  await settled();
  emptyDatabase();
}

const tap = async (name: string) =>
  userEvent.click(await screen.findByRole("button", { name }));

/** Presses Bagikan or Simpan di tablet of a file. */
const give = async (file: string, way: string) => {
  const buttons = await screen.findByRole("group", { name: file });
  await userEvent.click(within(buttons).getByRole("button", { name: way }));
};

const choose = async (content: string) =>
  userEvent.upload(
    await screen.findByLabelText("Pilih file cadangan"),
    new File([content], "cadangan-kasir.json", { type: "application/json" }),
  );

beforeEach(async () => {
  await seedAccounts([dika, sari], sari);
  await seedMenu();
  await addOrders(paid(1, new Date(Date.now() - DAY)));
});

test("backs up everything and puts it on a new tablet", async () => {
  const files = catchDownloads();
  await inOneStep((step) => step.put("bills", bill));
  const before = await everything();
  openApp("/data");
  expect(await screen.findByText("Belum pernah dicadangkan.")).toBeTruthy();
  // Baristas can back up, but not replace the data.
  expect(
    screen.queryByRole("heading", { name: "Pulihkan dari cadangan" }),
  ).toBeNull();
  expect(screen.queryByRole("heading", { name: "Kunci kasir" })).toBeNull();

  await give("Cadangkan", "Bagikan");
  await screen.findByText(/cadangan-kasir-.+\.json sudah diunduh/);
  await screen.findByText(/^Terakhir dicadangkan/);
  expect(files).toHaveLength(1);
  const content = await files[0].blob.text();

  await newTablet();
  openApp();
  await tap("Pulihkan dari cadangan");
  await choose(content);
  expect(await screen.findByText("2 akun")).toBeTruthy();
  expect(screen.getByText(/^1 pesanan, tanggal \d+ \w+ \d{4}$/)).toBeTruthy();
  expect(screen.getByText("1 open bill")).toBeTruthy();
  expect(screen.getByText("5 menu")).toBeTruthy();
  await tap("Pulihkan");

  await screen.findByRole("heading", { name: "Masuk ke kasir" });
  expect(await everything()).toEqual(before);
});

test("lets an admin replace the data, after saying what gets lost", async () => {
  const { content } = await makeBackup();
  const key = await cashierKey();
  await addOrders(paid(2, new Date()));
  await seedAccounts([dika, sari], dika);

  openApp("/data");
  await choose(content);
  await screen.findByText(
    /1 pesanan di kasir ini tidak ada di cadangan, dan akan hilang/,
  );
  await tap("Pulihkan");
  await screen.findByRole("heading", { name: "Masuk ke kasir" });

  const { orders } = await everything();
  expect(orders.map(({ number }) => number)).toEqual([1]);
  // The key belongs to the tablet, not to the data.
  expect((await cashierKey()).id).toBe(key.id);
});

test("reads a backup from before there were open bills", async () => {
  const data = JSON.parse((await makeBackup()).content);
  delete data.bills;
  const old = readBackup(JSON.stringify({ ...data, version: 1 }));
  await inOneStep((step) => step.put("bills", bill));
  expect(await countLost(old)).toBe(1);
  await restore(old);
  expect((await everything()).bills).toEqual([]);
  expect((await everything()).orders).toHaveLength(1);
});

describe("refuses a file that is not a good backup", async () => {
  const good = async () =>
    JSON.parse((await makeBackup()).content) as Record<string, unknown>;

  test.each<[string, (data: Record<string, unknown>) => unknown, RegExp]>([
    ["not JSON", () => "{", /bukan file cadangan/],
    [
      "another file",
      (data) => ({ ...data, type: "menu" }),
      /bukan file cadangan/,
    ],
    [
      "from a newer app",
      (data) => ({ ...data, version: 3 }),
      /versi kasir yang lebih baru/,
    ],
    [
      "a broken order",
      (data) => ({
        ...data,
        orders: [{ ...(data.orders as object[])[0], madeAt: "kemarin" }],
      }),
      /rusak: cadangan.orders\[0\].madeAt tidak sesuai/,
    ],
    [
      "without an admin",
      (data) => ({
        ...data,
        accounts: (data.accounts as { role: string }[]).filter(
          ({ role }) => role !== "admin",
        ),
      }),
      /tidak punya admin/,
    ],
    [
      "a username twice",
      (data) => {
        const accounts = data.accounts as object[];
        return {
          ...data,
          accounts: [...accounts, { ...accounts[0], id: "x" }],
        };
      },
      /username yang ganda/,
    ],
  ])("%s", async (_, change, message) => {
    const changed = change(await good());
    const content =
      typeof changed === "string" ? changed : JSON.stringify(changed);
    expect(() => readBackup(content)).toThrow(message);
  });
});

test("reminds everyone when there is no backup of 3 days", async () => {
  await addOrders(paid(3, new Date(Date.now() - 4 * DAY)));
  catchDownloads();
  openApp("/pesanan");
  await screen.findByText(/Data kasir belum dicadangkan sejak/);
  await userEvent.click(
    screen.getByRole("link", { name: "Cadangkan sekarang" }),
  );
  await give("Cadangkan", "Simpan di tablet");
  await screen.findByText(/sudah diunduh/);

  await userEvent.click(screen.getByRole("link", { name: "Pesanan" }));
  await screen.findByRole("heading", { name: "Pesanan" });
  expect(screen.queryByText(/belum dicadangkan/)).toBeNull();
});

test("does not remind about data of the last 3 days", async () => {
  openApp("/pesanan");
  await screen.findByRole("heading", { name: "Pesanan" });
  await settled();
  expect(screen.queryByText(/belum dicadangkan/)).toBeNull();
});

test("shows the cashier key to admins, to register in the back office", async () => {
  const files = catchDownloads();
  await seedAccounts([dika, sari], dika);
  openApp("/data");
  await screen.findByRole("heading", { name: "Kunci kasir" });
  const id = (await screen.findByText(/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/))
    .textContent;
  expect((await cashierKey()).id).toBe(id);

  await give("Kunci kasir", "Simpan di tablet");
  await screen.findByText(
    /kunci-kasir-.+\.json sudah diunduh\. Daftarkan file itu di back office\./,
  );
  expect(files[0].name).toBe(`kunci-kasir-${id?.slice(0, 9)}.json`);
  const file = JSON.parse(await files[0].blob.text());
  expect(file).toEqual({
    type: "cerita-kopi/kunci-kasir",
    version: 1,
    id,
    algorithm: "ECDSA P-256 SHA-256",
    publicKey: (await cashierKey()).publicKey,
    createdAt: expect.any(String),
  });
});
