import { Problem } from "@cerita-kopi/ui/problem.tsx";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { LoginPage } from "./login-page.tsx";
import { AccountContext, sessionQuery } from "./session.ts";
import { SetupPage } from "./setup-page.tsx";

/**
 * Shows the pages to whoever is logged in. Before that, the POS asks for an
 * admin account the first time, and for a login after.
 */
export function RequireAccount({ children }: { children: ReactNode }) {
  const session = useQuery(sessionQuery);

  if (session.isError) {
    return (
      <Problem
        title="Kasir belum bisa dibuka"
        message={session.error.message}
        action="Coba lagi"
        onAction={() => session.refetch()}
      />
    );
  }
  if (!session.data) return <Waiting />;
  const { started, account } = session.data;
  if (!started) return <SetupPage />;
  if (!account) return <LoginPage />;
  return <AccountContext value={account}>{children}</AccountContext>;
}
