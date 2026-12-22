import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import {
  openDB,
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  type StoreNames,
} from "idb";
import type { Account } from "../accounts/accounts.ts";
import type { Secret } from "../accounts/secrets.ts";
import type { CashRecord } from "../cash/counts.ts";
import type { CashierKey } from "../cashier-key/cashier-key.ts";
import type { Menu } from "../menu/menu.ts";
import type { Till } from "../order/till.ts";
import type { PaidOrder } from "../payment/payment.ts";

/** Single values, by name. */
export type State = {
  /** The id of the account that is logged in. */
  session: string;
  /** The recovery code, kept like a password. */
  recovery: Secret;
  menu: Menu;
  /** The codes of what has run out. */
  soldOut: string[];
  /** What is on the screen: an order, or the receipt of the last one. */
  till: Till;
  cashierKey: CashierKey;
  /** When all data was last saved in a file, or restored from one. */
  lastBackup: Date;
};

// Everything of the POS is on this device only. Not in localStorage, because a
// browser can lose the last minute of that when the app is forced to close.
interface Tables extends DBSchema {
  state: { key: keyof State; value: State[keyof State] };
  accounts: { key: string; value: Account; indexes: { username: string } };
  orders: { key: string; value: PaidOrder; indexes: { day: string } };
  counts: { key: string; value: CashRecord; indexes: { day: string } };
}

export type Storage = IDBPDatabase<Tables>;
type Work<Result> = (storage: Storage) => Promise<Result>;

const NAME = "pos";
const VERSION = 3;

let latest: Promise<unknown> = Promise.resolve();

/**
 * Does one thing after the other. Otherwise, an order from a moment ago could be
 * saved over the one that is on the screen now.
 */
export function withStorage<Result>(work: Work<Result>): Promise<Result> {
  const result = latest.then(() => connect(work));
  latest = result.catch(() => {});
  return result;
}

/** Resolves once everything that was asked so far is done. */
export const settled = () => latest;

/**
 * Connects again every time, because Android can end a connection of an app that
 * is in the background.
 */
async function connect<Result>(work: Work<Result>): Promise<Result> {
  try {
    const storage = await openDB<Tables>(NAME, VERSION, { upgrade });
    try {
      return await work(storage);
    } finally {
      storage.close();
    }
  } catch (cause) {
    if (!(cause instanceof DOMException)) throw cause;
    throw new Refusal(
      "Penyimpanan di perangkat ini tidak bisa dipakai. Cek apakah masih ada ruang kosong, lalu coba lagi.",
      {},
      { cause },
    );
  }
}

/** Devices keep what an older version of the app saved. */
function upgrade(storage: Storage, version: number) {
  if (version < 3) {
    // Until version 3, the POS sent everything to the server and only kept what
    // had not arrived yet. That was test data.
    const old = storage as unknown as IDBPDatabase;
    for (const name of [...old.objectStoreNames]) old.deleteObjectStore(name);

    storage.createObjectStore("state");
    storage
      .createObjectStore("accounts", { keyPath: "id" })
      .createIndex("username", "username", { unique: true });
    storage
      .createObjectStore("orders", { keyPath: "id" })
      .createIndex("day", "day");
    storage
      .createObjectStore("counts", { keyPath: "id" })
      .createIndex("day", "day");
  }
}

type Names = StoreNames<Tables>[];
export type Step<Stores extends Names> = IDBPTransaction<
  Tables,
  Stores,
  "readwrite"
>;

/**
 * Changes several things at once: all of them, or none if something goes wrong
 * halfway. Only wait for the storage inside, because a transaction ends as soon
 * as it has nothing to do.
 */
export async function inOneStep<Stores extends Names, Result>(
  storage: Storage,
  stores: Stores,
  work: (step: Step<Stores>) => Promise<Result>,
): Promise<Result> {
  const step = storage.transaction(stores, "readwrite", {
    durability: "strict",
  });
  const done = step.done;
  done.catch(() => {});
  let result: Result;
  try {
    result = await work(step);
  } catch (error) {
    step.abort();
    throw error;
  }
  await done;
  return result;
}

export const readState = <Key extends keyof State>(key: Key) =>
  withStorage(
    (storage) => storage.get("state", key) as Promise<State[Key] | undefined>,
  );

export const saveState = <Key extends keyof State>(
  key: Key,
  value: State[Key],
) =>
  withStorage((storage) =>
    inOneStep(storage, ["state"], (step) =>
      step.objectStore("state").put(value, key),
    ),
  );
