import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes.tsx";
import { createQueryClient } from "../app/query-client.ts";
import type { Profile } from "../features/accounts/accounts.ts";
import { hide, type Secret } from "../features/accounts/secrets.ts";
import { saveMenu, setSoldOut, type MenuItem } from "../features/menu/menu.ts";
import { inOneStep, withStorage } from "../features/storage/storage.ts";

export const PASSWORD = "kopi susu panas";

export const dika: Profile = {
  id: "0193e1a0-0000-7000-8000-0000000000a1",
  name: "Dika",
  username: "dika",
  role: "admin",
  mayDiscount: false,
  active: true,
};

export const sari: Profile = {
  id: "0193e1a0-0000-7000-8000-0000000000b1",
  name: "Sari",
  username: "sari",
  role: "barista",
  mayDiscount: false,
  active: true,
};

// A test file hides it once.
let secret: Promise<Secret> | undefined;

/** Accounts with the same password, and who is logged in. */
export async function seedAccounts(
  accounts: Profile[] = [dika, sari],
  loggedIn?: Profile,
) {
  secret ??= hide(PASSWORD);
  const password = await secret;
  await withStorage((storage) =>
    inOneStep(storage, ["accounts", "state"], async (step) => {
      for (const account of accounts)
        await step.objectStore("accounts").put({ ...account, password });
      if (loggedIn) await step.objectStore("state").put(loggedIn.id, "session");
    }),
  );
}

const item = (
  code: number,
  category: string,
  product: string,
  variant: string,
  price: number,
): MenuItem => ({
  code: `M-${String(code).padStart(4, "0")}`,
  category,
  product,
  variant,
  price,
});

export const menuItems: MenuItem[] = [
  item(11, "Kopi", "Latte", "Panas", 20_000),
  item(12, "Kopi", "Latte", "Dingin", 22_000),
  item(21, "Kopi", "Tubruk", "", 12_500),
  item(41, "Makanan", "Roti bakar", "", 15_000),
  item(51, "Makanan", "Pisang goreng", "", 0),
];

export async function seedMenu(items = menuItems, soldOut: string[] = []) {
  await saveMenu({
    items,
    file: "menu-cerita-kopi-2026-12-20.xlsx",
    importedAt: new Date("2026-12-20T09:00:00+07:00"),
    importedBy: "Dika",
  });
  for (const code of soldOut) await setSoldOut(code, true);
}

export function openApp(path = "/") {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
