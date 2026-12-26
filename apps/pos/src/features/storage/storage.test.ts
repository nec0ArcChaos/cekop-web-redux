import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { expect, test } from "vitest";
import { memoryDriver } from "../../test/memory-database.ts";
import type { CashRecord } from "../cash/counts.ts";
import { migrate } from "./schema.ts";
import { inOneStep, readState, saveState, withStorage } from "./storage.ts";
import { decode, encode } from "./values.ts";

const count = (id: string, day = "2026-12-20"): CashRecord => ({
  id,
  day,
  kind: "opening",
  amount: 100_000,
  note: "",
  by: { id: "dika", name: "Dika" },
  at: new Date("2026-12-20T08:00:00+07:00"),
});

test("makes the tables once", async () => {
  const driver = memoryDriver();
  await migrate(driver);
  await migrate(driver);
  const tables = await driver.all<{ name: string }>(
    "SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name",
  );
  expect(tables.map(({ name }) => name)).toEqual([
    "accounts",
    "bills",
    "counts",
    "orders",
    "schema_changes",
    "state",
  ]);
  const done = await driver.all("SELECT number FROM schema_changes");
  expect(done).toHaveLength(2);
});

test("adds what a new version needs, and keeps the data", async () => {
  const driver = memoryDriver();
  await migrate(driver);
  // As version 0.2.2 left it.
  await driver.execute("DROP TABLE bills");
  await driver.run("DELETE FROM schema_changes WHERE number > 1");
  await driver.run("INSERT INTO state (key, value) VALUES ('session', 'dika')");
  await migrate(driver);
  expect(await driver.all("SELECT value FROM state")).toMatchObject([
    { value: "dika" },
  ]);
  expect(await driver.all("SELECT id FROM bills")).toEqual([]);
});

test("refuses data of a newer version of the app", async () => {
  const driver = memoryDriver();
  await migrate(driver);
  await driver.run(
    "INSERT INTO schema_changes (number, done_at) VALUES (99, 'later')",
  );
  await expect(migrate(driver)).rejects.toThrow("versi kasir yang lebih baru");
});

test("gives dates back as dates", () => {
  const value = {
    at: new Date("2026-12-23T02:00:00.000Z"),
    items: [{ madeAt: new Date("2026-12-22T15:30:00.000Z") }],
    note: { $date: "only the name", other: 1 },
  };
  const read = decode<typeof value>(encode(value));
  expect(read).toEqual(value);
  expect(read.items[0].madeAt).toBeInstanceOf(Date);
  expect(read.note).toEqual({ $date: "only the name", other: 1 });
});

test("changes nothing if a step goes wrong halfway", async () => {
  await saveState("soldOut", ["M-0011"]);
  const failing = inOneStep(async (step) => {
    await step.setState("soldOut", []);
    throw new Refusal("Ada yang salah.");
  });
  await expect(failing).rejects.toThrow("Ada yang salah.");
  expect(await readState("soldOut")).toEqual(["M-0011"]);
});

test("refuses a row that is there already, and keeps the rest", async () => {
  await inOneStep((step) => step.add("counts", count("a")));
  const twice = inOneStep(async (step) => {
    await step.add("counts", count("b"));
    await step.add("counts", count("a"));
  });
  await expect(twice).rejects.toThrow(
    "Penyimpanan di perangkat ini tidak bisa dipakai",
  );
  expect(await withStorage((storage) => storage.ids("counts"))).toEqual(["a"]);
});

test("adds many rows at once, and finds them by day", async () => {
  const many = Array.from({ length: 250 }, (_, i) =>
    count(String(i).padStart(3, "0"), i % 2 ? "2026-12-21" : "2026-12-20"),
  );
  await inOneStep((step) => step.addAll("counts", many));
  const read = await withStorage(async (storage) => ({
    count: await storage.count("counts"),
    odd: await storage.where("counts", "day", "2026-12-21"),
    days: await storage.days("counts"),
    first: await storage.get("counts", "000"),
  }));
  expect(read.count).toBe(250);
  expect(read.odd).toHaveLength(125);
  expect(read.days).toEqual(["2026-12-20", "2026-12-21"]);
  expect(read.first).toEqual(many[0]);
});
