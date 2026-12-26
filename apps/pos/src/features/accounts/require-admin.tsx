import { Outlet } from "react-router";
import { Page } from "../../components/page.tsx";
import { isAdmin, useAccount } from "./session.ts";

/** Shows the pages to admins only. */
export function RequireAdmin() {
  if (isAdmin(useAccount())) return <Outlet />;
  return (
    <Page title="Khusus admin">
      <p>Halaman ini hanya bisa dibuka oleh admin.</p>
    </Page>
  );
}
