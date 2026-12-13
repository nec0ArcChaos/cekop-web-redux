import { House, UserRound, type LucideIcon } from "lucide-react";

type NavigationItem = {
  to: string;
  label: string;
  icon: LucideIcon;
};

/** The menu, in this order. */
export const navigation: NavigationItem[] = [
  { to: "/", label: "Hari ini", icon: House },
  { to: "/akun", label: "Akun", icon: UserRound },
];
