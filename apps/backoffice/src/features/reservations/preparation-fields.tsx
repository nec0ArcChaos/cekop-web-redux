import type { Bartender, Reservation } from "@cerita-kopi/api";
import { SelectField } from "../../components/select-field.tsx";
import { MenuField } from "./menu-field.tsx";

type PreparationFieldsProps = {
  reservation: Reservation;
  bartenders: Bartender[];
};

/** What the staff choose because of the story. */
export function PreparationFields({
  reservation: { bartenderId, bartender, menu },
  bartenders,
}: PreparationFieldsProps) {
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
        {bartenders.map(({ id, name, role }) => (
          <option key={id} value={id}>
            {name} ({role})
          </option>
        ))}
      </SelectField>
      <MenuField
        label="Menu"
        name="menu"
        hint="Yang cocok dengan ceritanya. Boleh lebih dari satu."
        defaultValue={menu}
      />
    </>
  );
}
