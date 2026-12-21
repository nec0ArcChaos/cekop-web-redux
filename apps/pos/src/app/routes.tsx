import { LoginPage } from "@cerita-kopi/ui/auth/login-page.tsx";
import { RequireLogin } from "@cerita-kopi/ui/auth/require-login.tsx";
import { CrashedPage } from "@cerita-kopi/ui/problem.tsx";
import { Navigate, type RouteObject } from "react-router";
import { CashPage } from "../features/cash/cash-page.tsx";
import { HistoryPage } from "../features/history/history-page.tsx";
import { PastOrderPage } from "../features/history/past-order-page.tsx";
import { OrderPage } from "../features/order/order-page.tsx";
import { WaitingForLogin } from "../features/outbox/outbox.tsx";
import { Layout } from "./layout.tsx";
import { RequireOrders } from "./require-orders.tsx";

export const routes: RouteObject[] = [
  {
    errorElement: <CrashedPage />,
    children: [
      {
        path: "/login",
        element: (
          <LoginPage title="Masuk ke kasir" notice={<WaitingForLogin />} />
        ),
      },
      {
        element: (
          <RequireLogin app="Kasir">
            <Layout />
          </RequireLogin>
        ),
        children: [
          {
            element: <RequireOrders />,
            children: [
              { path: "/", element: <OrderPage /> },
              { path: "/riwayat", element: <HistoryPage /> },
              { path: "/riwayat/:id", element: <PastOrderPage /> },
              { path: "/kas", element: <CashPage /> },
            ],
          },
        ],
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];
