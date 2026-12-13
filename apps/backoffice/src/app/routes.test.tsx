import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test } from "vitest";
import { answer, forgetAnswers } from "../test/server.ts";
import { createQueryClient } from "./query-client.ts";
import { routes } from "./routes.tsx";

const dika = { id: 1, name: "Dika", username: "dika", role: "Pemilik" };
const signedOut = {
  status: 401,
  body: { status: 401, detail: "Sesi kamu sudah berakhir." },
};

beforeEach(() => answer("GET /api/me", signedOut));
afterEach(() => {
  cleanup();
  forgetAnswers();
});

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const heading = (name: string) => screen.findByRole("heading", { name });

async function logIn() {
  await userEvent.type(await screen.findByLabelText("Username"), "dika");
  await userEvent.type(screen.getByLabelText("Password"), "kopi susu");
  await userEvent.click(screen.getByRole("button", { name: "Masuk" }));
}

test("opens the page that was asked for after logging in", async () => {
  open("/akun");
  await heading("Masuk ke back office");

  answer("POST /api/login", { body: dika });
  answer("GET /api/me", { body: dika });
  await logIn();
  await heading("Akun");
});

test("shows why logging in failed and keeps the username", async () => {
  const detail = "Username atau password salah.";
  answer("POST /api/login", { status: 401, body: { status: 401, detail } });
  open("/");

  await logIn();
  expect((await screen.findByRole("alert")).textContent).toBe(detail);
  expect(screen.getByLabelText<HTMLInputElement>("Username").value).toBe(
    "dika",
  );
});

test("shows a message from the server at the field it is about", async () => {
  const message = "Password saat ini salah.";
  answer("GET /api/me", { body: dika });
  answer("PUT /api/me/password", {
    status: 422,
    body: {
      status: 422,
      detail: message,
      fields: [{ name: "currentPassword", message }],
    },
  });
  open("/akun");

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
  answer("GET /api/me", { body: dika });
  open("/akun");

  await userEvent.type(await screen.findByLabelText("Password baru"), "pendek");
  await userEvent.click(screen.getByRole("button", { name: "Ganti password" }));

  expect(screen.getByText("Wajib diisi.")).toBeTruthy();
  expect(screen.getByText("Minimal 10 karakter.")).toBeTruthy();
});

test("goes to the login page when the session has ended", async () => {
  answer("GET /api/me", { body: dika });
  answer("PUT /api/me/password", signedOut);
  open("/akun");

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
