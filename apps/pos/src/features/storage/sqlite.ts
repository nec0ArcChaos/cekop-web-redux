import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
} from "@capacitor-community/sqlite";
import { Capacitor } from "@capacitor/core";
import type { Driver } from "./driver.ts";

/** On Android the file is databases/posSQLite.db, in the folder of the app. */
const NAME = "pos";

const sqlite = new SQLiteConnection(CapacitorSQLite);

/** The database of the app, which only this app can open. */
export async function openDatabase(): Promise<Driver> {
  if (Capacitor.getPlatform() === "web") return openInBrowser();

  const connection = await connect();
  if (!(await connection.isDBOpen()).result) await connection.open();
  // Saved means saved, also when the power goes out right after.
  await connection.execute("PRAGMA synchronous = FULL", false);
  return {
    execute: async (sql) => {
      await connection.execute(sql, false);
    },
    run: async (sql, values = []) => {
      await connection.run(sql, values, false);
    },
    all: async (sql, values = []) =>
      (await connection.query(sql, values)).values ?? [],
    begin: async () => {
      await connection.beginTransaction();
    },
    commit: async () => {
      await connection.commitTransaction();
    },
    rollback: async () => {
      await connection.rollbackTransaction();
    },
  };
}

/**
 * The plugin keeps its connection when the page loads again, but the page has
 * forgotten it by then.
 */
async function connect(): Promise<SQLiteDBConnection> {
  const consistent = (await sqlite.checkConnectionsConsistency()).result;
  const known = (await sqlite.isConnection(NAME, false)).result;
  return consistent && known
    ? sqlite.retrieveConnection(NAME, false)
    : sqlite.createConnection(NAME, false, "no-encryption", 1, false);
}

async function openInBrowser() {
  // Only for `pnpm dev`, so the build of the app does not include it.
  if (!import.meta.env.DEV)
    throw new Error("The POS keeps its data in the Android app.");
  const { openBrowserDatabase } = await import("./browser-database.ts");
  return openBrowserDatabase();
}
