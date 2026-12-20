import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { OrderPage } from "../features/order/order-page.tsx";
import styles from "./home-page.module.css";

export function HomePage() {
  const { permissions } = useUser();
  if (permissions.includes("orders")) return <OrderPage />;
  return (
    <div className={styles.page}>
      <h1>Kamu belum bisa memakai kasir</h1>
      <p>Minta pemilik memberi peranmu akses Kasir (POS) di back office.</p>
    </div>
  );
}
