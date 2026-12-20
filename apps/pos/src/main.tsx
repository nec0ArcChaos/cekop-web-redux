import "@cerita-kopi/ui/global.css";

import { createQueryClient } from "@cerita-kopi/ui/query-client.ts";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { routes } from "./app/routes.tsx";
import { UpdateButton } from "./app/update-button.tsx";

const queryClient = createQueryClient();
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
