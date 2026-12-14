import type { Bartender, Reservation } from "@cerita-kopi/api";
import { SelectField } from "../../components/select-field.tsx";
import { TextField } from "../../components/text-field.tsx";

type PreparationFieldsProps = {
  reservation: Reservation;
  delivery: boolean;
  bartenders: Bartender[];
};

/** What the staff choose because of the story. */
export function PreparationFields({
  reservation: { bartenderId, bartender, menu, total },
  delivery,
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
      <TextField
        label="Menu"
        name="menu"
        hint="Dari daftar menu biasa, yang cocok dengan ceritanya."
        defaultValue={menu}
        maxLength={200}
        autoComplete="off"
        required
      />
      {delivery && (
        <TextField
          label="Total harga"
          name="total"
          hint="Dalam rupiah, misalnya 25000."
          defaultValue={total || ""}
          inputMode="numeric"
          maxLength={15}
          autoComplete="off"
          required
        />
      )}
    </>
  );
}
