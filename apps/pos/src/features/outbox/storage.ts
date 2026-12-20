import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { emptyOrder, type Order } from "../order/order.ts";
import type { Cancellation, PaidOrder, PastOrder } from "../payment/payment.ts";

/** What is on the screen: an order, or the receipt of the last one. */
export type Till = { order: Order; paid?: PaidOrder };

/**
 * The server does not have all of it yet. Once it is `sent`, only its
 * cancellation is waiting.
 */
export type WaitingOrder = (
  (PaidOrder & { sent?: false }) | (PastOrder & { sent: true })
) & {
  cancellation?: Cancellation;
  /** Why the server did not take it. */
  refused?: string;
};

// Not in localStorage, because a browser can lose the last minute of that when
// the app is forced to close.
interface Tables extends DBSchema {
  answers: { key: string; value: unknown };
  till: { key: "till"; value: Till };
  waiting: { key: string; value: WaitingOrder };
}

type Work<Result> = (storage: IDBPDatabase<Tables>) => Promise<Result>;

let latest: Promise<unknown> = Promise.resolve();

/**
 * Does one thing after the other. Otherwise, an order from a moment ago could be
 * saved over the one that is on the screen now.
 */
function withStorage<Result>(work: Work<Result>): Promise<Result> {
  const result = latest.then(() => connect(work));
  latest = result.catch(() => {});
  return result;
}

/**
 * Connects again every time, because Android can end a connection of an app that
 * is in the background.
 */
async function connect<Result>(work: Work<Result>): Promise<Result> {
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

export const saveCancellation = (
  order: PastOrder,
  cancellation: Cancellation,
) =>
  changeWaiting(order.id, (waiting) => ({
    // If it is not waiting any more, the server has it.
    ...(waiting ?? { ...order, sent: true }),
    cancellation,
    refused: undefined,
  }));

export const saveRefusal = ({ id }: WaitingOrder, refused: string) =>
  changeWaiting(id, (waiting) => waiting && { ...waiting, refused });

/** Only once the server has it. */
export const removeSent = ({ id, cancellation }: WaitingOrder) =>
  changeWaiting(id, (waiting) =>
    // Someone can have cancelled it while it was on its way.
    waiting?.cancellation && !cancellation
      ? { ...waiting, sent: true }
      : undefined,
  );

/** Replaces an order in one step, or removes it if nothing is left to send. */
const changeWaiting = (
  id: string,
  change: (waiting: WaitingOrder | undefined) => WaitingOrder | undefined,
) =>
  withStorage(async (storage) => {
    const { store, done } = storage.transaction("waiting", "readwrite", {
      durability: "strict",
    });
    const changed = change(await store.get(id));
    await Promise.all([changed ? store.put(changed) : store.delete(id), done]);
  });
