import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import type { Driver } from "./driver.ts";

/**
 * The changes to the tables, in order. A tablet keeps which ones it has done.
 * Add a new change at the end, and never edit one that a tablet may have done.
 */
const changes: string[][] = [
  [
    "CREATE TABLE state (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    "CREATE TABLE accounts (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, value TEXT NOT NULL)",
    "CREATE TABLE orders (id TEXT PRIMARY KEY, day TEXT NOT NULL, value TEXT NOT NULL)",
    "CREATE INDEX orders_day ON orders (day)",
    "CREATE TABLE counts (id TEXT PRIMARY KEY, day TEXT NOT NULL, value TEXT NOT NULL)",
    "CREATE INDEX counts_day ON counts (day)",
  ],
  [
    "CREATE TABLE bills (id TEXT PRIMARY KEY, day TEXT NOT NULL, value TEXT NOT NULL)",
    "CREATE INDEX bills_day ON bills (day)",
  ],
];

/** Brings the tables up to date, one change after the other. */
export async function migrate(driver: Driver) {
  await driver.execute(
    "CREATE TABLE IF NOT EXISTS schema_changes (number INTEGER PRIMARY KEY, done_at TEXT NOT NULL)",
  );
  const [{ done }] = await driver.all<{ done: number }>(
    "SELECT count(*) AS done FROM schema_changes",
  );
  if (done > changes.length)
    throw new Refusal(
      "Data di tablet ini dari versi kasir yang lebih baru. Pasang versi terbaru aplikasi ini.",
    );

  for (let number = done + 1; number <= changes.length; number++) {
    await driver.begin();
    try {
      for (const statement of changes[number - 1])
        await driver.execute(statement);
      await driver.run(
        "INSERT INTO schema_changes (number, done_at) VALUES (?, ?)",
        [number, new Date().toISOString()],
      );
      await driver.commit();
    } catch (error) {
      await driver.rollback().catch(() => {});
      throw error;
    }
  }
}
