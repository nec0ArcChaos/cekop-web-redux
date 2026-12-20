import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { emptyOrder, type Order } from "../order/order.ts";
import type { PaidOrder } from "../payment/payment.ts";

/** What is on the screen: an order, or the receipt of the last one. */
export type Till = { order: Order; paid?: PaidOrder };

/** The server does not have it yet, or refused it for the reason in here. */
export type WaitingOrder = PaidOrder & { refused?: string };

// Not in localStorage, because a browser can lose the last minute of that when
// the app is forced to close.
interface Tables extends DBSchema {
  answers: { key: string; value: unknown };
  till: { key: "till"; value: Till };
  waiting: { key: string; value: WaitingOrder };
}

/**
 * Connects again every time, because Android can end a connection of an app that
 * is in the background.
 */
async function withStorage<Result>(
  work: (storage: IDBPDatabase<Tables>) => Promise<Result>,
): Promise<Result> {
  try {
    const storage = await openDB<Tables>("pos", 1, {
      upgrade(storage) {
        storage.createObjectStore("answers");
        storage.createObjectStore("till");
        storage.createObjectStore("waiting", { keyPath: "id" });
      },
    });
    try {
      return await work(storage);
    } finally {
      storage.close();
    }
  } catch (cause) {
    throw new Error(
      "Penyimpanan di perangkat ini tidak bisa dipakai. Cek apakah masih ada ruang kosong, lalu coba lagi.",
      { cause },
    );
  }
}

/** An answer of the server that the app needs to open without internet. */
export const readAnswer = (name: string) =>
  withStorage((storage) => storage.get("answers", name));

export const saveAnswer = (name: string, answer: unknown) =>
  withStorage((storage) => storage.put("answers", answer, name));

export const removeAnswer = (name: string) =>
  withStorage((storage) => storage.delete("answers", name));

export const readTill = () =>
  withStorage(
    async (storage): Promise<Till> =>
      (await storage.get("till", "till")) ?? { order: emptyOrder },
  );

export const saveTill = (till: Till) =>
  withStorage((storage) => storage.put("till", till, "till"));

/**
 * Keeps a paid order until the server has it. The order leaves the screen in the
 * same step, so it cannot be paid twice if the app closes halfway.
 */
export const savePaid = (paid: PaidOrder) =>
  withStorage(async (storage) => {
    const change = storage.transaction(["till", "waiting"], "readwrite", {
      durability: "strict",
    });
    await Promise.all([
      change.objectStore("waiting").put(paid),
      change.objectStore("till").put({ order: emptyOrder, paid }, "till"),
      change.done,
    ]);
  });

/** The oldest first. */
export const listWaiting = () =>
  withStorage(async (storage) => {
    const waiting = await storage.getAll("waiting");
    return waiting.sort((a, b) => a.madeAt.getTime() - b.madeAt.getTime());
  });

export const saveRefusal = (order: WaitingOrder, refused: string) =>
  withStorage((storage) => storage.put("waiting", { ...order, refused }));

/** Only once the server has it. */
export const removeSent = (id: string) =>
  withStorage((storage) => storage.delete("waiting", id));
