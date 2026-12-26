import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { mayGiveDiscount } from "../accounts/accounts.ts";
import { isAdmin, useAccount } from "../accounts/session.ts";
import { useOpenBill } from "../bills/use-bill.ts";
import {
  listChoices,
  menuQuery,
  soldOutQuery,
  type ChoiceGroup,
} from "../menu/menu.ts";
import { nameOf } from "../payment/payment.ts";
import { usePay } from "../payment/use-pay.ts";
import { PaidPage } from "../receipt/paid-page.tsx";
import { ClearButton } from "./clear-button.tsx";
import { OrderForm } from "./order-form.tsx";
import {
  emptyOrder,
  isStarted,
  withLatestPrices,
  type Order,
} from "./order.ts";
import { saveTill, tillQuery, type Till } from "./till.ts";
import styles from "./order-page.module.css";

export function OrderPage() {
  const till = useQuery(tillQuery);
  const menu = useQuery(menuQuery);
  const soldOut = useQuery(soldOutQuery);
  usePageTitle("Kasir");

  const failure = till.error ?? menu.error ?? soldOut.error;
  if (failure) return <Notice kind="error">{failure.message}</Notice>;
  // What is there before that is from the last time the page was open.
  if (!till.isFetchedAfterMount || menu.isPending || soldOut.isPending)
    return <Waiting />;
  if (!menu.data) return <NoMenu />;
  return (
    <TillPage
      saved={till.data!}
      menu={listChoices(menu.data.items, soldOut.data ?? [])}
    />
  );
}

function NoMenu() {
  const admin = isAdmin(useAccount());
  return (
    <div className={styles.empty}>
      <h1>Belum ada menu</h1>
      {admin ? (
        <>
          <p>Impor file menu dari back office terlebih dahulu.</p>
          <div>
            <ButtonLink to="/menu">Impor menu</ButtonLink>
          </div>
        </>
      ) : (
        <p>Minta admin mengimpor menu dari back office.</p>
      )}
    </div>
  );
}

type TillPageProps = {
  /** Where it was when the app closed. */
  saved: Till;
  menu: ChoiceGroup[];
};

function TillPage({ saved, menu }: TillPageProps) {
  const [{ order: chosen, paid }, setTill] = useState(saved);
  const account = useAccount();
  const pay = usePay();
  const open = useOpenBill();

  useEffect(() => {
    // Without it, the order is still on the screen. Paying does need it, and
    // says so when it fails.
    saveTill({ order: chosen, paid }).catch(() => {});
  }, [chosen, paid]);

  if (paid) {
    return (
      <PaidPage paid={paid} onDone={() => setTill({ order: emptyOrder })} />
    );
  }
  if (pay.isPending) return <Waiting />;

  const order: Order = {
    ...chosen,
    items: withLatestPrices(
      chosen.items,
      menu.flatMap((category) => category.choices),
    ),
    // It can be from whoever was logged in before.
    discount: mayGiveDiscount(account) ? chosen.discount : undefined,
  };
  const problem = pay.error ?? open.error;
  return (
    <OrderForm
      title="Pesanan"
      action={
        isStarted(order) && (
          <ClearButton onClear={() => setTill({ order: emptyOrder })} />
        )
      }
      start={problem ? "order" : "menu"}
      menu={menu}
      order={order}
      later={{
        label: "Open bill",
        onClick: () => {
          if (open.isPending) return;
          open.mutate(order, {
            onSuccess: () => setTill({ order: emptyOrder }),
          });
        },
      }}
      onChange={(update) => {
        if (pay.isError) pay.reset();
        if (!open.isIdle) open.reset();
        setTill((latest) => ({ order: update(latest.order) }));
      }}
      onPaid={(paidOrder, payment) => {
        open.reset();
        pay.mutate(
          { order: paidOrder, payment },
          { onSuccess: (saved) => setTill({ order: emptyOrder, paid: saved }) },
        );
      }}
    >
      {problem && <Notice kind="error">{problem.message}</Notice>}
      {open.data && (
        <Notice kind="success">
          {nameOf(open.data)} disimpan sebagai open bill. Lihat di halaman
          Pesanan.
        </Notice>
      )}
    </OrderForm>
  );
}
