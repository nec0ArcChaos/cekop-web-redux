import "@cerita-kopi/ui/global.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { createQueryClient } from "./app/query-client.ts";
import { routes } from "./app/routes.tsx";
import { UpdateButton } from "./app/update-button.tsx";

// Otherwise, a device that is almost full may throw away the data of the POS,
// which is nowhere else.
navigator.storage?.persist();

const router = createBrowserRouter(routes, {
  basename: import.meta.env.BASE_URL,
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
      <UpdateButton />
    </QueryClientProvider>
  </StrictMode>,
);
