import type { Permission } from "@cerita-kopi/api";
import { Link, Outlet } from "react-router";
import { Page } from "../components/page.tsx";
import { useUser } from "../features/auth/session.ts";

/**
 * Shows the pages to whoever may use them. This only explains why a page stays
 * closed, because the server checks every request itself.
 */
export function RequirePermission({ permission }: { permission: Permission }) {
  const user = useUser();
  if (user.permissions.includes(permission)) return <Outlet />;
  return (
    <Page title="Kamu belum punya akses ke halaman ini">
      <p>
        Kalau kamu memerlukannya, minta ke pemilik.{" "}
        <Link to="/">Kembali ke Hari ini</Link>
      </p>
    </Page>
  );
}
