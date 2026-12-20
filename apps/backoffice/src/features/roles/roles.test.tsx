import type { Role } from "@cerita-kopi/api";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { dika, heading, openPage, rina } from "../../test/app.tsx";
import { answer, refuse, sentTo } from "@cerita-kopi/ui/test/server.ts";

const owner: Role = {
  id: 1,
  name: "Pemilik",
  owner: true,
  permissions: ["employees"],
  employeeCount: 1,
};
const admin: Role = { ...owner, id: 2, name: "Admin", owner: false };
const cashier: Role = {
  id: 4,
  name: "Kasir",
  owner: false,
  permissions: [],
  employeeCount: 0,
};

beforeEach(() => {
  answer("GET /api/roles", { body: [owner, admin, cashier] });
  answer("GET /api/employees", { body: [] });
});

const button = (name: string) => screen.findByRole("button", { name });

async function listed() {
  const rows = await screen.findAllByRole("link", { name: /orang$/ });
  return rows.map((row) => row.textContent);
}

test("adds a role, and lists what each one may do", async () => {
  openPage("/karyawan", dika);
  await userEvent.click(
    await screen.findByRole("link", { name: "Atur peran" }),
  );
  expect(await listed()).toEqual([
    "PemilikSemua akses1 orang",
    "AdminAkses: Karyawan1 orang",
    "KasirBelum ada akses0 orang",
  ]);

  await userEvent.click(screen.getByRole("link", { name: "Tambah" }));
  await userEvent.click(await button("Tambah peran"));
  expect(screen.getByText("Wajib diisi.")).toBeTruthy();

  const message = "Nama ini sudah dipakai.";
  refuse("POST /api/roles", 422, message, [{ name: "name", message }]);
  await userEvent.type(screen.getByLabelText("Nama"), "Admin");
  await userEvent.click(screen.getByRole("checkbox", { name: "Karyawan" }));
  await userEvent.click(await button("Tambah peran"));
  await screen.findByText(message);

  answer("POST /api/roles", { status: 204 });
  answer("GET /api/roles", { body: [owner, { ...admin, name: "Admin Pagi" }] });
  await userEvent.type(screen.getByLabelText("Nama"), " Pagi");
  await userEvent.click(await button("Tambah peran"));
  await heading("Peran");
  await screen.findByText("Admin Pagi");
  expect(sentTo("POST /api/roles")).toEqual({
    name: "Admin Pagi",
    permissions: ["employees"],
  });
});

test("changes a role", async () => {
  openPage("/karyawan/peran/2", dika);
  const box = await screen.findByRole<HTMLInputElement>("checkbox", {
    name: "Karyawan",
  });
  expect(box.checked).toBe(true);
  await userEvent.click(box);

  // The server can refuse something that has no field of its own.
  const message = "Ada isian yang belum benar.";
  refuse("PUT /api/roles/2", 422, message, [
    { name: "permissions[0]", message },
  ]);
  await userEvent.click(await button("Simpan"));
  expect((await screen.findByRole("alert")).textContent).toBe(message);

  answer("PUT /api/roles/2", { status: 204 });
  await userEvent.click(await button("Simpan"));
  await screen.findByText("Perubahan sudah disimpan dan langsung berlaku.");
  expect(sentTo("PUT /api/roles/2")).toEqual({
    name: "Admin",
    permissions: [],
  });
});

test("deletes a role that nobody has", async () => {
  openPage("/karyawan/peran/4", dika);
  const message = "Masih ada karyawan dengan peran ini.";
  refuse("DELETE /api/roles/4", 409, message);
  await userEvent.click(await button("Hapus peran"));
  expect((await screen.findByRole("alert")).textContent).toBe(message);

  answer("DELETE /api/roles/4", { status: 204 });
  answer("GET /api/roles", { body: [owner, admin] });
  await userEvent.click(await button("Hapus peran"));
  await heading("Peran");
  await expect.poll(listed).toHaveLength(2);
});

test("keeps a role that someone has", async () => {
  openPage("/karyawan/peran/2", dika);
  await screen.findByText(/dipakai 1 karyawan/);
  expect(screen.queryByRole("button", { name: "Hapus peran" })).toBeNull();
});

test("leaves the owner's role as it is", async () => {
  openPage("/karyawan/peran/1", dika);
  await screen.findByText(/selalu punya semua akses/);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button", { name: "Hapus peran" })).toBeNull();
});

test("has no button for others than owners", async () => {
  openPage("/karyawan", rina);
  await screen.findByRole("link", { name: "Tambah" });
  expect(screen.queryByRole("link", { name: "Atur peran" })).toBeNull();
});

test("stays closed for others than owners", async () => {
  openPage("/karyawan/peran", rina);
  await heading("Kamu belum punya akses ke halaman ini");
});
