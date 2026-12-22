import { QueryClient } from "@tanstack/react-query";

/** Everything is on this device, so there is nothing to wait for or to try again. */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      // Otherwise, nothing would load while the device has no internet.
      queries: { networkMode: "always", retry: false },
      mutations: { networkMode: "always" },
    },
  });
