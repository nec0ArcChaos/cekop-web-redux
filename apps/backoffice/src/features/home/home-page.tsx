import { Page, Section } from "../../components/page.tsx";
import { formatLongDate } from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { DateList } from "../reservations/reservation-list.tsx";
import { RecentDays } from "../sales/day-list.tsx";

export function HomePage() {
  const { name, permissions } = useUser();
  const today = useToday();
  const reservations = permissions.includes("reservations");
  const sales = permissions.includes("sales");

  return (
    <Page title="Hari ini" intro={formatLongDate(today)}>
      {reservations && (
        <Section look="plain" title="Reservasi">
          <DateList date={today} />
        </Section>
      )}
      {sales && (
        <Section look="plain" title="Penjualan">
          <RecentDays />
        </Section>
      )}
      {!reservations && !sales && (
        <p>Halo, {name}. Semua yang bisa kamu buka ada di menu.</p>
      )}
    </Page>
  );
}
