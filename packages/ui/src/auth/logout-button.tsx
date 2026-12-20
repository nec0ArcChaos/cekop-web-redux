import { LogOut } from "lucide-react";
import { ActionButton } from "../action-button.tsx";
import { useLogout } from "./session.ts";

type LogoutButtonProps = {
  /** Removes what the app keeps of the user on this device. */
  onLoggedOut?: () => Promise<void>;
};

export function LogoutButton({ onLoggedOut }: LogoutButtonProps) {
  const logout = useLogout(onLoggedOut);
  return (
    <ActionButton action={logout} onClick={() => logout.mutate()}>
      <LogOut size={18} aria-hidden="true" />
      Keluar
    </ActionButton>
  );
}
