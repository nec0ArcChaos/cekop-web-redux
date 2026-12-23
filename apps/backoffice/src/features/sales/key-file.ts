import type { CashierKeyInput } from "@cerita-kopi/api";

/** A key file is a few hundred bytes. */
const MOST_BYTES = 10_000;

/** What the back office needs from the key file of the POS. */
export type KeyFile = Pick<CashierKeyInput, "code" | "publicKey">;

/**
 * Reads the file from "Kunci kasir" on Data in the POS. The server checks the key
 * itself, this only tells people early that they chose another file.
 */
export function readKeyFile(text: string): KeyFile | { mistake: string } {
  const notOurs = {
    mistake:
      "Ini bukan file kunci kasir. Pilih file kunci-kasir-....json dari POS.",
  };
  if (text.length > MOST_BYTES) return notOurs;
  let found: unknown;
  try {
    found = JSON.parse(text);
  } catch {
    return notOurs;
  }
  if (typeof found !== "object" || found === null) return notOurs;
  const { type, version, id, publicKey } = found as Record<string, unknown>;
  if (type !== "cerita-kopi/kunci-kasir") return notOurs;
  if (version !== 1)
    return {
      mistake:
        "File kunci ini dari POS yang lebih baru. Perbarui back office dulu.",
    };
  if (typeof id !== "string" || typeof publicKey !== "string")
    return { mistake: "File kunci ini rusak. Unduh lagi dari POS." };
  return { code: id, publicKey };
}
