import { ApiError, type DaySales } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { useParams } from "react-router";
import { Loaded } from "../../components/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { Waiting } from "../../components/waiting.tsx";
import { isDate } from "../../lib/dates.ts";
import { dayQuery } from "./sales.ts";

type LoadDayProps = {
  /** Waits for what the server has now, and skips what is still in memory. */
  fresh?: boolean;
  children: (day: DaySales) => ReactNode;
};

/** Gets what was sold on the date in the address. */
export function LoadDay({ fresh, children }: LoadDayProps) {
  const { date = "" } = useParams();
  const day = useQuery(dayQuery(date));
  const { error } = day;
  if (fresh && !day.isFetchedAfterMount) return <Waiting />;

  // The date can be in the future, or too long ago for this user.
  if (error instanceof ApiError && [403, 422].includes(error.status)) {
    return (
      <Page
        title="Penjualan tidak bisa dibuka"
        parent={{ to: "/penjualan", label: "Penjualan" }}
      >
        <p>{isDate(date) ? error.message : "Alamatnya mungkin salah ketik."}</p>
      </Page>
    );
  }
  return (
    <Loaded query={day}>
      {(found) => (
        // With another date in the address, the page has to start over.
        <Fragment key={found.date}>{children(found)}</Fragment>
      )}
    </Loaded>
  );
}
