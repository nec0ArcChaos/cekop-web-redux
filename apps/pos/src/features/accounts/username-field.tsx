import { TextField } from "@cerita-kopi/ui/text-field.tsx";

type UsernameFieldProps = {
  defaultValue?: string;
  /** For a new account, not for logging in. */
  hint?: boolean;
  autoComplete?: "username" | "off";
};

export function UsernameField({
  defaultValue,
  hint = true,
  autoComplete = "username",
}: UsernameFieldProps) {
  return (
    <TextField
      label="Username"
      name="username"
      hint={
        hint
          ? "Dipakai untuk masuk. Huruf kecil atau angka, tanpa spasi."
          : undefined
      }
      defaultValue={defaultValue}
      maxLength={30}
      autoComplete={autoComplete}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      required
    />
  );
}
