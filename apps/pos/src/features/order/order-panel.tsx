import { Button } from "@cerita-kopi/ui/button.tsx";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { serviceNames } from "@cerita-kopi/ui/order-names.ts";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useState, type Ref } from "react";
import { Segmented } from "../../components/segmented.tsx";
import { ItemCheck, type ItemChecks } from "../checker/item-check.tsx";
import { Bill } from "./bill.tsx";
import { CustomerFields } from "./customer-fields.tsx";
import { DiscountWindow } from "./discount-window.tsx";
import {
  calculate,
  changeQuantity,
  isStarted,
  setQuantity,
  type Order,
  type OrderItem,
  type OrderUpdate,
  type Service,
} from "./order.ts";
import { QuantityWindow } from "./quantity-window.tsx";
import styles from "./order-panel.module.css";

const services = (Object.keys(serviceNames) as Service[]).map((value) => ({
  value,
  label: serviceNames[value],
}));

/** The way to keep an order without paying it now. */
export type PayLater = { label: string; onClick: () => void };

type OrderPanelProps = {
  order: Order;
  /** The codes of what has run out, which can happen during the order. */
  soldOut: Set<string>;
  mayGiveDiscount: boolean;
  /** Whether someone tried to go on without a name. */
  missesName: boolean;
  nameField: Ref<HTMLInputElement>;
  later?: PayLater;
  checks?: ItemChecks;
  onChange: (update: OrderUpdate) => void;
  onPay: () => void;
};

export function OrderPanel({
  order,
  soldOut,
  mayGiveDiscount,
  missesName,
  nameField,
  later,
  checks,
  onChange,
  onPay,
}: OrderPanelProps) {
  const [choosingDiscount, setChoosingDiscount] = useState(false);
  const { items, service, discount } = order;

  const set = (part: Partial<Order>) =>
    onChange((latest) => ({ ...latest, ...part }));
  const setItems = (change: (items: OrderItem[]) => OrderItem[]) =>
    onChange((latest) => ({ ...latest, items: change(latest.items) }));

  const customer = isStarted(order) && (
    <CustomerFields
      customer={order}
      missesName={missesName}
      nameField={nameField}
      onChange={set}
    />
  );
  if (items.length === 0) {
    return (
      <>
        {customer}
        <p className={styles.empty}>Belum ada menu yang dipilih.</p>
      </>
    );
  }
  return (
    <>
      {customer}
      {checks && (
        <p className={styles.hint}>Centang menu yang sudah selesai dibuat.</p>
      )}
      <ul className={styles.items} aria-label="Isi pesanan">
        {items.map((item) => (
          <ItemRow
            key={item.code}
            item={item}
            soldOut={soldOut.has(item.code)}
            checks={checks}
            onChange={(change) =>
              setItems((latest) => changeQuantity(latest, item.code, change))
            }
            onSet={(quantity) =>
              setItems((latest) => setQuantity(latest, item.code, quantity))
            }
          />
        ))}
      </ul>
      <div className={styles.details}>
        <Segmented
          label="Makan di sini atau bawa pulang"
          options={services}
          value={service}
          onChange={(chosen) => set({ service: chosen })}
        />
        <Bill order={order} />
        <div className={styles.buttons}>
          {mayGiveDiscount && (
            <Button look="secondary" onClick={() => setChoosingDiscount(true)}>
              {discount ? "Ubah diskon" : "Beri diskon"}
            </Button>
          )}
          {later && (
            <Button look="secondary" onClick={later.onClick}>
              {later.label}
            </Button>
          )}
          <Button onClick={onPay}>Bayar</Button>
        </div>
      </div>
      {choosingDiscount && (
        <DiscountWindow
          subtotal={calculate(order).subtotal}
          discount={discount}
          onChoose={(chosen) => set({ discount: chosen })}
          onClose={() => setChoosingDiscount(false)}
        />
      )}
    </>
  );
}

type ItemRowProps = {
  item: OrderItem;
  soldOut: boolean;
  checks: ItemChecks | undefined;
  onChange: (change: 1 | -1) => void;
  onSet: (quantity: number) => void;
};

function ItemRow({ item, soldOut, checks, onChange, onSet }: ItemRowProps) {
  const [typing, setTyping] = useState(false);
  const { name, price, quantity } = item;
  const last = quantity === 1;
  const Less = last ? Trash2 : Minus;
  const about = (
    <>
      <span className={styles.name}>
        {name} {soldOut && <SoldOut />}
      </span>{" "}
      <span className={styles.price}>{formatRupiah(price * quantity)}</span>
    </>
  );
  return (
    <li className={styles.item}>
      {checks ? (
        <ItemCheck item={item} {...checks}>
          {about}
        </ItemCheck>
      ) : (
        <div>{about}</div>
      )}
      <div className={styles.quantity}>
        <button
          type="button"
          aria-label={last ? `Hapus ${name}` : `Kurangi ${name}`}
          onClick={() => onChange(-1)}
        >
          <Less size={18} aria-hidden="true" />
        </button>
        <button
          className={styles.count}
          type="button"
          aria-label={`Jumlah ${name}: ${quantity}`}
          onClick={() => setTyping(true)}
        >
          <span aria-live="polite">{quantity}</span>
        </button>
        <button
          type="button"
          aria-label={`Tambah ${name}`}
          disabled={soldOut}
          onClick={() => onChange(1)}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      {typing && (
        <QuantityWindow
          item={item}
          soldOut={soldOut}
          onChoose={onSet}
          onClose={() => setTyping(false)}
        />
      )}
    </li>
  );
}
