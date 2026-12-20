import type { Permission } from "@cerita-kopi/api";
import { Link, Outlet } from "react-router";
import { Page } from "../components/page.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";

// These only explain why a page stays closed. The server checks every request
// itself.

/** Shows the pages to whoever has the permission. */
export function RequirePermission({ permission }: { permission: Permission }) {
  const user = useUser();
  return user.permissions.includes(permission) ? <Outlet /> : <NoAccess />;
}

/** Shows the pages to owners. */
export function RequireOwner() {
  const user = useUser();
  return user.owner ? <Outlet /> : <NoAccess />;
}

function NoAccess() {
  return (
    <Page title="Kamu belum punya akses ke halaman ini">
      <p>
        Kalau kamu memerlukannya, minta ke pemilik.{" "}
        <Link to="/">Kembali ke Hari ini</Link>
      </p>
    </Page>
  );
}
