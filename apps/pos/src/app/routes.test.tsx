import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { readSession } from "../features/accounts/accounts.ts";
import { readState } from "../features/storage/storage.ts";
import {
  dika,
  openApp,
  PASSWORD,
  sari,
  seedAccounts,
  seedMenu,
} from "../test/seed.tsx";

const heading = (name: string | RegExp) =>
  screen.findByRole("heading", { name });
const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const type = async (label: string | RegExp, text: string) =>
  userEvent.type(await screen.findByLabelText(label), text);
async function logOut() {
  await tap("Keluar");
  await tap("Ya, keluar");
}

test("starts with an admin account and a recovery code", async () => {
  openApp();
  await heading("Siapkan kasir");
  await type("Nama", " Dika  Pratama ");
  await type("Username", "Dika");
  await type(/^Password/, "pendek");
  await tap("Buat akun admin");
  await screen.findByText("Minimal 10 karakter.");
  await userEvent.clear(screen.getByLabelText(/^Password/));
  await type(/^Password/, PASSWORD);
  await tap("Buat akun admin");

  await heading("Simpan kode pemulihan");
  const code = screen.getByLabelText(/^Kode pemulihan/).textContent;
  expect(code).toMatch(/^([2-9A-HJ-NP-Z]{4}-){3}[2-9A-HJ-NP-Z]{4}$/);
  // Only a hash of it is kept.
  expect(JSON.stringify(await readState("recovery"))).not.toContain(
    code.replaceAll("-", ""),
  );
  await tap("Sudah saya simpan");

  await heading("Belum ada menu");
  expect(screen.getByRole("link", { name: "Impor menu" })).toBeTruthy();
  expect(screen.getByText("Dika Pratama")).toBeTruthy();
  expect(screen.getByText("Admin")).toBeTruthy();
  const { account } = await readSession();
  expect(account).toMatchObject({ username: "dika", role: "admin" });
});

test("logs in and out", async () => {
  await seedAccounts();
  await seedMenu();
  openApp();
  await heading("Masuk ke kasir");
  await type("Username", "SARI ");
  await type("Password", "salah sekali");
  await tap("Masuk");
  await screen.findByText("Username atau password salah.");

  await userEvent.clear(screen.getByLabelText("Password"));
  await type("Password", PASSWORD);
  await tap("Masuk");
  await heading("Menu");
  expect(screen.getByText("Barista")).toBeTruthy();
  // Only for admins.
  expect(screen.queryByRole("link", { name: "Akun" })).toBeNull();

  await logOut();
  await heading("Masuk ke kasir");
  expect((await readSession()).account).toBeNull();
});

test("asks before it logs out", async () => {
  await seedAccounts([dika, sari], sari);
  await seedMenu();
  openApp();
  await heading("Menu");
  await tap("Keluar");
  await heading("Keluar dari kasir?");
  expect(screen.getByText("sari")).toBeTruthy();
  expect(screen.getByText(/hanya admin yang bisa menggantinya/)).toBeTruthy();
  await tap("Batal");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect((await readSession()).account).toMatchObject({ username: "sari" });
  expect(screen.getByRole("heading", { name: "Menu" })).toBeTruthy();
});

test("reminds an admin of the recovery code when logging out", async () => {
  await seedAccounts([dika, sari], dika);
  openApp();
  await tap("Keluar");
  await screen.findByText(/kamu perlu kode pemulihan/);
});

test("starts the next one on the till", async () => {
  await seedAccounts([dika, sari], dika);
  await seedMenu();
  const router = openApp("/akun");
  await heading("Akun");
  await logOut();
  await heading("Masuk ke kasir");
  expect(router.state.location.pathname).toBe("/");
});

test("waits after too many wrong passwords", async () => {
  // An hour ago, so that the pause is over for the next tests.
  vi.useFakeTimers({
    toFake: ["Date"],
    now: Date.now() - 3_600_000,
    shouldAdvanceTime: true,
  });
  await seedAccounts();
  openApp();
  await heading("Masuk ke kasir");
  await type("Username", "sari");
  for (let i = 0; i < 5; i++) {
    await type("Password", "salah sekali");
    await tap("Masuk");
    await screen.findByText("Username atau password salah.");
    await userEvent.clear(screen.getByLabelText("Password"));
  }
  await type("Password", PASSWORD);
  await tap("Masuk");
  await screen.findByText(/^Terlalu sering salah/);
});

test("does not let in an account that was switched off", async () => {
  await seedAccounts([dika, { ...sari, active: false }]);
  openApp();
  await type("Username", "sari");
  await type("Password", PASSWORD);
  await tap("Masuk");
  await screen.findByText(/^Akun ini sudah dinonaktifkan/);
});

test("lets an admin in again with the recovery code", async () => {
  openApp();
  await type("Nama", "Dika");
  await type("Username", "dika");
  await type(/^Password/, PASSWORD);
  await tap("Buat akun admin");
  await heading("Simpan kode pemulihan");
  const code = screen.getByLabelText(/^Kode pemulihan/).textContent;
  await tap("Sudah saya simpan");
  await logOut();

  await tap("Pakai kode pemulihan");
  await heading("Pulihkan akun admin");
  await type("Username", "dika");
  await type("Kode pemulihan", "AAAA-BBBB-CCCC-DDDD");
  await type("Password baru", "password yang baru");
  await tap("Pulihkan");
  await screen.findByText("Kode pemulihan ini salah.");

  const field = screen.getByLabelText("Kode pemulihan");
  await userEvent.clear(field);
  await userEvent.type(field, code.toLowerCase().replaceAll("-", " "));
  await tap("Pulihkan");
  await heading("Simpan kode pemulihan");
  const next = screen.getByLabelText(/^Kode pemulihan/).textContent;
  expect(next).not.toBe(code);
  await tap("Sudah saya simpan");
  await heading("Belum ada menu");

  // The new password works, and the old code no longer does.
  await logOut();
  await type("Username", "dika");
  await type("Password", "password yang baru");
  await tap("Masuk");
  await heading("Belum ada menu");
  await logOut();
  await tap("Pakai kode pemulihan");
  await type("Username", "dika");
  await type("Kode pemulihan", code);
  await type("Password baru", "password lain lagi");
  await tap("Pulihkan");
  await screen.findByText("Kode pemulihan ini salah.");
});

test("tells a barista to ask for a menu", async () => {
  await seedAccounts([dika, sari], sari);
  openApp();
  await heading("Belum ada menu");
  expect(screen.getByText(/^Minta admin mengimpor menu/)).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Impor menu" })).toBeNull();
});

test("keeps the admin pages for admins", async () => {
  await seedAccounts([dika, sari], sari);
  openApp("/akun");
  await heading("Khusus admin");
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "Menu" })).toBeNull(),
  );
});
