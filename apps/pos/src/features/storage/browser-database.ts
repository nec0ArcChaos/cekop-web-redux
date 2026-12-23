import initSqlJs from "sql.js";
import wasm from "sql.js/dist/sql-wasm.wasm?url";
import type { Driver } from "./driver.ts";

// For `pnpm dev` in a browser, where the plugin has no file to keep. SQLite runs
// in memory with sql.js, and every change is saved in IndexedDB. The app on the
// tablet never loads this.

const STORE = "pos-sqlite";
const FILE = "pos";

export async function openBrowserDatabase(): Promise<Driver> {
  const SQL = await initSqlJs({ locateFile: () => wasm });
  const database = new SQL.Database(await load());
  return {
    execute: async (sql) => {
      database.exec(sql);
    },
    run: async (sql, values = []) => {
      database.run(sql, values);
    },
    all: async <Row extends object>(sql: string, values = []) => {
      const statement = database.prepare(sql, values);
      const rows: Row[] = [];
      while (statement.step()) rows.push(statement.getAsObject() as Row);
      statement.free();
      return rows;
    },
    begin: async () => {
      database.exec("BEGIN");
    },
    commit: async () => {
      database.exec("COMMIT");
      await save(database.export());
    },
    rollback: async () => {
      database.exec("ROLLBACK");
    },
  };
}

function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(STORE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function load() {
  const store = await openStore();
  try {
    return await new Promise<Uint8Array | undefined>((resolve, reject) => {
      const request = store.transaction("files").objectStore("files").get(FILE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    store.close();
  }
}

async function save(bytes: Uint8Array) {
  const store = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const step = store.transaction("files", "readwrite");
      step.objectStore("files").put(bytes, FILE);
      step.oncomplete = () => resolve();
      step.onerror = () => reject(step.error);
    });
  } finally {
    store.close();
  }
}
