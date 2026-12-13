import { LogOut } from "lucide-react";
import { Button } from "../../components/button.tsx";
import { Notice } from "../../components/notice.tsx";
import { useLogout } from "./session.ts";
import styles from "./logout-button.module.css";

export function LogoutButton() {
  const logout = useLogout();
  return (
    <div className={styles.logout}>
      {logout.isError && <Notice kind="error">{logout.error.message}</Notice>}
      <Button
        look="secondary"
        aria-busy={logout.isPending}
        onClick={() => logout.mutate()}
      >
        <LogOut size={18} aria-hidden="true" />
        Keluar
      </Button>
    </div>
  );
}
