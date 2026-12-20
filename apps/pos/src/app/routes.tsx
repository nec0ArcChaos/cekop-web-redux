import { LoginPage } from "@cerita-kopi/ui/auth/login-page.tsx";
import { RequireLogin } from "@cerita-kopi/ui/auth/require-login.tsx";
import { CrashedPage } from "@cerita-kopi/ui/problem.tsx";
import { Navigate, type RouteObject } from "react-router";
import { WaitingForLogin } from "../features/outbox/outbox.tsx";
import { HomePage } from "./home-page.tsx";
import { Layout } from "./layout.tsx";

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
        children: [{ path: "/", element: <HomePage /> }],
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];
