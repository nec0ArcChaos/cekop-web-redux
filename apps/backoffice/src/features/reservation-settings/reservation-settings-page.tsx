import { useQuery } from "@tanstack/react-query";
import { Loaded } from "../../components/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { ClosingsSection } from "./closings-section.tsx";
import { MessagesSection } from "./messages-section.tsx";
import { settingsQuery } from "./reservation-settings.ts";
import { ScheduleSection } from "./schedule-section.tsx";

export function ReservationSettingsPage() {
  const settings = useQuery(settingsQuery);

  return (
    <Page
      title="Pengaturan reservasi"
      parent={{ to: "/reservasi", label: "Reservasi" }}
    >
      <Loaded query={settings}>
        {({ schedule, messages }) => (
          <>
            <ClosingsSection />
            <ScheduleSection schedule={schedule} />
            <MessagesSection messages={messages} />
          </>
        )}
      </Loaded>
    </Page>
  );
}
