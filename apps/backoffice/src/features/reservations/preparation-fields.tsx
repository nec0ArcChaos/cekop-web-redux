import type { Bartender, Reservation } from "@cerita-kopi/api";
import { useState } from "react";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { MenuField } from "./menu-field.tsx";
import { PriceNote } from "./price.tsx";

type PreparationFieldsProps = {
  reservation: Reservation;
  bartenders: Bartender[];
  /** The reservation fee that comes on top of the menu. */
  fee: number;
};

/** What the staff choose because of the story, and what that costs. */
export function PreparationFields({
  reservation,
  bartenders,
  fee,
}: PreparationFieldsProps) {
  const { bartenderId, bartender, items: before, payment } = reservation;
  const [items, setItems] = useState(before);
  const hasLeft =
    bartenderId && bartenders.every(({ id }) => id !== bartenderId);

  return (
    <>
      <SelectField
        label="Bartender"
        name="bartenderId"
        defaultValue={bartenderId ?? ""}
        required
      >
        {!bartenderId && <option value="">Pilih bartender</option>}
        {hasLeft && <option value={bartenderId}>{bartender}</option>}
        {bartenders.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <MenuField
        label="Menu"
        name="items"
        hint={
          payment
            ? "Sudah dibayar, jadi menunya tidak bisa diubah lagi."
            : "Yang cocok dengan ceritanya. Boleh lebih dari satu."
        }
        items={items}
        before={before}
        locked={Boolean(payment)}
        onChange={setItems}
      />
      <PriceNote reservation={reservation} items={items} fee={fee} />
    </>
  );
}
