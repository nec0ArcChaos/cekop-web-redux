import type { RouteObject } from "react-router";
import { AccountPage } from "../features/auth/account-page.tsx";
import { LoginPage } from "@cerita-kopi/ui/auth/login-page.tsx";
import { AddCategoryPage } from "../features/categories/add-category-page.tsx";
import { CategoriesPage } from "../features/categories/categories-page.tsx";
import { CategoryPage } from "../features/categories/category-page.tsx";
import { AddEmployeePage } from "../features/employees/add-employee-page.tsx";
import { EmployeePage } from "../features/employees/employee-page.tsx";
import { EmployeesPage } from "../features/employees/employees-page.tsx";
import { AddExpensePage } from "../features/expenses/add-expense-page.tsx";
import { ExpenseCategoriesPage } from "../features/expenses/categories-page.tsx";
import { ExpensePage } from "../features/expenses/expense-page.tsx";
import { ExpensesPage } from "../features/expenses/expenses-page.tsx";
import { ImportExpensesPage } from "../features/expenses/import-expenses-page.tsx";
import { FinancePage } from "../features/finance/finance-page.tsx";
import { HomePage } from "../features/home/home-page.tsx";
import { AddProductPage } from "../features/products/add-product-page.tsx";
import { EditProductPage } from "../features/products/edit-product-page.tsx";
import { ImportMenuPage } from "../features/products/import-menu-page.tsx";
import { ProductPage } from "../features/products/product-page.tsx";
import { ProductsPage } from "../features/products/products-page.tsx";
import { ReservationSettingsPage } from "../features/reservation-settings/reservation-settings-page.tsx";
import { AddReservationPage } from "../features/reservations/add-reservation-page.tsx";
import { EditReservationPage } from "../features/reservations/edit-reservation-page.tsx";
import { ReservationPage } from "../features/reservations/reservation-page.tsx";
import { ReservationsPage } from "../features/reservations/reservations-page.tsx";
import { AddRolePage } from "../features/roles/add-role-page.tsx";
import { RolePage } from "../features/roles/role-page.tsx";
import { ReportPage } from "../features/reports/report-page.tsx";
import { RolesPage } from "../features/roles/roles-page.tsx";
import { DayPage } from "../features/sales/day-page.tsx";
import { CashierKeysPage } from "../features/sales/cashier-keys-page.tsx";
import { ImportSalesPage } from "../features/sales/import-sales-page.tsx";
import { SalesPage } from "../features/sales/sales-page.tsx";
import { AddBatchPage } from "../features/stock/add-batch-page.tsx";
import { AddIngredientPage } from "../features/stock/add-ingredient-page.tsx";
import { AddPurchasePage } from "../features/stock/add-purchase-page.tsx";
import { BatchPage } from "../features/stock/batch-page.tsx";
import { BatchesPage } from "../features/stock/batches-page.tsx";
import { EditBatchPage } from "../features/stock/edit-batch-page.tsx";
import { EditIngredientPage } from "../features/stock/edit-ingredient-page.tsx";
import { IngredientPage } from "../features/stock/ingredient-page.tsx";
import { IngredientsPage } from "../features/stock/ingredients-page.tsx";
import { MenuRecipePage } from "../features/stock/menu-recipe-page.tsx";
import { MenuRecipesPage } from "../features/stock/menu-recipes-page.tsx";
import { PurchasePage } from "../features/stock/purchase-page.tsx";
import { PurchasesPage } from "../features/stock/purchases-page.tsx";
import { UsagePage } from "../features/stock/usage-page.tsx";
import { Layout } from "./layout.tsx";
import { MorePage } from "./more-page.tsx";
import { NotFoundPage } from "./not-found-page.tsx";
import { CrashedPage } from "@cerita-kopi/ui/problem.tsx";
import { RequireOwner, RequirePermission } from "./require-access.tsx";
import { RequireLogin } from "@cerita-kopi/ui/auth/require-login.tsx";

export const routes: RouteObject[] = [
  {
    errorElement: <CrashedPage />,
    children: [
      { path: "/login", element: <LoginPage title="Masuk ke back office" /> },
      {
        element: (
          <RequireLogin app="Back office">
            <Layout />
          </RequireLogin>
        ),
        children: [
          { path: "/", element: <HomePage /> },
          { path: "/lainnya", element: <MorePage /> },
          { path: "/akun", element: <AccountPage /> },
          { path: "/produk", element: <ProductsPage /> },
          { path: "/produk/:id", element: <ProductPage /> },
          {
            element: <RequirePermission permission="products" />,
            children: [
              { path: "/produk/baru", element: <AddProductPage /> },
              { path: "/produk/:id/ubah", element: <EditProductPage /> },
              { path: "/produk/impor", element: <ImportMenuPage /> },
              { path: "/produk/kategori", element: <CategoriesPage /> },
              { path: "/produk/kategori/baru", element: <AddCategoryPage /> },
              { path: "/produk/kategori/:id", element: <CategoryPage /> },
            ],
          },
          {
            element: <RequirePermission permission="sales" />,
            children: [
              { path: "/penjualan", element: <SalesPage /> },
              { path: "/penjualan/impor", element: <ImportSalesPage /> },
              { path: "/penjualan/:date", element: <DayPage /> },
              {
                element: <RequireOwner />,
                children: [
                  {
                    path: "/penjualan/kunci-kasir",
                    element: <CashierKeysPage />,
                  },
                ],
              },
            ],
          },
          {
            element: <RequirePermission permission="stock" />,
            children: [
              { path: "/stok", element: <IngredientsPage /> },
              { path: "/stok/bahan/baru", element: <AddIngredientPage /> },
              { path: "/stok/bahan/:id", element: <IngredientPage /> },
              { path: "/stok/bahan/:id/ubah", element: <EditIngredientPage /> },
              { path: "/stok/batch", element: <BatchesPage /> },
              { path: "/stok/batch/baru", element: <AddBatchPage /> },
              { path: "/stok/batch/:id", element: <BatchPage /> },
              { path: "/stok/batch/:id/ubah", element: <EditBatchPage /> },
              { path: "/stok/belanja", element: <PurchasesPage /> },
              { path: "/stok/belanja/baru", element: <AddPurchasePage /> },
              { path: "/stok/belanja/:id", element: <PurchasePage /> },
              { path: "/stok/resep", element: <MenuRecipesPage /> },
              { path: "/stok/resep/:id", element: <MenuRecipePage /> },
              { path: "/stok/pemakaian", element: <UsagePage /> },
            ],
          },
          {
            element: <RequirePermission permission="sales_reports" />,
            children: [{ path: "/laporan", element: <ReportPage /> }],
          },
          {
            element: <RequirePermission permission="finance" />,
            children: [
              { path: "/keuangan", element: <FinancePage /> },
              { path: "/pengeluaran", element: <ExpensesPage /> },
              { path: "/pengeluaran/baru", element: <AddExpensePage /> },
              { path: "/pengeluaran/impor", element: <ImportExpensesPage /> },
              {
                path: "/pengeluaran/kategori",
                element: <ExpenseCategoriesPage />,
              },
              { path: "/pengeluaran/:id", element: <ExpensePage /> },
            ],
          },
          {
            element: <RequirePermission permission="reservations" />,
            children: [
              { path: "/reservasi", element: <ReservationsPage /> },
              { path: "/reservasi/baru", element: <AddReservationPage /> },
              { path: "/reservasi/:id", element: <ReservationPage /> },
              { path: "/reservasi/:id/ubah", element: <EditReservationPage /> },
              {
                element: (
                  <RequirePermission permission="reservation_settings" />
                ),
                children: [
                  {
                    path: "/reservasi/pengaturan",
                    element: <ReservationSettingsPage />,
                  },
                ],
              },
            ],
          },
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
