import "@cerita-kopi/ui/global.css";

import { createQueryClient } from "@cerita-kopi/ui/query-client.ts";
import { markUnattendedRequests } from "@cerita-kopi/ui/unattended.ts";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { keepAnswers } from "./app/keep-answers.ts";
import { routes } from "./app/routes.tsx";
import { UpdateButton } from "./app/update-button.tsx";

markUnattendedRequests();

const queryClient = createQueryClient();
await keepAnswers(queryClient);
// Otherwise, a device that is almost full may throw away orders that wait for
// the internet.
navigator.storage?.persist();

const router = createBrowserRouter(routes, {
  basename: import.meta.env.BASE_URL,
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <UpdateButton />
    </QueryClientProvider>
  </StrictMode>,
);
