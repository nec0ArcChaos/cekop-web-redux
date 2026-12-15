import { useQuery } from "@tanstack/react-query";
import { Loaded } from "../../components/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { ClosingsSection } from "./closings-section.tsx";
import { MessagesSection } from "./messages-section.tsx";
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
        {({ schedule, messages, website }) => (
          <>
            <ClosingsSection />
            <ScheduleSection schedule={schedule} />
            <WebsiteSection website={website} />
            <MessagesSection messages={messages} />
          </>
        )}
      </Loaded>
    </Page>
  );
}
