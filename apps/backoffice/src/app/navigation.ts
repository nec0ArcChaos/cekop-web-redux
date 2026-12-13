import type { Permission } from "@cerita-kopi/api";
import { House, UserRound, UsersRound, type LucideIcon } from "lucide-react";

type NavigationItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Without it, the item stays hidden. */
  permission?: Permission;
};

/** The menu, in this order. */
export const navigation: NavigationItem[] = [
  { to: "/", label: "Hari ini", icon: House },
  {
    to: "/karyawan",
    label: "Karyawan",
    icon: UsersRound,
    permission: "employees",
  },
  { to: "/akun", label: "Akun", icon: UserRound },
];
