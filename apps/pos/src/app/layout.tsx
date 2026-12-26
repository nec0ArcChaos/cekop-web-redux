import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { Logo } from "@cerita-kopi/ui/logo.tsx";
import { ThemeButton } from "@cerita-kopi/ui/theme-button.tsx";
import { LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { roleNames } from "../features/accounts/accounts.ts";
import { LogOutWindow } from "../features/accounts/log-out-window.tsx";
import {
  isAdmin,
  useAccount,
  useLogOut,
} from "../features/accounts/session.ts";
import { BackupReminder } from "../features/backup/backup-reminder.tsx";
import styles from "./layout.module.css";
import { DarkTop } from "./system-bar-icons.tsx";

export function Layout() {
  const account = useAccount();
  const navigate = useNavigate();
  const logOut = useLogOut(() => void navigate("/", { replace: true }));
  const [leaving, setLeaving] = useState(false);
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
          <NavLink to="/riwayat">Riwayat</NavLink>
          <NavLink to="/kas">Kas</NavLink>
          <NavLink to="/harian">Harian</NavLink>
          <NavLink to="/data">Data</NavLink>
          {isAdmin(account) && (
            <>
              <NavLink to="/menu">Menu</NavLink>
              <NavLink to="/akun">Akun</NavLink>
            </>
          )}
        </nav>
        <Link className={styles.user} to="/password">
          <span>{account.name}</span>
          <span className={styles.role}>
            {roleNames[account.role]}
            <span className="visually-hidden">, ganti password</span>
          </span>
        </Link>
        <ThemeButton />
        <ActionButton action={logOut} onClick={() => setLeaving(true)}>
          <LogOut size={18} aria-hidden="true" />
          Keluar
        </ActionButton>
        <BackupReminder />
      </header>
      <main key={pathname} className={styles.content}>
        <Outlet />
      </main>
      {/* Not in the bar, which is always dark. */}
      {leaving && (
        <LogOutWindow
          onLogOut={() => logOut.mutate()}
          onClose={() => setLeaving(false)}
        />
      )}
    </div>
  );
}
