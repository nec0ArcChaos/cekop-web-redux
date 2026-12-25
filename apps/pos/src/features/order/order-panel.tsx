import { Button } from "@cerita-kopi/ui/button.tsx";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { serviceNames } from "@cerita-kopi/ui/order-names.ts";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Segmented } from "../../components/segmented.tsx";
import { Bill } from "./bill.tsx";
import { DiscountWindow } from "./discount-window.tsx";
import {
  calculate,
  changeQuantity,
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

type OrderPanelProps = {
  order: Order;
  /** The codes of what has run out, which can happen during the order. */
  soldOut: Set<string>;
  mayGiveDiscount: boolean;
  onChange: (update: OrderUpdate) => void;
  onPay: () => void;
};

export function OrderPanel({
  order,
  soldOut,
  mayGiveDiscount,
  onChange,
  onPay,
}: OrderPanelProps) {
  const [choosingDiscount, setChoosingDiscount] = useState(false);
  const { items, customerName, service, discount } = order;

  const set = (part: Partial<Order>) =>
    onChange((latest) => ({ ...latest, ...part }));
  const setItems = (change: (items: OrderItem[]) => OrderItem[]) =>
    onChange((latest) => ({ ...latest, items: change(latest.items) }));

  if (items.length === 0) {
    return <p className={styles.empty}>Ketuk menu untuk menambahkannya.</p>;
  }
  return (
    <>
      <ul className={styles.items} aria-label="Isi pesanan">
        {items.map((item) => (
          <ItemRow
            key={item.code}
            item={item}
            soldOut={soldOut.has(item.code)}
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
        <TextField
          label="Nama pelanggan"
          name="customerName"
          placeholder="Boleh kosong"
          maxLength={50}
          autoComplete="off"
          value={customerName}
          onChange={(event) => set({ customerName: event.target.value })}
        />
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
  onChange: (change: 1 | -1) => void;
  onSet: (quantity: number) => void;
};

function ItemRow({ item, soldOut, onChange, onSet }: ItemRowProps) {
  const [typing, setTyping] = useState(false);
  const { name, price, quantity } = item;
  const last = quantity === 1;
  const Less = last ? Trash2 : Minus;
  return (
    <li className={styles.item}>
      <div>
        <p className={styles.name}>
          {name} {soldOut && <SoldOut />}
        </p>
        <p className={styles.price}>{formatRupiah(price * quantity)}</p>
      </div>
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
