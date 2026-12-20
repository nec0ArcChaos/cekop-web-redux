import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { Outlet } from "react-router";
import styles from "./require-orders.module.css";

/** Shows the pages to whoever may take orders. */
export function RequireOrders() {
  const { permissions } = useUser();
  if (permissions.includes("orders")) return <Outlet />;
  return (
    <div className={styles.page}>
      <h1>Kamu belum bisa memakai kasir</h1>
      <p>Minta pemilik memberi peranmu akses Kasir (POS) di back office.</p>
    </div>
  );
}
