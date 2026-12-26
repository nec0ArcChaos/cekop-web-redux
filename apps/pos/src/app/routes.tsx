import { CrashedPage } from "@cerita-kopi/ui/problem.tsx";
import { Navigate, type RouteObject } from "react-router";
import { AccountPage } from "../features/accounts/account-page.tsx";
import { AccountsPage } from "../features/accounts/accounts-page.tsx";
import { NewAccountPage } from "../features/accounts/new-account-page.tsx";
import { PasswordPage } from "../features/accounts/password-page.tsx";
import { RequireAccount } from "../features/accounts/require-account.tsx";
import { RequireAdmin } from "../features/accounts/require-admin.tsx";
import { DataPage } from "../features/backup/data-page.tsx";
import { BillPage } from "../features/bills/bill-page.tsx";
import { CashPage } from "../features/cash/cash-page.tsx";
import { OrdersPage } from "../features/history/orders-page.tsx";
import { PastOrderPage } from "../features/history/past-order-page.tsx";
import { ImportMenuPage } from "../features/menu/import-menu-page.tsx";
import { OrderPage } from "../features/order/order-page.tsx";
import { DayReportPage } from "../features/report/day-report-page.tsx";
import { DaysPage } from "../features/report/days-page.tsx";
import { Layout } from "./layout.tsx";

export const routes: RouteObject[] = [
  {
    errorElement: <CrashedPage />,
    element: (
      <RequireAccount>
        <Layout />
      </RequireAccount>
    ),
    children: [
      { path: "/", element: <OrderPage /> },
      { path: "/pesanan", element: <OrdersPage /> },
      { path: "/pesanan/:id", element: <PastOrderPage /> },
      { path: "/pesanan/bill/:id", element: <BillPage /> },
      { path: "/kas", element: <CashPage /> },
      { path: "/harian", element: <DaysPage /> },
      { path: "/harian/:day", element: <DayReportPage /> },
      { path: "/data", element: <DataPage /> },
      { path: "/password", element: <PasswordPage /> },
      {
        element: <RequireAdmin />,
        children: [
          { path: "/menu", element: <ImportMenuPage /> },
          { path: "/akun", element: <AccountsPage /> },
          { path: "/akun/baru", element: <NewAccountPage /> },
          { path: "/akun/:id", element: <AccountPage /> },
        ],
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];
