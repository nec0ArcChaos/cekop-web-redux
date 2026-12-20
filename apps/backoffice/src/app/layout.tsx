import { Ellipsis } from "lucide-react";
import {
  Link,
  matchPath,
  NavLink,
  Outlet,
  ScrollRestoration,
  useLocation,
} from "react-router";
import { Logo } from "@cerita-kopi/ui/logo.tsx";
import { ThemeButton } from "@cerita-kopi/ui/theme-button.tsx";
import { LogoutButton } from "@cerita-kopi/ui/auth/logout-button.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { navigationOf, type NavigationItem } from "./navigation.ts";
import styles from "./layout.module.css";

/** The menu is at the side on a computer and at the bottom on a phone. */
export function Layout() {
  const user = useUser();
  const { main, more } = navigationOf(user);

  return (
    <div className={styles.layout}>
      <nav className={styles.menu} aria-label="Menu" data-theme="dark">
        <div className={styles.logo}>
          <Logo />
        </div>
        <ul className={styles.links}>
          {main.map((item) => (
            <li key={item.to}>
              <MenuLink item={item} />
            </li>
          ))}
          {more.map((item) => (
            <li key={item.to} className={styles.onComputer}>
              <MenuLink item={item} />
            </li>
          ))}
          {more.length > 0 && (
            <li className={styles.onPhone}>
              <MoreLink items={more} />
            </li>
          )}
        </ul>
        <div className={styles.user}>
          <div>
            <p>{user.name}</p>
            <p className={styles.role}>{user.role}</p>
          </div>
          <ThemeButton />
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

function MenuLink({ item }: { item: NavigationItem }) {
  const { to, label, icon: Icon, Count } = item;
  return (
    <NavLink className={styles.link} to={to} end={to === "/"}>
      <Icon size={22} aria-hidden="true" />
      {label}{" "}
      {Count && (
        <span className={styles.count}>
          <Count />
        </span>
      )}
    </NavLink>
  );
}

/** Opens the page with the other items. It also stands for those. */
function MoreLink({ items }: { items: NavigationItem[] }) {
  const { pathname } = useLocation();
  const more = "/lainnya";
  const current = [more, ...items.map(({ to }) => to)].some((path) =>
    matchPath({ path, end: false }, pathname),
  );
  return (
    <Link className={styles.link} to={more} aria-current={current || undefined}>
      <Ellipsis size={22} aria-hidden="true" />
      Lainnya
    </Link>
  );
}
