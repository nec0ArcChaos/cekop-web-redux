import type { Order, POSSales } from "@cerita-kopi/api";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { CancelOrderWindow } from "@cerita-kopi/ui/cancel-order-window.tsx";
import { itemName } from "@cerita-kopi/ui/menu/item-name.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import {
  nameOfDiscount,
  paymentNames,
  serviceNames,
} from "@cerita-kopi/ui/order-names.ts";
import { useState } from "react";
import { ActionList, ActionRow } from "../../components/action-list.tsx";
import { Section } from "../../components/page.tsx";
import { formatMoment } from "../../lib/dates.ts";
import { formatNumber } from "../../lib/numbers.ts";
import { useCancelOrder } from "./sales.ts";
import { SoldItems } from "./sold-items.tsx";
import styles from "./pos-sections.module.css";

/** What the POS sold on a day. */
export function POSSection({ pos }: { pos: POSSales }) {
  const { orders, cash, qris } = pos;
  return (
    <Section
      title="Terjual"
      intro={`${formatNumber(orders)} pesanan dari kasir. ${paymentNames.cash} ${formatRupiah(cash)}, ${paymentNames.qris} ${formatRupiah(qris)}.`}
    >
      <SoldItems sold={pos} />
    </Section>
  );
}

export function OrdersSection({ orders }: { orders: Order[] }) {
  return (
    <Section title="Pesanan" intro="Yang terakhir di atas.">
      <ActionList>
        {orders.map((order) => (
          <OrderRow key={order.id} order={order} />
        ))}
      </ActionList>
    </Section>
  );
}

function OrderRow({ order }: { order: Order }) {
  const { number, customerName, madeBy, madeAt, service, payment } = order;
  const { items, discount, discountPercent, total, cancellation } = order;
  const user = useUser();

  return (
    <ActionRow
      title={[`Nomor ${number}`, customerName].filter(Boolean).join(", ")}
      note={
        <>
          {formatMoment(madeAt)}, oleh {madeBy}
          <br />
          {serviceNames[service]}, {paymentNames[payment]}
          {cancellation && (
            <>
              <br />
              Dibatalkan oleh {cancellation.by}, {formatMoment(cancellation.at)}
              : {cancellation.reason}
            </>
          )}
        </>
      }
      action={
        cancellation ? (
          <s>{formatRupiah(total)}</s>
        ) : (
          <strong>{formatRupiah(total)}</strong>
        )
      }
    >
      {items.map(({ variantId, product, variant, quantity }) => (
        <p key={variantId}>
          {quantity} × {itemName(product, variant)}
        </p>
      ))}
      {discount > 0 && (
        <p>
          {nameOfDiscount(discountPercent)}: −{formatRupiah(discount)}
        </p>
      )}
      {!cancellation && user.permissions.includes("sales_reports") && (
        <CancelButton order={order} />
      )}
    </ActionRow>
  );
}

function CancelButton({ order: { id, number } }: { order: Order }) {
  const cancel = useCancelOrder(id);
  const [asking, setAsking] = useState(false);
  return (
    <div className={styles.cancel}>
      <Button look="secondary" onClick={() => setAsking(true)}>
        Batalkan <span className="visually-hidden">nomor {number}</span>
      </Button>
      {asking && (
        <CancelOrderWindow
          number={number}
          onCancel={async (reason) => {
            await cancel.mutateAsync({ reason });
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
}
