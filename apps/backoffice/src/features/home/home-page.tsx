import { Page, Section } from "../../components/page.tsx";
import { formatLongDate } from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";
import { useUser } from "../auth/session.ts";
import { DateList } from "../reservations/reservation-list.tsx";

export function HomePage() {
  const user = useUser();
  const today = useToday();

  return (
    <Page title="Hari ini" intro={formatLongDate(today)}>
      {user.permissions.includes("reservations") ? (
        <Section look="plain" title="Reservasi">
          <DateList date={today} />
        </Section>
      ) : (
        <p>Halo, {user.name}. Penjualan hari ini akan tampil di sini.</p>
      )}
    </Page>
  );
}
