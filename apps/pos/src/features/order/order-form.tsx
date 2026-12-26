import { Button } from "@cerita-kopi/ui/button.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { mayGiveDiscount } from "../accounts/accounts.ts";
import { useAccount } from "../accounts/session.ts";
import type { ItemChecks } from "../checker/item-check.tsx";
import { MenuPanel } from "../menu/menu-panel.tsx";
import type { ChoiceGroup } from "../menu/menu.ts";
import { SoldOutButton } from "../menu/sold-out-button.tsx";
import { PaymentWindow } from "../payment/payment-window.tsx";
import type { Payment } from "../payment/payment.ts";
import { OrderPanel, type PayLater } from "./order-panel.tsx";
import {
  addItem,
  calculate,
  countItems,
  type Order,
  type OrderUpdate,
} from "./order.ts";
import styles from "./order-form.module.css";

type OrderFormProps = {
  title: string;
  /** Above the title of the order. */
  above?: ReactNode;
  /** At the end of the title, such as for starting over. */
  action?: ReactNode;
  /** Between the title and the order. */
  children?: ReactNode;
  /** What a phone shows first. */
  start?: "menu" | "order";
  menu: ChoiceGroup[];
  order: Order;
  /** Only if it can be kept without paying now. */
  later?: PayLater;
  checks?: ItemChecks;
  onChange: (update: OrderUpdate) => void;
  onPaid: (order: Order, payment: Payment) => void;
};

/** The menu with the order next to it. On a phone, they take turns. */
export function OrderForm({
  title,
  above,
  action,
  children,
  start = "menu",
  menu,
  order,
  later,
  checks,
  onChange,
  onPaid,
}: OrderFormProps) {
  const [showing, setShowing] = useState(start);
  const [paying, setPaying] = useState<Order>();
  const [missesName, setMissesName] = useState(false);
  const nameField = useRef<HTMLInputElement>(null);
  const menuTitle = useRef<HTMLHeadingElement>(null);
  const orderTitle = useRef<HTMLHeadingElement>(null);

  const mayDiscount = mayGiveDiscount(useAccount());
  const choices = menu.flatMap((category) => category.choices);

  /** Staff call out the name, and search for the order by it. */
  function withName(next: () => void) {
    if (order.customerName.trim()) return next();
    setMissesName(true);
    nameField.current?.focus();
  }
  // The price must not change once the customer has heard it.
  const startPaying = () => withName(() => setPaying(order));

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
          items={order.items}
          onAdd={(choice) =>
            onChange((latest) => ({
              ...latest,
              items: addItem(latest.items, choice),
            }))
          }
        />
      </section>
      <section className={styles.order}>
        {above}
        <div className={styles.title}>
          <h1 ref={orderTitle} tabIndex={-1}>
            {title}
          </h1>
          <div className={styles.back}>
            <Button
              look="secondary"
              onClick={() => {
                flushSync(() => setShowing("menu"));
                menuTitle.current?.focus();
              }}
            >
              {start === "menu" ? "Kembali ke menu" : "Tambah menu"}
            </Button>
          </div>
          {action}
        </div>
        {children}
        <OrderPanel
          order={order}
          soldOut={
            new Set(
              choices.filter(({ soldOut }) => soldOut).map(({ code }) => code),
            )
          }
          mayGiveDiscount={mayDiscount}
          missesName={missesName}
          nameField={nameField}
          later={later && { ...later, onClick: () => withName(later.onClick) }}
          checks={checks}
          onChange={(update) => {
            setMissesName(false);
            onChange(update);
          }}
          onPay={startPaying}
        />
      </section>
      {/* Also there without items, because it would appear under a second tap. */}
      <div className={styles.bar}>
        <p>
          {countItems(order.items)} item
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
