import { queryOptions } from "@tanstack/react-query";
import { fromBase64, toBase64 } from "../../lib/base64.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";

/**
 * Signs the sales files of this tablet, so that the back office can tell when
 * someone changed one. The private key never leaves the tablet: it is not in a
 * backup or any other file, and Android does not back up the app either (see
 * android/app/src/main/AndroidManifest.xml). A new tablet gets its own.
 */
export type CashierKey = {
  /** Such as "1A2B-3C4D-5E6F-7A8B", for people to compare. */
  id: string;
  /** PKCS #8, in base64. Only `sign` reads it. */
  privateKey: string;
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
  const saved = await withStorage((storage) => storage.state("cashierKey"));
  if (saved) return saved;

  const made = await makeKey();
  return inOneStep(async (step) => {
    // Another page can have made one meanwhile.
    const first = await step.state("cashierKey");
    if (first) return first;
    await step.setState("cashierKey", made);
    return made;
  });
}

async function makeKey(): Promise<CashierKey> {
  // Extractable once, to keep it in the database. See `sign`.
  const pair = await crypto.subtle.generateKey(algorithm, true, [
    "sign",
    "verify",
  ]);
  const pkcs8 = new Uint8Array(
    await crypto.subtle.exportKey("pkcs8", pair.privateKey),
  );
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
    privateKey: toBase64(pkcs8),
    publicKey: toBase64(spki),
    createdAt: new Date(),
  };
}

const encoder = new TextEncoder();

/** The signature in base64: r and s of 32 bytes each, one after the other. */
export async function sign(key: CashierKey, text: string): Promise<string> {
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    fromBase64(key.privateKey),
    algorithm,
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    signing,
    privateKey,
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
