import type { RouteObject } from "react-router";
import { AccountPage } from "../features/auth/account-page.tsx";
import { LoginPage } from "../features/auth/login-page.tsx";
import { HomePage } from "../features/home/home-page.tsx";
import { NotFoundPage } from "./not-found-page.tsx";
import { CrashedPage } from "./problem.tsx";
import { RequireLogin } from "./require-login.tsx";

export const routes: RouteObject[] = [
  {
    errorElement: <CrashedPage />,
    children: [
      { path: "/login", element: <LoginPage /> },
      {
        element: <RequireLogin />,
        children: [
          { path: "/", element: <HomePage /> },
          { path: "/akun", element: <AccountPage /> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
