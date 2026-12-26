import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import {
  dika,
  openApp,
  PASSWORD,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import { listAccounts, logIn, readSession } from "./accounts.ts";

beforeEach(async () => {
  await seedAccounts([dika, sari], dika);
  await seedMenu();
});

const heading = (name: string | RegExp) =>
  screen.findByRole("heading", { name });
const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const follow = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("link", { name }));
const type = async (label: string | RegExp, text: string) =>
  userEvent.type(await screen.findByLabelText(label), text);
const textOf = (element: Element) => element.textContent.replace(/\s/g, " ");
const rows = () => screen.queryAllByRole("listitem").map(textOf);

test("adds a barista who may give discounts", async () => {
  openApp("/akun");
  await screen.findByRole("link", { name: /^Sari/ });
  expect(rows()).toEqual([
    expect.stringMatching(/^Dika.*dika.*Admin/),
    expect.stringMatching(/^Sari.*sari.*Barista/),
  ]);

  await follow("Tambah akun");
  await heading("Tambah akun");
  await type("Nama", "Bayu");
  await type("Username", "SARI");
  await userEvent.click(screen.getByLabelText("Boleh memberi diskon"));
  await type(/^Password/, PASSWORD);
  await tap("Tambah akun");
  await screen.findByText("Username ini sudah dipakai.");

  const username = screen.getByLabelText("Username");
  await userEvent.clear(username);
  await userEvent.type(username, "bayu");
  await tap("Tambah akun");
  await screen.findByRole("link", { name: /^Bayu/ });
  expect(rows()[1]).toMatch(/^Bayu.*bayu.*Boleh memberi diskon.*Barista/);
  expect(await logIn("bayu", PASSWORD)).toMatchObject({
    role: "barista",
    mayDiscount: true,
  });
});

test("changes an account and switches it off", async () => {
  openApp(`/akun/${sari.id}`);
  await heading("Sari");
  const name = screen.getByLabelText("Nama");
  await userEvent.clear(name);
  await userEvent.type(name, "Sari Dewi");
  await userEvent.selectOptions(screen.getByLabelText(/^Peran/), "admin");
  await userEvent.click(screen.getByLabelText("Aktif"));
  await tap("Simpan");
  await screen.findByText("Tersimpan.");

  const [, changed] = await listAccounts();
  expect(changed).toMatchObject({
    name: "Sari Dewi",
    role: "admin",
    active: false,
  });
  await userEvent.click(screen.getAllByRole("link", { name: "Akun" })[0]);
  await screen.findByText("Nonaktif");
});

test("does not let admins lock themselves out", async () => {
  openApp(`/akun/${dika.id}`);
  await heading("Dika");
  expect(screen.queryByLabelText("Aktif")).toBeNull();
  expect(screen.queryByRole("option", { name: "Barista" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Password baru" })).toBeNull();
});

test("gives someone a new password", async () => {
  openApp(`/akun/${sari.id}`);
  await heading("Sari");
  await type("Password baru", "kopi tubruk manis");
  await tap("Simpan password");
  await screen.findByText("Password baru tersimpan.");
  expect(await logIn("sari", "kopi tubruk manis")).toMatchObject({
    name: "Sari",
  });
});

test("changes the own password", async () => {
  await seedAccounts([dika, sari], sari);
  openApp("/akun");
  await follow("Ganti password");
  await heading("Ganti password");
  await type("Password sekarang", "salah sekali");
  await type("Password baru", "kopi tubruk manis");
  await tap("Simpan");
  await screen.findByText("Password ini salah.");

  const current = screen.getByLabelText("Password sekarang");
  await userEvent.clear(current);
  await userEvent.type(current, PASSWORD);
  await tap("Simpan");
  await screen.findByText("Password baru tersimpan.");
  expect((await logIn("sari", "kopi tubruk manis")).id).toBe(sari.id);
  expect((await readSession()).account?.id).toBe(sari.id);
});

test("makes a new recovery code", async () => {
  openApp("/akun");
  await tap("Buat kode baru");
  const code = await screen.findByLabelText(/^Kode pemulihan:/);
  expect(code.textContent).toMatch(/^[2-9A-Z]{4}-/);
  await tap("Sudah saya simpan");
  expect(screen.queryByLabelText(/^Kode pemulihan:/)).toBeNull();
});
