import { Button } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Page } from "../../components/page.tsx";
import { CancelOrderWindow } from "../history/cancel-order-window.tsx";
import {
  listChoices,
  menuQuery,
  soldOutQuery,
  type ChoiceGroup,
} from "../menu/menu.ts";
import { OrderForm } from "../order/order-form.tsx";
import { PaidPage } from "../receipt/paid-page.tsx";
import { isCancelled, type Bill } from "./bill.ts";
import { billQuery } from "./bills.ts";
import { openedLine } from "./opened-line.ts";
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
  if (!bill.data || isCancelled(bill.data)) return <ClosedBill />;
  return (
    <ShowBill
      saved={bill.data}
      menu={listChoices(menu.data?.items ?? [], soldOut.data ?? [])}
    />
  );
}

const ClosedBill = () => (
  <Page title="Open bill" parent={{ to: "/pesanan", label: "Pesanan" }}>
    <p>Bill ini sudah dibayar atau dibatalkan.</p>
  </Page>
);

type ShowBillProps = { saved: Bill; menu: ChoiceGroup[] };

/**
 * Every change is saved right away. The prices stay as they were when the
 * customer ordered.
 */
function ShowBill({ saved, menu }: ShowBillProps) {
  const { id, number } = saved;
  const [order, setOrder] = useState(saved.order);
  const [cancelling, setCancelling] = useState(false);
  const navigate = useNavigate();
  const change = useChangeBill(id);
  const pay = usePayBill(id);
  const cancel = useCancelBill(id);

  const { mutate: keep } = change;
  useEffect(() => {
    if (order !== saved.order) keep(order);
  }, [order, saved.order, keep]);

  if (pay.data)
    return <PaidPage paid={pay.data} onDone={() => void navigate("/")} />;
  if (pay.isPending) return <Waiting />;

  const problem = pay.error ?? cancel.error ?? change.error;
  return (
    <>
      <OrderForm
        title={`Pesanan ${number}`}
        action={
          <Button look="secondary" onClick={() => setCancelling(true)}>
            Batalkan
          </Button>
        }
        start="order"
        menu={menu}
        order={order}
        later={{
          label: "Bayar nanti",
          onClick: () => void navigate("/pesanan"),
        }}
        onChange={setOrder}
        onPaid={(paidOrder, payment) =>
          pay.mutate({ order: paidOrder, payment })
        }
      >
        <p className={styles.opened}>
          {openedLine(saved)}. Perubahan langsung tersimpan.
        </p>
        {problem && <Notice kind="error">{problem.message}</Notice>}
      </OrderForm>
      {cancelling && (
        <CancelOrderWindow
          number={number}
          explanation="Bill-nya ditutup tanpa dibayar, tapi catatannya tetap ada."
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
