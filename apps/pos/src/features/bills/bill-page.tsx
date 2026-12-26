import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Page } from "../../components/page.tsx";
import { useAccount } from "../accounts/session.ts";
import { OpenBillMark, OrderMarks } from "../checker/order-marks.tsx";
import { nothingMade, withItem, withoutRemoved } from "../checker/progress.ts";
import { CancelOrderWindow } from "../history/cancel-order-window.tsx";
import { CancelledBecause } from "../history/cancelled-because.tsx";
import {
  listChoices,
  menuQuery,
  soldOutQuery,
  type ChoiceGroup,
} from "../menu/menu.ts";
import { OrderForm } from "../order/order-form.tsx";
import { itemsLine } from "../order/order.ts";
import { nameOf } from "../payment/payment.ts";
import { PaidPage } from "../receipt/paid-page.tsx";
import { isCancelled, type Bill, type CancelledBill } from "./bill.ts";
import { billQuery, type BillChange } from "./bills.ts";
import { openedSince } from "./opened-since.ts";
import styles from "./bill-page.module.css";
import { useCancelBill, useChangeBill, usePayBill } from "./use-bill.ts";

export function BillPage() {
  const { id = "" } = useParams();
  const bill = useQuery(billQuery(id));
  const menu = useQuery(menuQuery);
  const soldOut = useQuery(soldOutQuery);
  usePageTitle("Open bill");

  const failure = bill.error ?? menu.error ?? soldOut.error;
  if (failure) return <Notice kind="error">{failure.message}</Notice>;
  // What is there before that is from the last time the page was open.
  if (!bill.isFetchedAfterMount || menu.isPending || soldOut.isPending)
    return <Waiting />;
  if (!bill.data) return <NoBill />;
  if (isCancelled(bill.data)) return <ShowCancelled bill={bill.data} />;
  return (
    <ShowBill
      saved={bill.data}
      menu={listChoices(menu.data?.items ?? [], soldOut.data ?? [])}
    />
  );
}

const orders = { to: "/pesanan", label: "Pesanan" };

const NoBill = () => (
  <Page title="Open bill" parent={orders}>
    <p>Open bill ini sudah dibayar atau dibatalkan.</p>
  </Page>
);

const ShowCancelled = ({ bill }: { bill: CancelledBill }) => (
  <Page title={nameOf(bill)} parent={orders}>
    <p>
      <OrderMarks shown={bill} />
    </p>
    <CancelledBecause cancellation={bill.cancellation} />
    <p>{itemsLine(bill.order.items)}</p>
  </Page>
);

type ShowBillProps = { saved: Bill; menu: ChoiceGroup[] };

/**
 * Every change is saved right away. The prices stay as they were when the
 * customer ordered.
 */
function ShowBill({ saved, menu }: ShowBillProps) {
  const { id, number } = saved;
  const [opened] = useState<BillChange>({
    order: saved.order,
    progress: saved.progress ?? nothingMade,
  });
  const [bill, setBill] = useState(opened);
  const { order, progress } = bill;
  const [cancelling, setCancelling] = useState(false);
  const navigate = useNavigate();
  const { id: by, name } = useAccount();
  const change = useChangeBill(id);
  const pay = usePayBill(id);
  const cancel = useCancelBill(id);

  const { mutate: keep } = change;
  useEffect(() => {
    if (bill === opened) return;
    // While someone types another name, the bill keeps the one it had.
    const customerName =
      bill.order.customerName.trim() || opened.order.customerName;
    keep({ ...bill, order: { ...bill.order, customerName } });
  }, [bill, opened, keep]);

  if (pay.data)
    return <PaidPage paid={pay.data} onDone={() => void navigate("/")} />;
  if (pay.isPending) return <Waiting />;

  const problem = pay.error ?? cancel.error ?? change.error;
  return (
    <>
      <OrderForm
        title={`Pesanan ${number}`}
        above={
          <div className={styles.buttons}>
            <ButtonLink look="secondary" to="/pesanan">
              Kembali
            </ButtonLink>
            <Button look="secondary" onClick={() => setCancelling(true)}>
              Batalkan pesanan
            </Button>
          </div>
        }
        start="order"
        menu={menu}
        order={order}
        checks={{
          progress,
          onCheck: (item, ready) =>
            setBill((latest) => ({
              ...latest,
              progress: withItem(latest.progress, item, ready, {
                id: by,
                name,
              }),
            })),
        }}
        onChange={(update) =>
          setBill((latest) => {
            const next = update(latest.order);
            const made = withoutRemoved(latest.progress, next.items);
            return { order: next, progress: made };
          })
        }
        onPaid={(paidOrder, payment) =>
          pay.mutate({ order: paidOrder, payment })
        }
      >
        <p className={styles.opened}>
          <OpenBillMark /> Dibuka {openedSince(saved)} oleh{" "}
          {saved.openedBy.name}. Perubahan tersimpan otomatis.
        </p>
        {problem && <Notice kind="error">{problem.message}</Notice>}
      </OrderForm>
      {cancelling && (
        <CancelOrderWindow
          number={number}
          explanation="Open bill ini ditutup tanpa pembayaran, tetapi catatannya tetap tersimpan."
          // If it fails, the page shows why.
          onCancel={(reason) =>
            cancel.mutateAsync(reason).then(
              () => void navigate("/pesanan"),
              () => {},
            )
          }
          onClose={() => setCancelling(false)}
        />
      )}
    </>
  );
}
