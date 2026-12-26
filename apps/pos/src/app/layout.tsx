import { Logo } from "@cerita-kopi/ui/logo.tsx";
import { useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { roleNames } from "../features/accounts/accounts.ts";
import { isAdmin, useAccount } from "../features/accounts/session.ts";
import { BackupReminder } from "../features/backup/backup-reminder.tsx";
import { OrdersLink } from "../features/checker/orders-link.tsx";
import styles from "./layout.module.css";
import { DarkTop } from "./system-bar-icons.tsx";

export function Layout() {
  const account = useAccount();
  const { pathname } = useLocation();

  // Every page starts at the top. This is for a phone, the key below for a
  // tablet.
  useEffect(() => {
    scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={styles.layout}>
      <header className={styles.bar} data-theme="dark">
        <DarkTop />
        <Logo />
        <nav className={styles.pages} aria-label="Halaman">
          <NavLink to="/">Kasir</NavLink>
          <OrdersLink />
          <NavLink to="/kas">Kas</NavLink>
          <NavLink to="/harian">Harian</NavLink>
          <NavLink to="/data">Data</NavLink>
          {isAdmin(account) && <NavLink to="/menu">Menu</NavLink>}
          <NavLink to="/akun">Akun</NavLink>
        </nav>
        <p className={styles.user}>
          {account.name}
          <span className={styles.role}>{roleNames[account.role]}</span>
        </p>
        <BackupReminder />
      </header>
      <main key={pathname} className={styles.content}>
        <Outlet />
      </main>
    </div>
  );
}
