import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { queryOptions } from "@tanstack/react-query";
import {
  byKind,
  flag,
  list,
  moment,
  oneOf,
  optional,
  shape,
  text,
  Unfit,
  whole,
  type Reader,
} from "../../lib/check.ts";
import { isDay } from "../../lib/day.ts";
import type { Account } from "../accounts/accounts.ts";
import type { Secret } from "../accounts/secrets.ts";
import type { CashRecord } from "../cash/counts.ts";
import type { Menu, MenuItem } from "../menu/menu.ts";
import type { Discount, Order, OrderItem } from "../order/order.ts";
import type { Till } from "../order/till.ts";
import type {
  Cancellation,
  PaidOrder,
  Payment,
  Person,
} from "../payment/payment.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";

/**
 * Everything of the POS, to keep somewhere else and to put back on this or
 * another tablet. The cashier key is not in it, see cashier-key.ts.
 */
export type Backup = {
  madeAt: Date;
  accounts: Account[];
  recovery?: Secret;
  menu?: Menu;
  soldOut: string[];
  till?: Till;
  orders: PaidOrder[];
  counts: CashRecord[];
};

const TYPE = "cerita-kopi/cadangan-kasir";
const VERSION = 1;

/** Reminds staff when the last backup is older than this. */
const REMIND_AFTER = 3 * 86_400_000;

/** When the data was last saved in a file, and whether that is long ago. */
export const backupQuery = queryOptions({
  queryKey: ["backup"],
  queryFn: readBackupState,
  refetchInterval: 60_000,
});

function readBackupState() {
  return withStorage(async (storage) => {
    const last = (await storage.get("state", "lastBackup")) as Date | undefined;
    let since = last;
    if (!since) {
      // Never backed up: since the first day with orders.
      const index = storage.transaction("orders").store.index("day");
      const first = await index.openKeyCursor();
      if (first) since = new Date(`${first.key}T04:00:00+07:00`);
    }
    const due = !!since && Date.now() - since.getTime() > REMIND_AFTER;
    return { last, since, due };
  });
}

export async function makeBackup() {
  const madeAt = new Date();
  const backup = await withStorage(async (storage): Promise<Backup> => {
    const step = storage.transaction(["accounts", "orders", "counts", "state"]);
    const state = step.objectStore("state");
    const [accounts, orders, counts, recovery, menu, soldOut, till] =
      await Promise.all([
        step.objectStore("accounts").getAll(),
        step.objectStore("orders").getAll(),
        step.objectStore("counts").getAll(),
        state.get("recovery") as Promise<Secret | undefined>,
        state.get("menu") as Promise<Menu | undefined>,
        state.get("soldOut") as Promise<string[] | undefined>,
        state.get("till") as Promise<Till | undefined>,
      ]);
    return {
      madeAt,
      accounts,
      recovery,
      menu,
      soldOut: soldOut ?? [],
      till,
      orders,
      counts,
    };
  });
  const content = JSON.stringify({ type: TYPE, version: VERSION, ...backup });
  return { name: backupName(madeAt), content, madeAt };
}

const stamps = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

/** "cadangan-kasir-2026-12-21-1402.json" */
const backupName = (madeAt: Date) =>
  `cadangan-kasir-${stamps.format(madeAt).replace(" ", "-").replace(":", "")}.json`;

export const markBackedUp = (madeAt: Date) =>
  withStorage((storage) =>
    inOneStep(storage, ["state"], (step) =>
      step.objectStore("state").put(madeAt, "lastBackup"),
    ),
  );

/** Replaces all data with the backup. Everyone has to log in again. */
export const restore = (backup: Backup) =>
  withStorage((storage) =>
    inOneStep(
      storage,
      ["accounts", "orders", "counts", "state"],
      async (step) => {
        const accounts = step.objectStore("accounts");
        const orders = step.objectStore("orders");
        const counts = step.objectStore("counts");
        const state = step.objectStore("state");
        await Promise.all([accounts.clear(), orders.clear(), counts.clear()]);
        const keep = <Key extends "recovery" | "menu" | "till">(
          key: Key,
          value: Backup[Key],
        ) => (value ? state.put(value, key) : state.delete(key));
        await Promise.all([
          ...backup.accounts.map((account) => accounts.add(account)),
          ...backup.orders.map((order) => orders.add(order)),
          ...backup.counts.map((count) => counts.add(count)),
          keep("recovery", backup.recovery),
          keep("menu", backup.menu),
          keep("till", backup.till),
          state.put(backup.soldOut, "soldOut"),
          state.put(backup.madeAt, "lastBackup"),
          state.delete("session"),
        ]);
      },
    ),
  );

/** How many orders on this tablet a restore would lose. */
export const countLost = (backup: Backup) =>
  withStorage(async (storage) => {
    const kept = new Set(backup.orders.map(({ id }) => id));
    const here = await storage.getAllKeys("orders");
    return here.filter((id) => !kept.has(id)).length;
  });

const NOT_A_BACKUP =
  "Ini bukan file cadangan kasir. Pilih file yang namanya diawali cadangan-kasir.";

/** Checks everything in the file before anything is replaced. */
export function readBackup(content: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    throw new Refusal(NOT_A_BACKUP);
  }
  const { type, version } = (data ?? {}) as Record<string, unknown>;
  if (type !== TYPE || typeof version !== "number")
    throw new Refusal(NOT_A_BACKUP);
  if (version > VERSION)
    throw new Refusal(
      "Cadangan ini dibuat oleh versi kasir yang lebih baru. Perbarui aplikasinya dulu, lalu coba lagi.",
    );

  let backup: Backup;
  try {
    backup = readFields(data, "cadangan");
  } catch (error) {
    if (!(error instanceof Unfit)) throw error;
    throw new Refusal(`File cadangan ini rusak: ${error.message}.`);
  }
  if (!backup.accounts.some(({ role, active }) => role === "admin" && active))
    throw new Refusal("Cadangan ini tidak punya admin yang aktif.");
  for (const [name, values] of [
    ["akun", backup.accounts.map(({ id }) => id)],
    ["username", backup.accounts.map(({ username }) => username)],
    ["pesanan", backup.orders.map(({ id }) => id)],
    ["hitungan kas", backup.counts.map(({ id }) => id)],
  ] as const) {
    if (new Set(values).size !== values.length)
      throw new Refusal(`File cadangan ini rusak: ada ${name} yang dobel.`);
  }
  return backup;
}

const day: Reader<string> = (value, path) => {
  const read = text(value, path);
  if (!isDay(read)) throw new Unfit(path);
  return read;
};

const secret = shape<Secret>({ salt: text, hash: text, iterations: whole });

const account = shape<Account>({
  id: text,
  name: text,
  username: text,
  role: oneOf("admin", "barista"),
  mayDiscount: flag,
  active: flag,
  password: secret,
});

const person = shape<Person>({ id: text, name: text });

const order = shape<Order>({
  items: list(
    shape<OrderItem>({ code: text, name: text, price: whole, quantity: whole }),
  ),
  customerName: text,
  service: oneOf("dine_in", "takeaway"),
  discount: optional(
    shape<Discount>({ kind: oneOf("percent", "amount"), value: whole }),
  ),
});

const payment = byKind<Payment>("method", {
  cash: shape<Extract<Payment, { method: "cash" }>>({
    method: oneOf("cash"),
    received: whole,
  }),
  qris: shape<Extract<Payment, { method: "qris" }>>({ method: oneOf("qris") }),
});

const paidOrder = shape<PaidOrder>({
  id: text,
  number: whole,
  day,
  cashier: person,
  madeAt: moment,
  order,
  payment,
  cancellation: optional(
    shape<Cancellation>({ by: person, at: moment, reason: text }),
  ),
});

const count = shape<CashRecord>({
  id: text,
  day,
  kind: oneOf("opening", "closing"),
  amount: whole,
  note: text,
  by: person,
  at: moment,
});

const menu = shape<Menu>({
  items: list(
    shape<MenuItem>({
      code: text,
      category: text,
      product: text,
      variant: text,
      price: whole,
    }),
  ),
  file: text,
  importedAt: moment,
  importedBy: text,
});

const readFields = shape<Backup>({
  madeAt: moment,
  accounts: list(account),
  recovery: optional(secret),
  menu: optional(menu),
  soldOut: list(text),
  till: optional(shape<Till>({ order, paid: optional(paidOrder) })),
  orders: list(paidOrder),
  counts: list(count),
});
