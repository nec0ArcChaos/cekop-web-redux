import type { CashCount, Order } from "@cerita-kopi/api";
import { CashSummary } from "@cerita-kopi/ui/cash-summary.tsx";
import { compareCash, kindNames, toCashCount } from "@cerita-kopi/ui/cash.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { ActionList, ActionRow } from "../../components/action-list.tsx";
import { Section } from "../../components/page.tsx";
import { formatMoment } from "../../lib/dates.ts";

type CashSectionProps = { counts: CashCount[]; orders: Order[] };

/** Whether the money in the drawer was right on a day. */
export function CashSection({ counts, orders }: CashSectionProps) {
  const cash = compareCash(
    counts.map(toCashCount),
    orders
      .filter(({ payment }) => payment === "cash")
      .map(({ total, madeAt, cancellation }) => ({
        total,
        paidAt: new Date(madeAt),
        cancelledAt: cancellation && new Date(cancellation.at),
      })),
  );
  const { opening, closing, soldLater } = cash;
  const replaced = counts.filter(
    ({ id }) => id !== opening?.id && id !== closing?.id,
  );

  return (
    <Section
      title="Kas"
      intro={
        closing
          ? `Dihitung waktu tutup oleh ${closing.by}, ${formatMoment(closing.at.toISOString())}.`
          : "Belum dihitung waktu tutup."
      }
    >
      <CashSummary cash={cash} />
      {closing?.note && <p>Catatan: {closing.note}</p>}
      {!opening && <p>Uang awalnya tidak dihitung.</p>}
      {soldLater !== 0 && (
        <p>
          {soldLater > 0 ? "Penjualan tunai" : "Uang yang dikembalikan"} sesudah
          dihitung: {formatRupiah(Math.abs(soldLater))}.
        </p>
      )}
      {replaced.length > 0 && (
        <>
          <p>Hitungan yang sudah diganti:</p>
          <ActionList>
            {replaced.map((count) => (
              <ReplacedCount key={count.id} count={count} />
            ))}
          </ActionList>
        </>
      )}
    </Section>
  );
}

function ReplacedCount({ count }: { count: CashCount }) {
  const { kind, amount, note, by, at } = count;
  return (
    <ActionRow
      title={kindNames[kind]}
      note={
        <>
          {formatMoment(at)}, oleh {by}
          {note && (
            <>
              <br />
              Catatan: {note}
            </>
          )}
        </>
      }
      action={<s>{formatRupiah(amount)}</s>}
    />
  );
}
