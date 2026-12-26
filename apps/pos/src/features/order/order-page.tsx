import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { mayGiveDiscount } from "../accounts/accounts.ts";
import { isAdmin, useAccount } from "../accounts/session.ts";
import { MenuPanel } from "../menu/menu-panel.tsx";
import {
  listChoices,
  menuQuery,
  soldOutQuery,
  type ChoiceGroup,
} from "../menu/menu.ts";
import { SoldOutButton } from "../menu/sold-out-button.tsx";
import { PaymentWindow } from "../payment/payment-window.tsx";
import type { Payment } from "../payment/payment.ts";
import { usePay } from "../payment/use-pay.ts";
import { PaidPage } from "../receipt/paid-page.tsx";
import { ClearButton } from "./clear-button.tsx";
import { OrderPanel } from "./order-panel.tsx";
import {
  addItem,
  calculate,
  countItems,
  emptyOrder,
  isStarted,
  withLatestPrices,
  type Order,
  type OrderUpdate,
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
          <p>Impor file menu dari back office dulu.</p>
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
  const [{ order, paid }, setTill] = useState(saved);
  const pay = usePay();

  useEffect(() => {
    // Without it, the order is still on the screen. Paying does need it, and
    // says so when it fails.
    saveTill({ order, paid }).catch(() => {});
  }, [order, paid]);

  if (paid) {
    return (
      <PaidPage paid={paid} onDone={() => setTill({ order: emptyOrder })} />
    );
  }
  if (pay.isPending) return <Waiting />;
  return (
    <OrderForm
      menu={menu}
      order={order}
      problem={pay.error?.message}
      onChange={(update) => {
        if (pay.isError) pay.reset();
        setTill((latest) => ({ order: update(latest.order) }));
      }}
      onPaid={(paidOrder, payment) =>
        pay.mutate(
          { order: paidOrder, payment },
          { onSuccess: (saved) => setTill({ order: emptyOrder, paid: saved }) },
        )
      }
    />
  );
}

type OrderFormProps = {
  menu: ChoiceGroup[];
  order: Order;
  problem: string | undefined;
  onChange: (update: OrderUpdate) => void;
  onPaid: (order: Order, payment: Payment) => void;
};

/** On a phone, the menu and the order take turns. */
function OrderForm({
  menu,
  order: chosen,
  problem,
  onChange,
  onPaid,
}: OrderFormProps) {
  const account = useAccount();
  const [showing, setShowing] = useState<"menu" | "order">(
    problem ? "order" : "menu",
  );
  const [paying, setPaying] = useState<Order>();
  const menuTitle = useRef<HTMLHeadingElement>(null);
  const orderTitle = useRef<HTMLHeadingElement>(null);

  const choices = menu.flatMap((category) => category.choices);
  const mayDiscount = mayGiveDiscount(account);
  const order = {
    ...chosen,
    items: withLatestPrices(chosen.items, choices),
    // It can be from whoever was logged in before.
    discount: mayDiscount ? chosen.discount : undefined,
  };
  const { items } = order;

  return (
    <div className={styles.page} data-showing={showing}>
      <section className={styles.menu}>
        <div className={styles.title}>
          <h1 ref={menuTitle} tabIndex={-1}>
            Menu
          </h1>
          <SoldOutButton menu={menu} />
        </div>
        <MenuPanel
          menu={menu}
          items={items}
          onAdd={(choice) =>
            onChange((latest) => ({
              ...latest,
              items: addItem(latest.items, choice),
            }))
          }
        />
      </section>
      <section className={styles.order}>
        <div className={styles.title}>
          <h1 ref={orderTitle} tabIndex={-1}>
            Pesanan
          </h1>
          <div className={styles.back}>
            <Button
              look="secondary"
              onClick={() => {
                flushSync(() => setShowing("menu"));
                menuTitle.current?.focus();
              }}
            >
              Kembali ke menu
            </Button>
          </div>
          {isStarted(order) && (
            <ClearButton onClear={() => onChange(() => emptyOrder)} />
          )}
        </div>
        {problem && <Notice kind="error">{problem}</Notice>}
        <OrderPanel
          order={order}
          soldOut={
            new Set(
              choices.filter(({ soldOut }) => soldOut).map(({ code }) => code),
            )
          }
          mayGiveDiscount={mayDiscount}
          onChange={onChange}
          // The price must not change once the customer has heard it.
          onPay={() => setPaying(order)}
        />
      </section>
      {/* Also there without items, because it would appear under a second tap. */}
      <div className={styles.bar}>
        <p>
          {countItems(items)} item
          <strong>{formatRupiah(calculate(order).total)}</strong>
        </p>
        <Button
          onClick={() => {
            flushSync(() => setShowing("order"));
            orderTitle.current?.focus();
          }}
        >
          Lihat pesanan
        </Button>
      </div>
      {paying && (
        <PaymentWindow
          total={calculate(paying).total}
          onPay={(payment) => onPaid(paying, payment)}
          onClose={() => setPaying(undefined)}
        />
      )}
    </div>
  );
}
