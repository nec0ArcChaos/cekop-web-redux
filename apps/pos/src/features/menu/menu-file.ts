import { readFile } from "@cerita-kopi/excel/format.ts";
import { menuFormat } from "@cerita-kopi/excel/menu.ts";
import { itemName } from "@cerita-kopi/ui/menu/item-name.ts";
import type { MenuItem } from "./menu.ts";

/**
 * Reads the menu file of the back office. Only what is sold comes to the till,
 * and every row needs its code, because the back office counts sales by it.
 */
export function readMenu(bytes: Uint8Array) {
  const read = readFile(menuFormat, bytes);
  const mistakes = [...read.mistakes];
  const items: MenuItem[] = [];
  const lines = new Map<string, number>();

  for (const row of read.rows) {
    if (row.active !== true) continue;
    const code = String(row.code ?? "")
      .trim()
      .toUpperCase();
    const at = `Baris ${row.line}, kolom Kode:`;
    const before = lines.get(code);
    if (!code) {
      mistakes.push(
        `${at} Wajib diisi. Impor file ini di back office terlebih dahulu, lalu unduh lagi agar semua menu memiliki kode.`,
      );
    } else if (!/^M-\d{4,}$/.test(code)) {
      mistakes.push(`${at} Bukan kode dari back office, seperti M-0012.`);
    } else if (before) {
      mistakes.push(`${at} Kode ini sudah dipakai di baris ${before}.`);
    } else {
      lines.set(code, row.line);
      items.push({
        code,
        category: String(row.category),
        product: String(row.product),
        variant: String(row.variant ?? ""),
        price: Number(row.price),
      });
    }
  }

  if (!mistakes.length && !items.length)
    mistakes.push("Tidak ada menu yang dijual di file ini.");
  return { items, mistakes: mistakes.sort((a, b) => lineOf(a) - lineOf(b)) };
}

/** Mistakes about the whole file come first. */
const lineOf = (mistake: string) =>
  Number(/^Baris (\d+)/.exec(mistake)?.[1] ?? 0);

/** What changes on the till, one line each, such as "Latte, Panas: Rp 22.000 jadi Rp 23.000". */
export type MenuChanges = {
  added: string[];
  repriced: string[];
  moved: string[];
  removed: string[];
  /** These cannot be sold yet. */
  unpriced: string[];
};

export function compareMenus(
  before: MenuItem[],
  after: MenuItem[],
  formatPrice: (price: number) => string,
): MenuChanges {
  const old = new Map(before.map((item) => [item.code, item]));
  const codes = new Set(after.map(({ code }) => code));
  const changes: MenuChanges = {
    added: [],
    repriced: [],
    moved: [],
    removed: before
      .filter(({ code }) => !codes.has(code))
      .map(({ product, variant }) => itemName(product, variant)),
    unpriced: [],
  };

  for (const item of after) {
    const name = itemName(item.product, item.variant);
    const was = old.get(item.code);
    if (item.price === 0) changes.unpriced.push(name);
    if (!was) {
      changes.added.push(`${name}, di ${item.category}`);
      continue;
    }
    const oldName = itemName(was.product, was.variant);
    if (oldName !== name) changes.moved.push(`${name}: sebelumnya ${oldName}`);
    if (was.category !== item.category)
      changes.moved.push(
        `${name}: pindah dari ${was.category} ke ${item.category}`,
      );
    if (was.price !== item.price)
      changes.repriced.push(
        `${name}: ${formatPrice(was.price)} menjadi ${formatPrice(item.price)}`,
      );
  }
  return changes;
}
