import type { DaySales } from "@cerita-kopi/api";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatLongDate, formatMoment, monthOf } from "../../lib/dates.ts";
import { UsedOnDay } from "../stock/used-ingredients.tsx";
import { CancelSection } from "./cancel-section.tsx";
import { CancelledSection } from "./cancelled-section.tsx";
import { LoadDay } from "./load-day.tsx";
import { SaleDetails } from "./sale-details.tsx";
import { useCancelSales } from "./sales.ts";
import { SoldItems } from "./sold-items.tsx";
import { pageOfMonth } from "./use-chosen-month.ts";

export function DayPage() {
  return <LoadDay>{(day) => <ShowDay day={day} />}</LoadDay>;
}

function ShowDay({ day }: { day: DaySales }) {
  const user = useUser();
  const { date, version, sale, cancelled } = day;
  const cancel = useCancelSales(date);

  return (
    <Page
      title={formatLongDate(date)}
      parent={{ to: pageOfMonth(monthOf(date)), label: "Penjualan" }}
      actions={
        sale && (
          <ButtonLink look="secondary" to="/penjualan/impor">
            Impor lagi
          </ButtonLink>
        )
      }
    >
      {cancel.isSuccess && (
        <Notice kind="success">Penjualannya sudah dibatalkan.</Notice>
      )}
      {sale && (
        <Section
          title="Terjual"
          intro={`Diimpor oleh ${sale.savedBy}, ${formatMoment(sale.savedAt)}`}
        >
          <SaleDetails sale={sale} />
          <SoldItems sold={sale} />
        </Section>
      )}
      {sale && user.permissions.includes("stock") && <UsedOnDay date={date} />}
      {!sale && (
        <Section title="Belum diimpor">
          <p>Impor file penjualan dari kasir untuk tanggal ini.</p>
          <div>
            <ButtonLink to="/penjualan/impor">Impor penjualan</ButtonLink>
          </div>
        </Section>
      )}
      {sale && user.permissions.includes("sales_reports") && (
        <CancelSection
          onCancel={async (reason) => {
            await cancel.mutateAsync({ version, reason });
          }}
        />
      )}
      {cancelled.length > 0 && <CancelledSection sales={cancelled} />}
    </Page>
  );
}
