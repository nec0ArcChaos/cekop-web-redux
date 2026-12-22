import { queryOptions } from "@tanstack/react-query";
import { toBase64 } from "../../lib/base64.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";

/**
 * Signs the sales files of this tablet, so that the back office can tell when
 * someone changed one. The private key cannot be read, also not by the app, so
 * it never leaves the tablet and is not in a backup. A new tablet gets its own.
 */
export type CashierKey = {
  /** Such as "1A2B-3C4D-5E6F-7A8B", for people to compare. */
  id: string;
  privateKey: CryptoKey;
  /** SubjectPublicKeyInfo, in base64. The back office checks with it. */
  publicKey: string;
  createdAt: Date;
};

const algorithm = { name: "ECDSA", namedCurve: "P-256" } as const;
const signing = { name: "ECDSA", hash: "SHA-256" } as const;

export const cashierKeyQuery = queryOptions({
  queryKey: ["cashier-key"],
  queryFn: cashierKey,
});

/** The key of this tablet. The first time, it is made. */
export async function cashierKey(): Promise<CashierKey> {
  const saved = await withStorage(
    (storage) =>
      storage.get("state", "cashierKey") as Promise<CashierKey | undefined>,
  );
  if (saved) return saved;

  const made = await makeKey();
  return withStorage((storage) =>
    inOneStep(storage, ["state"], async (step) => {
      const state = step.objectStore("state");
      // Another page can have made one meanwhile.
      const first = (await state.get("cashierKey")) as CashierKey | undefined;
      if (first) return first;
      await state.put(made, "cashierKey");
      return made;
    }),
  );
}

async function makeKey(): Promise<CashierKey> {
  const pair = await crypto.subtle.generateKey(algorithm, false, [
    "sign",
    "verify",
  ]);
  const spki = new Uint8Array(
    await crypto.subtle.exportKey("spki", pair.publicKey),
  );
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", spki));
  const hex = [...digest.slice(0, 8)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return {
    id: hex.match(/.{4}/g)!.join("-"),
    privateKey: pair.privateKey,
    publicKey: toBase64(spki),
    createdAt: new Date(),
  };
}

const encoder = new TextEncoder();

/** The signature in base64: r and s of 32 bytes each, one after the other. */
export async function sign(key: CashierKey, text: string): Promise<string> {
  const signature = await crypto.subtle.sign(
    signing,
    key.privateKey,
    encoder.encode(text),
  );
  return toBase64(new Uint8Array(signature));
}

/** The file to register in the back office. It holds nothing secret. */
export const keyFile = ({ id, publicKey, createdAt }: CashierKey) =>
  JSON.stringify(
    {
      type: "cerita-kopi/kunci-kasir",
      version: 1,
      id,
      algorithm: "ECDSA P-256 SHA-256",
      publicKey,
      createdAt: createdAt.toISOString(),
    },
    null,
    2,
  );

export const keyFileName = ({ id }: CashierKey) =>
  `kunci-kasir-${id.slice(0, 9)}.json`;
