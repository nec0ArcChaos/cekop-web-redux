import type { CashierKey } from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { dika, heading, openPage } from "../../test/app.tsx";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";

const tablet: CashierKey = {
  id: 4,
  code: "910C-75D1-2EC7-8E8D",
  name: "Tablet kasir",
  addedBy: "Dika",
  addedAt: "2026-12-13T03:00:00Z",
};

/** What "Kunci kasir" on Data in the POS gives out. */
const keyFile = (other: Record<string, unknown> = {}) =>
  JSON.stringify({
    type: "cerita-kopi/kunci-kasir",
    version: 1,
    id: "1A2B-3C4D-5E6F-7A8B",
    algorithm: "ECDSA P-256 SHA-256",
    publicKey: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE",
    createdAt: "2026-12-14T02:00:00.000Z",
    ...other,
  });

const choose = async (text: string) => {
  await userEvent.upload(
    await screen.findByLabelText("Pilih file kunci"),
    new File([text], "kunci-kasir-1A2B-3C4D.json"),
  );
};

const textOf = ({ textContent }: Element) => textContent.replace(/\s/g, " ");

test("registers the key of a tablet", async () => {
  answer("GET /api/cashier-keys", { body: [] });
  openPage("/penjualan/kunci-kasir", dika);
  await screen.findByText(/^Belum ada\. Daftarkan kunci dari tablet kasir/);

  await choose(keyFile());
  expect(screen.getByText("1A2B-3C4D-5E6F-7A8B")).toBeTruthy();
  const name = await screen.findByRole<HTMLInputElement>("textbox", {
    name: "Nama tablet",
  });
  expect(name.value).toBe("Tablet kasir");

  answer("POST /api/cashier-keys", { status: 204 });
  answer("GET /api/cashier-keys", { body: [tablet] });
  await userEvent.clear(name);
  await userEvent.type(name, "Tablet depan{Enter}");
  await screen.findByText("Kunci kasir terdaftar.");
  expect(sentTo("POST /api/cashier-keys")).toEqual({
    code: "1A2B-3C4D-5E6F-7A8B",
    publicKey: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE",
    name: "Tablet depan",
  });
  const [row] = within(
    (await heading("Terdaftar")).closest("section") as HTMLElement,
  ).getAllByRole("listitem");
  expect(textOf(row)).toBe(
    "Tablet kasir910C-75D1-2EC7-8E8DDidaftarkan oleh Dika, 13 Des jam 10:00Hapus",
  );
});

test("says what the server thinks of the key", async () => {
  answer("GET /api/cashier-keys", { body: [tablet] });
  refuse("POST /api/cashier-keys", 409, "Kunci kasir ini sudah terdaftar.");
  openPage("/penjualan/kunci-kasir", dika);
  await choose(keyFile());
  await userEvent.click(
    await screen.findByRole("button", { name: "Daftarkan" }),
  );
  await screen.findByText("Kunci kasir ini sudah terdaftar.");
});

test.each([
  ["another file", "halo", "Ini bukan file kunci kasir."],
  [
    "a backup",
    keyFile({ type: "cerita-kopi/cadangan-kasir" }),
    "Ini bukan file kunci kasir.",
  ],
  [
    "a newer POS",
    keyFile({ version: 2 }),
    "File kunci ini dari POS yang lebih baru.",
  ],
  ["a broken file", keyFile({ publicKey: 7 }), "File kunci ini rusak."],
])("refuses %s", async (_, text, message) => {
  answer("GET /api/cashier-keys", { body: [] });
  openPage("/penjualan/kunci-kasir", dika);
  await choose(text);
  expect((await screen.findByRole("alert")).textContent).toMatch(
    new RegExp(`^${message.replace(".", "\\.")}`),
  );
  expect(screen.queryByRole("button", { name: "Daftarkan" })).toBeNull();
});

test("removes a key", async () => {
  answer("GET /api/cashier-keys", { body: [tablet] });
  answer("DELETE /api/cashier-keys/4", { status: 204 });
  openPage("/penjualan/kunci-kasir", dika);
  const remove = await screen.findByRole("button", { name: "Hapus" });
  answer("GET /api/cashier-keys", { body: [] });
  await userEvent.click(remove);
  await screen.findByText(/^Belum ada\./);
  expect(requestCount("DELETE /api/cashier-keys/4")).toBe(1);
});
