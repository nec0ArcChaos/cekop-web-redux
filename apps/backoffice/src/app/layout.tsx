import { NavLink, Outlet, ScrollRestoration } from "react-router";
import { Logo } from "../components/logo.tsx";
import { LogoutButton } from "../features/auth/logout-button.tsx";
import { useUser } from "../features/auth/session.ts";
import { navigation } from "./navigation.ts";
import styles from "./layout.module.css";

/** The menu is at the side on a computer and at the bottom on a phone. */
export function Layout() {
  const user = useUser();
  const items = navigation.filter(
    ({ permission }) => !permission || user.permissions.includes(permission),
  );

  return (
    <div className={styles.layout}>
      <nav className={styles.menu} aria-label="Menu">
        <div className={styles.logo}>
          <Logo />
        </div>
        <ul className={styles.links}>
          {items.map(({ to, label, icon: Icon, Count }) => (
            <li key={to}>
              <NavLink className={styles.link} to={to} end={to === "/"}>
                <Icon size={22} aria-hidden="true" />
                {label}{" "}
                {Count && (
                  <span className={styles.count}>
                    <Count />
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className={styles.user}>
          <div>
            <p>{user.name}</p>
            <p className={styles.role}>{user.role}</p>
          </div>
          <LogoutButton />
        </div>
      </nav>
      <main className={styles.content}>
        <Outlet />
      </main>
      <ScrollRestoration />
    </div>
  );
}
