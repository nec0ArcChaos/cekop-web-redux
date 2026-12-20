import type { Employee, Role, TemporaryLogin } from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { dika as user, heading, openPage, rina } from "../../test/app.tsx";
import { answer, refuse, sentTo } from "@cerita-kopi/ui/test/server.ts";

function role(id: number, name: string): Role {
  return { id, name, owner: false, permissions: [], employeeCount: 1 };
}

const owner = { ...role(1, "Pemilik"), owner: true };
const bartender = role(3, "Bartender");
const cashier = role(4, "Kasir");

function employee(id: number, name: string, role = bartender): Employee {
  return {
    id,
    name,
    username: name.toLowerCase(),
    roleId: role.id,
    role: role.name,
    active: true,
    passwordTemporary: false,
    editable: true,
  };
}

const dika = employee(1, "Dika", owner);
const sari = employee(2, "Sari");
const budi = { ...employee(3, "Budi", cashier), active: false };
const rafi = { ...employee(4, "Rafi", cashier), passwordTemporary: true };

const login: TemporaryLogin = {
  name: "Sari",
  username: "sari",
  password: "k7mq-2xfa-9hdn",
};

beforeEach(() => {
  answer("GET /api/employees", { body: [budi, dika, rafi, sari] });
  answer("GET /api/roles", { body: [owner, bartender, cashier] });
});

const button = (name: string) => screen.findByRole("button", { name });

function rowsIn(element: HTMLElement) {
  const rows = within(element).getAllByRole("listitem");
  return rows.map((row) => row.textContent);
}

test("lists who works here, and who no longer does", async () => {
  openPage("/karyawan", user);
  const inactive = (await heading("Nonaktif")).closest("section")!;

  expect(rowsIn(screen.getByRole("main"))).toEqual([
    "Dika (kamu)dikaPemilik",
    "RafirafiBelum memilih password sendiriKasir",
    "SarisariBartender",
    "BudibudiKasir",
  ]);
  expect(rowsIn(inactive)).toEqual(["BudibudiKasir"]);
});

test("adds someone and shows how they log in", async () => {
  openPage("/karyawan", user);
  await userEvent.click(await screen.findByRole("link", { name: "Tambah" }));
  await heading("Tambah karyawan");

  await userEvent.click(await button("Tambah karyawan"));
  expect(screen.getAllByText("Wajib diisi.")).toHaveLength(3);

  await userEvent.type(screen.getByLabelText("Nama"), "Sari");
  await userEvent.type(screen.getByLabelText("Username"), "dika");
  await userEvent.selectOptions(screen.getByLabelText("Peran"), "Bartender");
  expect(screen.queryByText("Wajib diisi.")).toBeNull();

  const message = "Username ini sudah dipakai.";
  refuse("POST /api/employees", 422, message, [{ name: "username", message }]);
  await userEvent.click(await button("Tambah karyawan"));
  await screen.findByText(message);

  answer("POST /api/employees", { status: 201, body: login });
  await userEvent.clear(screen.getByLabelText("Username"));
  await userEvent.type(screen.getByLabelText("Username"), "sari");
  await userEvent.click(await button("Tambah karyawan"));
  await heading("Sari sudah ditambahkan");
  expect(sentTo("POST /api/employees")).toEqual({
    name: "Sari",
    username: "sari",
    roleId: bartender.id,
  });
  expect(screen.getByText(login.password)).toBeTruthy();
});

test("changes an employee's details", async () => {
  answer("PUT /api/employees/2", { status: 204 });
  openPage("/karyawan/2", user);

  const name = await screen.findByLabelText<HTMLInputElement>("Nama");
  expect(name.value).toBe("Sari");
  await userEvent.type(name, " Dewi");
  await userEvent.selectOptions(screen.getByLabelText("Peran"), "Kasir");
  await userEvent.click(await button("Simpan"));

  await screen.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/employees/2")).toEqual({
    name: "Sari Dewi",
    username: "sari",
    roleId: cashier.id,
  });
});

test("gives an employee a temporary password", async () => {
  answer("POST /api/employees/2/temporary-password", { body: login });
  openPage("/karyawan/2", user);

  await userEvent.click(await button("Buat password sementara"));
  await screen.findByText(login.password);
});

test("switches an employee off and on", async () => {
  answer("PUT /api/employees/2/active", { status: 204 });
  openPage("/karyawan/2", user);

  const switchOff = await button("Nonaktifkan");
  answer("GET /api/employees", { body: [dika, { ...sari, active: false }] });
  await userEvent.click(switchOff);
  await screen.findByText("Sari sudah nonaktif.");
  expect(sentTo("PUT /api/employees/2/active")).toEqual({ active: false });
  expect(screen.queryByRole("heading", { name: "Password" })).toBeNull();

  answer("GET /api/employees", { body: [dika, sari] });
  await userEvent.click(await button("Aktifkan lagi"));
  await screen.findByText("Sari sudah aktif lagi.");
  expect(sentTo("PUT /api/employees/2/active")).toEqual({ active: true });
});

test("keeps owners from locking themselves out", async () => {
  openPage("/karyawan/1", user);

  const role = await screen.findByLabelText<HTMLSelectElement>("Peran");
  expect([...role.options].map(({ text }) => text)).toEqual(["Pemilik"]);
  expect(screen.queryByRole("button", { name: "Nonaktifkan" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Buat password sementara" }),
  ).toBeNull();
});

test("only shows the details of someone who may do more", async () => {
  answer("GET /api/employees", { body: [{ ...dika, editable: false }, sari] });
  openPage("/karyawan/1", rina);

  await screen.findByText(/akses yang tidak kamu punya/);
  const page = within(screen.getByRole("main"));
  expect(page.getByText("Pemilik")).toBeTruthy();
  expect(page.queryByRole("textbox")).toBeNull();
  expect(page.queryByRole("button")).toBeNull();
});

test("says so if an employee does not exist", async () => {
  openPage("/karyawan/99", user);
  await heading("Karyawan tidak ditemukan");
});

test("can try again when the list does not load", async () => {
  const detail = "Kamu terlalu cepat.";
  refuse("GET /api/employees", 429, detail);
  openPage("/karyawan", user);
  expect((await screen.findByRole("alert")).textContent).toBe(detail);

  answer("GET /api/employees", { body: [dika] });
  await userEvent.click(await button("Coba lagi"));
  await screen.findByText("Dika (kamu)");
});
