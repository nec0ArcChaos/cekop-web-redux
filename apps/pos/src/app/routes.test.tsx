import type { User } from "@cerita-kopi/api";
import { createQueryClient } from "@cerita-kopi/ui/query-client.ts";
import { answer, refuse, sentTo } from "@cerita-kopi/ui/test/server.ts";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, test } from "vitest";
import { routes } from "./routes.tsx";

const sari: User = {
  id: 2,
  name: "Sari",
  username: "sari",
  role: "Kasir",
  passwordTemporary: false,
  owner: false,
  permissions: ["orders"],
};

function openApp() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={createMemoryRouter(routes)} />
    </QueryClientProvider>,
  );
}

const heading = (name: string) => screen.findByRole("heading", { name });

test("logs in with the account of the back office", async () => {
  refuse("GET /api/me", 401, "");
  openApp();
  await heading("Masuk ke kasir");

  answer("GET /api/menu", { body: [] });
  answer("POST /api/login", { body: sari });
  answer("GET /api/me", { body: sari });
  await userEvent.type(screen.getByLabelText("Username"), "sari");
  await userEvent.type(screen.getByLabelText("Password"), "kopi susu");
  await userEvent.click(screen.getByRole("button", { name: "Masuk" }));

  await heading("Menu");
  expect(sentTo("POST /api/login")).toEqual({
    username: "sari",
    password: "kopi susu",
  });
  expect(screen.getByRole("button", { name: "Keluar" })).toBeTruthy();
});

test("asks for a new password after a temporary one", async () => {
  answer("GET /api/me", { body: { ...sari, passwordTemporary: true } });
  openApp();
  await screen.findByLabelText("Password baru");
  expect(screen.queryByRole("banner")).toBeNull();
});

test("says so when the server cannot be reached", async () => {
  refuse("GET /api/me", 400, "Server tidak bisa dihubungi.");
  openApp();
  await heading("Kasir belum bisa dibuka");

  answer("GET /api/menu", { body: [] });
  answer("GET /api/me", { body: sari });
  await userEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
  await heading("Menu");
});

test("only takes orders from who may do that", async () => {
  answer("GET /api/me", { body: { ...sari, permissions: ["sales"] } });
  openApp();
  await heading("Kamu belum bisa memakai kasir");
});
