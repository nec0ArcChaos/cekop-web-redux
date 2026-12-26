import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import type { Account } from "../accounts/accounts.ts";
import type { Secret } from "../accounts/secrets.ts";
import type { Bill } from "../bills/bill.ts";
import type { CashRecord } from "../cash/counts.ts";
import type { CashierKey } from "../cashier-key/cashier-key.ts";
import type { Menu } from "../menu/menu.ts";
import type { Till } from "../order/till.ts";
import type { PaidOrder } from "../payment/payment.ts";
import type { Driver, Value } from "./driver.ts";
import { migrate } from "./schema.ts";
import { openDatabase } from "./sqlite.ts";
import { decode, encode } from "./values.ts";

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

/** The rows of each table, by their id. */
type Rows = {
  accounts: Account;
  /** Not paid yet, or cancelled before that. */
  bills: Bill;
  orders: PaidOrder;
  counts: CashRecord;
};
type Table = keyof Rows;

/** Each table has one more column to look rows up by. */
const searchable = {
  accounts: "username",
  bills: "day",
  orders: "day",
  counts: "day",
} as const satisfies Record<Table, string>;

/** Reading, which can happen at any time. */
export type Storage = {
  state<Key extends keyof State>(key: Key): Promise<State[Key] | undefined>;
  get<T extends Table>(table: T, id: string): Promise<Rows[T] | undefined>;
  all<T extends Table>(table: T): Promise<Rows[T][]>;
  ids(table: Table): Promise<string[]>;
  count(table: Table): Promise<number>;
  /** The rows with this value. */
  where<T extends Table>(
    table: T,
    column: (typeof searchable)[T],
    value: string,
  ): Promise<Rows[T][]>;
  /** The first row with this value. */
  find<T extends Table>(
    table: T,
    column: (typeof searchable)[T],
    value: string,
  ): Promise<Rows[T] | undefined>;
  /** The days that have rows, the earliest first. */
  days(table: "orders" | "counts"): Promise<string[]>;
};

/** Changing, which only happens in `inOneStep`. */
export type Step = Storage & {
  setState<Key extends keyof State>(key: Key, value: State[Key]): Promise<void>;
  removeState(key: keyof State): Promise<void>;
  /** Fails if the id, or the username of an account, is taken already. */
  add<T extends Table>(table: T, row: Rows[T]): Promise<void>;
  addAll<T extends Table>(table: T, rows: Rows[T][]): Promise<void>;
  put<T extends Table>(table: T, row: Rows[T]): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  clear(table: Table): Promise<void>;
};

let latest: Promise<unknown> = Promise.resolve();

/**
 * Does one thing after the other. Otherwise, an order from a moment ago could be
 * saved over the one that is on the screen now.
 */
function queue<Result>(work: (driver: Driver) => Promise<Result>) {
  const result = latest.then(() => use(work));
  latest = result.catch(() => {});
  return result;
}

/** Resolves once everything that was asked so far is done. */
export const settled = () => latest;

export const withStorage = <Result>(
  work: (storage: Storage) => Promise<Result>,
) => queue((driver) => work(tables(driver)));

/**
 * Changes several things at once: all of them, or none if something goes wrong
 * halfway.
 */
export const inOneStep = <Result>(work: (step: Step) => Promise<Result>) =>
  queue(async (driver) => {
    await driver.begin();
    try {
      const result = await work(tables(driver));
      await driver.commit();
      return result;
    } catch (error) {
      await driver.rollback().catch(() => {});
      throw error;
    }
  });

export const readState = <Key extends keyof State>(key: Key) =>
  withStorage((storage) => storage.state(key));

export const saveState = <Key extends keyof State>(
  key: Key,
  value: State[Key],
) => inOneStep((step) => step.setState(key, value));

/** Marks what went wrong in the database itself, not in what the app asked. */
class Broken extends Error {}

async function use<Result>(work: (driver: Driver) => Promise<Result>) {
  try {
    return await work(await database());
  } catch (cause) {
    if (!(cause instanceof Broken)) throw cause;
    // Opens it again next time, in case Android closed it.
    opened = undefined;
    throw new Refusal(
      "Penyimpanan di perangkat ini tidak bisa dipakai. Periksa apakah masih ada ruang kosong, lalu coba lagi.",
      {},
      { cause },
    );
  }
}

let opened: Promise<Driver> | undefined;

function database() {
  opened ??= (async () => {
    let driver: Driver;
    try {
      driver = guarded(await openDatabase());
    } catch (cause) {
      throw new Broken("The database did not open.", { cause });
    }
    await migrate(driver);
    return driver;
  })();
  return opened;
}

/** Errors of the driver become `Broken`. */
function guarded(driver: Driver): Driver {
  const guard =
    <Args extends unknown[], Result>(
      call: (...args: Args) => Promise<Result>,
    ) =>
    async (...args: Args) => {
      try {
        return await call(...args);
      } catch (cause) {
        throw new Broken("The database refused.", { cause });
      }
    };
  return {
    execute: guard((sql: string) => driver.execute(sql)),
    run: guard((sql: string, values?: Value[]) => driver.run(sql, values)),
    all: guard((sql: string, values?: Value[]) =>
      driver.all(sql, values),
    ) as Driver["all"],
    begin: guard(() => driver.begin()),
    commit: guard(() => driver.commit()),
    rollback: guard(() => driver.rollback()),
  };
}

// Big enough to be quick, and far below the limit of values per statement.
const ROWS_PER_INSERT = 100;

function tables(driver: Driver): Step {
  const rows = async <Row>(sql: string, values: Value[] = []) =>
    (await driver.all<{ value: string }>(sql, values)).map(({ value }) =>
      decode<Row>(value),
    );

  const insert = async <T extends Table>(
    table: T,
    list: Rows[T][],
    onConflict = "",
  ) => {
    const column = searchable[table];
    for (let start = 0; start < list.length; start += ROWS_PER_INSERT) {
      const chunk = list.slice(start, start + ROWS_PER_INSERT);
      await driver.run(
        `INSERT INTO ${table} (id, ${column}, value) VALUES ${chunk.map(() => "(?, ?, ?)").join(", ")}${onConflict}`,
        chunk.flatMap((row) => [
          row.id,
          (row as unknown as Record<string, string>)[column],
          encode(row),
        ]),
      );
    }
  };

  return {
    state: async (key) =>
      (
        await rows<State[typeof key]>("SELECT value FROM state WHERE key = ?", [
          key,
        ])
      )[0],
    get: async (table, id) =>
      (
        await rows<Rows[typeof table]>(
          `SELECT value FROM ${table} WHERE id = ?`,
          [id],
        )
      )[0],
    all: (table) => rows(`SELECT value FROM ${table} ORDER BY id`),
    ids: async (table) =>
      (
        await driver.all<{ id: string }>(`SELECT id FROM ${table} ORDER BY id`)
      ).map(({ id }) => id),
    count: async (table) =>
      (
        await driver.all<{ count: number }>(
          `SELECT count(*) AS count FROM ${table}`,
        )
      )[0].count,
    where: (table, column, value) =>
      rows(`SELECT value FROM ${table} WHERE ${column} = ? ORDER BY id`, [
        value,
      ]),
    find: async (table, column, value) =>
      (
        await rows<Rows[typeof table]>(
          `SELECT value FROM ${table} WHERE ${column} = ? ORDER BY id LIMIT 1`,
          [value],
        )
      )[0],
    days: async (table) =>
      (
        await driver.all<{ day: string }>(
          `SELECT DISTINCT day FROM ${table} ORDER BY day`,
        )
      ).map(({ day }) => day),

    setState: (key, value) =>
      driver.run(
        "INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        [key, encode(value)],
      ),
    removeState: (key) => driver.run("DELETE FROM state WHERE key = ?", [key]),
    add: (table, row) => insert(table, [row]),
    addAll: (table, list) => insert(table, list),
    put: (table, row) =>
      insert(
        table,
        [row],
        ` ON CONFLICT (id) DO UPDATE SET ${searchable[table]} = excluded.${searchable[table]}, value = excluded.value`,
      ),
    remove: (table, id) =>
      driver.run(`DELETE FROM ${table} WHERE id = ?`, [id]),
    clear: (table) => driver.run(`DELETE FROM ${table}`),
  };
}
