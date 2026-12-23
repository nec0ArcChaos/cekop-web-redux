/// <reference types="node" />
import { DatabaseSync } from "node:sqlite";
import { vi } from "vitest";
import type { Driver } from "../features/storage/driver.ts";

/** The same SQL as on the tablet, with the SQLite of Node, in memory. */
export function memoryDriver(database = new DatabaseSync(":memory:")): Driver {
  return {
    execute: async (sql) => {
      database.exec(sql);
    },
    run: async (sql, values = []) => {
      database.prepare(sql).run(...values);
    },
    all: async <Row extends object>(sql: string, values: unknown[] = []) =>
      database.prepare(sql).all(...(values as never[])) as Row[],
    begin: async () => {
      database.exec("BEGIN");
    },
    commit: async () => {
      database.exec("COMMIT");
    },
    rollback: async () => {
      database.exec("ROLLBACK");
    },
  };
}

let shared: DatabaseSync | undefined;

/** Takes the place of the plugin, see setup.ts. */
export async function openDatabase(): Promise<Driver> {
  shared ??= new DatabaseSync(":memory:");
  return memoryDriver(shared);
}

/** Like a new tablet. The tables stay, and their changes, see schema.ts. */
export function emptyDatabase() {
  if (!shared) return;
  const tables = shared
    .prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT IN ('schema_changes') AND name NOT LIKE 'sqlite_%'",
    )
    .all() as { name: string }[];
  for (const { name } of tables) shared.exec(`DELETE FROM ${name}`);
}

/** Like a full disk: everything fails, until the mocks are restored. */
export function breakDatabase() {
  const full = () => {
    throw new Error("database or disk is full");
  };
  vi.spyOn(DatabaseSync.prototype, "exec").mockImplementation(full);
  vi.spyOn(DatabaseSync.prototype, "prepare").mockImplementation(full);
}
