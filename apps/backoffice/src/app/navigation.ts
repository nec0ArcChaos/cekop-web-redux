import type { Permission, User } from "@cerita-kopi/api";
import {
  CalendarHeart,
  ChartColumnBig,
  Coffee,
  House,
  Package,
  PiggyBank,
  ReceiptText,
  UserRound,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "react";
import { WaitingCount } from "../features/reservations/waiting-count.tsx";

export type NavigationItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** What someone needs to see the item. Leave it out for everyone. */
  permission?: Permission;
  /** Shows how much there is to do, or nothing. */
  Count?: ComponentType;
};

/** The menu, in this order. What is needed most often comes first. */
const navigation: NavigationItem[] = [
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
    to: "/penjualan",
    label: "Penjualan",
    icon: ReceiptText,
    permission: "sales",
  },
  {
    to: "/stok",
    label: "Stok",
    icon: Package,
    permission: "stock",
  },
  {
    to: "/laporan",
    label: "Laporan",
    icon: ChartColumnBig,
    permission: "sales_reports",
  },
  {
    to: "/keuangan",
    label: "Keuangan",
    icon: PiggyBank,
    permission: "finance",
  },
  {
    to: "/pengeluaran",
    label: "Pengeluaran",
    icon: Wallet,
    permission: "finance",
  },
  {
    to: "/karyawan",
    label: "Karyawan",
    icon: UsersRound,
    permission: "employees",
  },
  { to: "/akun", label: "Akun", icon: UserRound },
];

/** How many items fit next to each other on a phone. */
const places = 5;

/** The menu of a user. On a phone, `more` is on a page of its own. */
export function navigationOf({ permissions }: User) {
  const items = navigation.filter(
    ({ permission }) => !permission || permissions.includes(permission),
  );
  const main = items.length > places ? places - 1 : places;
  return { main: items.slice(0, main), more: items.slice(main) };
}
