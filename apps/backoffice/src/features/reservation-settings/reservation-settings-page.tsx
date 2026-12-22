import { useQuery } from "@tanstack/react-query";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { BartendersSection } from "./bartenders-section.tsx";
import { ClosingsSection } from "./closings-section.tsx";
import { MessagesSection } from "./messages-section.tsx";
import { PriceSection } from "./price-section.tsx";
import { settingsQuery } from "./reservation-settings.ts";
import { ScheduleSection } from "./schedule-section.tsx";
import { WebsiteSection } from "./website-section.tsx";

export function ReservationSettingsPage() {
  const settings = useQuery(settingsQuery);

  return (
    <Page
      title="Pengaturan reservasi"
      parent={{ to: "/reservasi", label: "Reservasi" }}
    >
      <Loaded query={settings}>
        {({ schedule, messages, website, price }) => (
          <>
            <ClosingsSection />
            <ScheduleSection schedule={schedule} />
            <BartendersSection />
            <PriceSection price={price} />
            <WebsiteSection website={website} />
            <MessagesSection messages={messages} />
          </>
        )}
      </Loaded>
    </Page>
  );
}
