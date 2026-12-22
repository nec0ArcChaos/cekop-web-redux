import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { openDB } from "idb";
import { expect, test } from "vitest";
import { inOneStep, readState, saveState, withStorage } from "./storage.ts";

test("drops what the POS kept while it sent everything to the server", async () => {
  const old = await openDB("pos", 2, {
    upgrade(storage) {
      storage.createObjectStore("answers");
      storage.createObjectStore("till");
      storage.createObjectStore("waiting", { keyPath: "id" });
      storage.createObjectStore("counts", { keyPath: "id" });
    },
  });
  await old.put("answers", { name: "Sari" }, "me");
  old.close();

  const names = await withStorage(async (storage) => [
    ...storage.objectStoreNames,
  ]);
  expect(names.sort()).toEqual(["accounts", "counts", "orders", "state"]);
  expect(await readState("till")).toBeUndefined();
});

test("changes nothing if a step goes wrong halfway", async () => {
  await saveState("soldOut", ["M-0011"]);
  const failing = withStorage((storage) =>
    inOneStep(storage, ["state"], async (step) => {
      await step.objectStore("state").put([], "soldOut");
      throw new Refusal("Ada yang salah.");
    }),
  );
  await expect(failing).rejects.toThrow("Ada yang salah.");
  expect(await readState("soldOut")).toEqual(["M-0011"]);
});
