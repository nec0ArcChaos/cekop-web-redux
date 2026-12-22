/** A password or a code, kept so that nobody can read it back. */
export type Secret = { salt: string; hash: string; iterations: number };

// What OWASP advises for PBKDF2 with SHA-256. It takes about a second on a cheap
// tablet, which is only felt when logging in. Tests would take minutes with it,
// and each secret keeps its own number, so they can use fewer.
const ITERATIONS = import.meta.env.MODE === "test" ? 1_000 : 600_000;

const encoder = new TextEncoder();

export async function hide(text: string): Promise<Secret> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(text, salt, ITERATIONS);
  return { salt: toBase64(salt), hash: toBase64(hash), iterations: ITERATIONS };
}

/** Whether the text is the one that was hidden. */
export async function fits(text: string, secret: Secret): Promise<boolean> {
  const { salt, hash, iterations } = secret;
  const derived = await derive(text, fromBase64(salt), iterations);
  const expected = fromBase64(hash);
  // Every byte is compared, so the time does not tell how much was right.
  let difference = derived.length ^ expected.length;
  for (let i = 0; i < derived.length; i++)
    difference |= derived[i] ^ (expected[i] ?? 0);
  return difference === 0;
}

async function derive(
  text: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(text.normalize("NFC")),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

// 32 characters without 0, O, 1 and I, which look alike on paper.
const CHARACTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** Such as "K7QH-M2XD-9PRT-WZ4C": 80 random bits. */
export function newRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const code = [...bytes].map((byte) => CHARACTERS[byte % 32]).join("");
  return code.match(/.{4}/g)!.join("-");
}

/** Also takes the code in small letters, and with other spaces or dashes. */
export const normalCode = (text: string) =>
  text.toUpperCase().replaceAll(/[^0-9A-Z]/g, "");

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
