import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { dika, heading, openPage, sari } from "../test/app.tsx";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";

async function logIn() {
  await userEvent.type(await screen.findByLabelText("Username"), "dika");
  await userEvent.type(screen.getByLabelText("Password"), "kopi susu");
  await userEvent.click(screen.getByRole("button", { name: "Masuk" }));
}

test("opens the page that was asked for after logging in", async () => {
  openPage("/akun");
  await heading("Masuk ke back office");

  answer("POST /api/login", { body: dika });
  answer("GET /api/me", { body: dika });
  await logIn();
  await heading("Akun");
});

test("shows why logging in failed and keeps the username", async () => {
  const detail = "Username atau password salah.";
  refuse("POST /api/login", 401, detail);
  openPage("/");

  await logIn();
  expect((await screen.findByRole("alert")).textContent).toBe(detail);
  expect(screen.getByLabelText<HTMLInputElement>("Username").value).toBe(
    "dika",
  );
});

test("asks for a new password after a temporary one", async () => {
  openPage("/", { ...sari, passwordTemporary: true });
  await heading("Halo, Sari");
  expect(screen.queryByRole("navigation")).toBeNull();

  answer("PUT /api/me/password", { status: 204 });
  answer("GET /api/me", { body: sari });
  answer("GET /api/reservations", { body: [] });
  await userEvent.type(
    screen.getByLabelText("Password baru"),
    "es kopi pandan",
  );
  await userEvent.click(
    screen.getByRole("button", { name: "Simpan dan lanjut" }),
  );

  await heading("Hari ini");
  expect(sentTo("PUT /api/me/password")).toEqual({
    newPassword: "es kopi pandan",
  });
});

test("only shows reservations to whoever may see them", async () => {
  openPage("/", { ...sari, permissions: [] });
  await screen.findByText(/^Halo, Sari\./);
  expect(screen.queryByRole("link", { name: /Reservasi/ })).toBeNull();
  expect(requestCount("GET /api/reservations/news")).toBe(0);
});

test("keeps pages closed without permission", async () => {
  openPage("/karyawan", sari);
  await heading("Kamu belum punya akses ke halaman ini");
  expect(screen.queryByRole("link", { name: "Karyawan" })).toBeNull();
  expect(screen.getByRole("link", { name: "Akun" })).toBeTruthy();
});

test("has a page for what does not fit in the menu of a phone", async () => {
  answer("GET /api/employees", { body: [] });
  openPage("/akun", dika);
  const more = await screen.findByRole("link", { name: "Lainnya" });
  expect(more.getAttribute("aria-current")).toBe("true");

  await userEvent.click(more);
  await heading("Lainnya");
  const page = within(screen.getByRole("main"));
  const names = page.getAllByRole("link").map((link) => link.textContent);
  expect(names).toEqual([
    "Stok",
    "Laporan",
    "Keuangan",
    "Pengeluaran",
    "Karyawan",
    "Akun",
  ]);

  await userEvent.click(page.getByRole("link", { name: "Karyawan" }));
  await heading("Karyawan");
  expect(more.getAttribute("aria-current")).toBe("true");
});

test("fits a short menu on a phone", async () => {
  openPage("/akun", sari);
  await heading("Akun");
  expect(screen.queryByRole("link", { name: "Lainnya" })).toBeNull();
});

test("closes a page when the server says it may no longer be used", async () => {
  openPage("/karyawan", dika);
  refuse("GET /api/employees", 403, "Kamu tidak punya akses untuk ini.");
  answer("GET /api/me", { body: { ...dika, permissions: [] } });
  await heading("Kamu belum punya akses ke halaman ini");
});

test("shows a message from the server at the field it is about", async () => {
  const message = "Password saat ini salah.";
  refuse("PUT /api/me/password", 422, message, [
    { name: "currentPassword", message },
  ]);
  openPage("/akun", dika);

  const current = await screen.findByLabelText("Password saat ini");
  await userEvent.type(current, "salah");
  await userEvent.type(
    screen.getByLabelText("Password baru"),
    "kopi susu gula",
  );
  await userEvent.click(screen.getByRole("button", { name: "Ganti password" }));

  await screen.findByText(message);
  expect(current.getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(current);
});

test("checks the fields before sending them", async () => {
  openPage("/akun", dika);

  await userEvent.type(await screen.findByLabelText("Password baru"), "pendek");
  await userEvent.click(screen.getByRole("button", { name: "Ganti password" }));

  expect(screen.getByText("Wajib diisi.")).toBeTruthy();
  expect(screen.getByText("Minimal 10 karakter.")).toBeTruthy();
});

test("goes to the login page when the session has ended", async () => {
  openPage("/akun", dika);
  refuse("PUT /api/me/password", 401, "Sesi kamu sudah berakhir.");

  await userEvent.type(
    await screen.findByLabelText("Password saat ini"),
    "kopi susu",
  );
  await userEvent.type(
    screen.getByLabelText("Password baru"),
    "kopi susu gula",
  );
  await userEvent.click(screen.getByRole("button", { name: "Ganti password" }));

  await heading("Masuk ke back office");
});

test("switches to dark mode and back, and remembers it", async () => {
  openPage("/akun", dika);
  const menu = within(await screen.findByRole("navigation"));
  const page = document.documentElement;

  await userEvent.click(menu.getByRole("button", { name: "Mode gelap" }));
  expect(page.dataset.theme).toBe("dark");
  expect(localStorage.getItem("theme")).toBe("dark");

  // The one on the page itself, which a phone shows, has changed with it.
  const [, onPhone] = screen.getAllByRole("button", { name: "Mode terang" });
  await userEvent.click(onPhone);
  expect(page.dataset.theme).toBe("light");
  expect(localStorage.getItem("theme")).toBe("light");
});
