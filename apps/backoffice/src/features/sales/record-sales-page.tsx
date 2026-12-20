import type { Category, DaySales } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import {
  formatLongDate,
  formatShortDate,
  monthOf,
  nameOfDate,
} from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { LoadDay } from "./load-day.tsx";
import { SalesForm } from "./sales-form.tsx";
import { useSaveSales } from "./sales.ts";
import { pageOfMonth } from "./use-chosen-month.ts";

export function RecordSalesPage() {
  const menu = useQuery(menuQuery);

  return (
    <LoadDay fresh>
      {(day) => (
        <Loaded query={menu}>
          {(categories) => <RecordSales day={day} menu={categories} />}
        </Loaded>
      )}
    </LoadDay>
  );
}

function RecordSales({ day, menu }: { day: DaySales; menu: Category[] }) {
  // The fields keep what they started with, even if someone else changes the
  // day meanwhile. With this version, the server notices that.
  const [opened] = useState(day);
  const { date, pos, version, sale, cancelled } = opened;
  const save = useSaveSales(date);
  const navigate = useNavigate();
  const today = useToday();
  const page = `/penjualan/${date}`;
  if (pos) return <Navigate to={page} replace />;

  // What was cancelled is only on the page of that day.
  const parent =
    sale || cancelled.length > 0
      ? { to: page, label: formatShortDate(date) }
      : { to: pageOfMonth(monthOf(date)), label: "Penjualan" };

  return (
    <Page
      title={sale ? "Ubah penjualan" : "Isi penjualan"}
      intro={[nameOfDate(date, today), formatLongDate(date)]
        .filter(Boolean)
        .join(", ")}
      parent={parent}
    >
      {menu.some(({ products }) => products.length > 0) ? (
        <SalesForm
          day={opened}
          menu={menu}
          onSubmit={async (items) => {
            await save.mutateAsync({ version, items });
            await navigate(page, { replace: true });
          }}
        />
      ) : (
        <Section title="Isi menu dulu">
          <p>Belum ada produk yang dijual.</p>
          <div>
            <ButtonLink to="/produk">Buka produk</ButtonLink>
          </div>
        </Section>
      )}
    </Page>
  );
}
