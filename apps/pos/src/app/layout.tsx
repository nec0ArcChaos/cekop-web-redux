import { LogoutButton } from "@cerita-kopi/ui/auth/logout-button.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { Logo } from "@cerita-kopi/ui/logo.tsx";
import { ThemeButton } from "@cerita-kopi/ui/theme-button.tsx";
import { useEffect } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { forgetUser } from "./keep-answers.ts";
import { Outbox } from "../features/outbox/outbox.tsx";
import styles from "./layout.module.css";

export function Layout() {
  const user = useUser();
  const { pathname } = useLocation();

  // Every page starts at the top. This is for a phone, the key below for a
  // tablet.
  useEffect(() => {
    scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={styles.layout}>
      <header className={styles.bar} data-theme="dark">
        <Logo />
        {user.permissions.includes("orders") && (
          <>
            <nav className={styles.pages} aria-label="Halaman">
              <NavLink to="/">Kasir</NavLink>
              <NavLink to="/riwayat">Riwayat</NavLink>
              <NavLink to="/kas">Kas</NavLink>
            </nav>
            <Outbox />
          </>
        )}
        <div className={styles.user}>
          <p>{user.name}</p>
          <p className={styles.role}>{user.role}</p>
        </div>
        <ThemeButton />
        <LogoutButton onLoggedOut={forgetUser} />
      </header>
      <main key={pathname} className={styles.content}>
        <Outlet />
      </main>
    </div>
  );
}
