import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { CancelledBecause } from "../history/cancelled-because.tsx";
import { OrderCard } from "../history/order-card.tsx";
import { nameOf } from "../payment/payment.ts";
import { isCancelled, type Bill } from "./bill.ts";
import { openedLine } from "./opened-line.ts";

export function BillCard({ bill }: { bill: Bill }) {
  return (
    <OrderCard shown={bill} about={openedLine(bill)}>
      {isCancelled(bill) ? (
        <CancelledBecause cancellation={bill.cancellation} />
      ) : (
        <ButtonLink to={`/pesanan/bill/${bill.id}`}>
          Buka <span className="visually-hidden">{nameOf(bill)}</span>
        </ButtonLink>
      )}
    </OrderCard>
  );
}
