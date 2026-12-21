import type { DaySales } from "@cerita-kopi/api";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatLongDate, formatMoment, monthOf } from "../../lib/dates.ts";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { CancelSection } from "./cancel-section.tsx";
import { CancelledSection } from "./cancelled-section.tsx";
import { CashSection } from "./cash-section.tsx";
import { LoadDay } from "./load-day.tsx";
import { OrdersSection, POSSection } from "./pos-sections.tsx";
import { useCancelSales } from "./sales.ts";
import { SoldItems } from "./sold-items.tsx";
import { pageOfMonth } from "./use-chosen-month.ts";

export function DayPage() {
  return <LoadDay>{(day) => <ShowDay day={day} />}</LoadDay>;
}

function ShowDay({ day }: { day: DaySales }) {
  const user = useUser();
  const { date, pos, orders, cashCounts, version, sale, cancelled } = day;
  const cancel = useCancelSales(date);
  const form = `/penjualan/${date}/isi`;

  return (
    <Page
      title={formatLongDate(date)}
      parent={{ to: pageOfMonth(monthOf(date)), label: "Penjualan" }}
      actions={
        sale &&
        !pos && (
          <ButtonLink look="secondary" to={form}>
            Ubah
          </ButtonLink>
        )
      }
    >
      {cancel.isSuccess && (
        <Notice kind="success">Penjualannya sudah dibatalkan.</Notice>
      )}
      {pos && <POSSection pos={pos} />}
      {cashCounts.length > 0 && (
        <CashSection counts={cashCounts} orders={orders} />
      )}
      {sale && (
        <Section
          title={pos ? "Diisi dengan tangan" : "Terjual"}
          intro={[
            pos && "Tidak dihitung, karena yang dihitung pesanan dari kasir.",
            `Disimpan oleh ${sale.savedBy}, ${formatMoment(sale.savedAt)}`,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <SoldItems sold={sale} />
        </Section>
      )}
      {!pos && !sale && (
        <Section title="Belum diisi">
          <p>Isi berapa yang terjual di tanggal ini.</p>
          <div>
            <ButtonLink to={form}>Isi penjualan</ButtonLink>
          </div>
        </Section>
      )}
      {sale && !pos && user.permissions.includes("sales_reports") && (
        <CancelSection
          onCancel={async (reason) => {
            await cancel.mutateAsync({ version, reason });
          }}
        />
      )}
      {cancelled.length > 0 && <CancelledSection sales={cancelled} />}
      {orders.length > 0 && <OrdersSection orders={orders} />}
    </Page>
  );
}
