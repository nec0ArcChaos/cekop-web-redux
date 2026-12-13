import type { RouteObject } from "react-router";
import { AccountPage } from "../features/auth/account-page.tsx";
import { LoginPage } from "../features/auth/login-page.tsx";
import { AddEmployeePage } from "../features/employees/add-employee-page.tsx";
import { EmployeePage } from "../features/employees/employee-page.tsx";
import { EmployeesPage } from "../features/employees/employees-page.tsx";
import { HomePage } from "../features/home/home-page.tsx";
import { AddRolePage } from "../features/roles/add-role-page.tsx";
import { RolePage } from "../features/roles/role-page.tsx";
import { RolesPage } from "../features/roles/roles-page.tsx";
import { NotFoundPage } from "./not-found-page.tsx";
import { CrashedPage } from "./problem.tsx";
import { RequireOwner, RequirePermission } from "./require-access.tsx";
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
          {
            element: <RequirePermission permission="employees" />,
            children: [
              { path: "/karyawan", element: <EmployeesPage /> },
              { path: "/karyawan/baru", element: <AddEmployeePage /> },
              { path: "/karyawan/:id", element: <EmployeePage /> },
            ],
          },
          {
            element: <RequireOwner />,
            children: [
              { path: "/karyawan/peran", element: <RolesPage /> },
              { path: "/karyawan/peran/baru", element: <AddRolePage /> },
              { path: "/karyawan/peran/:id", element: <RolePage /> },
            ],
          },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
