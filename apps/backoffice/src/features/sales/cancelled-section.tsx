import type { Sale } from "@cerita-kopi/api";
import { ActionList, ActionRow } from "../../components/action-list.tsx";
import { Section } from "../../components/page.tsx";
import { formatMoment } from "../../lib/dates.ts";
import { SaleDetails } from "./sale-details.tsx";
import { SoldItems } from "./sold-items.tsx";

/** What was imported for a day, but does not count any more. */
export function CancelledSection({ sales }: { sales: Sale[] }) {
  return (
    <Section title="Dibatalkan" intro="Tidak dihitung lagi.">
      <ActionList>
        {sales.map((sale) => (
          <CancelledRow key={sale.id} sale={sale} />
        ))}
      </ActionList>
    </Section>
  );
}

function CancelledRow({ sale }: { sale: Sale }) {
  const { savedBy, savedAt, cancellation } = sale;
  if (!cancellation) return null;
  const { by, at, reason } = cancellation;

  return (
    <ActionRow
      title={reason}
      note={
        <>
          Diimpor oleh {savedBy}, {formatMoment(savedAt)}
          <br />
          Dibatalkan oleh {by}, {formatMoment(at)}
        </>
      }
    >
      <SaleDetails sale={sale} />
      <SoldItems sold={sale} />
    </ActionRow>
  );
}
