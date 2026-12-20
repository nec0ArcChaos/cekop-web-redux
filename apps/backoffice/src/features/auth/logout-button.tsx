import { LogOut } from "lucide-react";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { useLogout } from "./session.ts";

export function LogoutButton() {
  const logout = useLogout();
  return (
    <ActionButton action={logout} onClick={() => logout.mutate()}>
      <LogOut size={18} aria-hidden="true" />
      Keluar
    </ActionButton>
  );
}
