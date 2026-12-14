import type { Permission } from "@cerita-kopi/api";
import {
  CalendarHeart,
  Coffee,
  House,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "react";
import { WaitingCount } from "../features/reservations/waiting-count.tsx";

type NavigationItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** What someone needs to see the item. Leave it out for everyone. */
  permission?: Permission;
  /** Shows how much there is to do, or nothing. */
  Count?: ComponentType;
};

/** The menu, in this order. */
export const navigation: NavigationItem[] = [
  { to: "/", label: "Hari ini", icon: House },
  {
    to: "/reservasi",
    label: "Reservasi",
    icon: CalendarHeart,
    permission: "reservations",
    Count: WaitingCount,
  },
  { to: "/produk", label: "Produk", icon: Coffee },
  {
    to: "/karyawan",
    label: "Karyawan",
    icon: UsersRound,
    permission: "employees",
  },
  { to: "/akun", label: "Akun", icon: UserRound },
];
