import type { User } from "@cerita-kopi/api";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { createQueryClient } from "@cerita-kopi/ui/query-client.ts";
import { routes } from "../app/routes.tsx";
import { answer } from "@cerita-kopi/ui/test/server.ts";

export const dika: User = {
  id: 1,
  name: "Dika",
  username: "dika",
  role: "Pemilik",
  passwordTemporary: false,
  owner: true,
  permissions: [
    "employees",
    "reservations",
    "reservation_settings",
    "products",
    "prices",
    "sales",
    "sales_reports",
    "finance",
    "stock",
  ],
};

export const rina: User = {
  id: 5,
  name: "Rina",
  username: "rina",
  role: "Admin",
  passwordTemporary: false,
  owner: false,
  permissions: ["employees"],
};

export const sari: User = {
  id: 2,
  name: "Sari",
  username: "sari",
  role: "Bartender",
  passwordTemporary: false,
  owner: false,
  permissions: ["reservations"],
};

/** Opens a page of the app. Without a user, nobody is logged in. */
export function openPage(path: string, user?: User) {
  answer(
    "GET /api/me",
    user ? { body: user } : { status: 401, body: { status: 401, detail: "" } },
  );
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

/** Waits until a page or section with this title is there. */
export function heading(name: string) {
  return screen.findByRole("heading", { name });
}
