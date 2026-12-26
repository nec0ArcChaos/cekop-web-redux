import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { ThemeButton } from "@cerita-kopi/ui/theme-button.tsx";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Section } from "../../components/page.tsx";
import { roleNames } from "./accounts.ts";
import { LogOutWindow } from "./log-out-window.tsx";
import styles from "./own-account.module.css";
import { useAccount, useLogOut } from "./session.ts";

/** Who is logged in, and what they can do for themselves. */
export function OwnAccount() {
  const { name, username, role } = useAccount();
  const navigate = useNavigate();
  const logOut = useLogOut(() => void navigate("/", { replace: true }));
  const [leaving, setLeaving] = useState(false);

  return (
    <Section title={name} intro={`${roleNames[role]}, username ${username}.`}>
      <div className={styles.buttons}>
        <ButtonLink look="secondary" to="/password">
          Ganti password
        </ButtonLink>
        <ThemeButton />
        <ActionButton action={logOut} onClick={() => setLeaving(true)}>
          <LogOut size={18} aria-hidden="true" />
          Keluar akun
        </ActionButton>
      </div>
      {leaving && (
        <LogOutWindow
          onLogOut={() => logOut.mutate()}
          onClose={() => setLeaving(false)}
        />
      )}
    </Section>
  );
}
