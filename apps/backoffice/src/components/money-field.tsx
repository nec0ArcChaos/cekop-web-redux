import { TextField, type TextFieldProps } from "./text-field.tsx";

/** An amount in rupiah, written in any way. `readRupiah` makes it a number. */
export function MoneyField(props: TextFieldProps) {
  return (
    <TextField
      inputMode="numeric"
      maxLength={15}
      autoComplete="off"
      {...props}
    />
  );
}
