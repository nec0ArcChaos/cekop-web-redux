import { PasswordField } from "@cerita-kopi/ui/password-field.tsx";
import { PASSWORD_LENGTH } from "./accounts.ts";

type NewPasswordFieldProps = { name: string; label: string };

export function NewPasswordField({ name, label }: NewPasswordFieldProps) {
  return (
    <PasswordField
      label={label}
      name={name}
      hint={`Minimal ${PASSWORD_LENGTH} karakter. Beberapa kata sekaligus lebih aman dan gampang diingat.`}
      autoComplete="new-password"
      minLength={PASSWORD_LENGTH}
      maxLength={200}
      required
    />
  );
}
