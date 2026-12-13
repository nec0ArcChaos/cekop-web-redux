import { PasswordField } from "../../components/password-field.tsx";
import { useUser } from "./session.ts";

export function NewPasswordField() {
  const user = useUser();
  return (
    <>
      {/* Tells password managers which account this is. */}
      <input autoComplete="username" value={user.username} readOnly hidden />
      <PasswordField
        label="Password baru"
        name="newPassword"
        hint="Minimal 10 karakter. Beberapa kata sekaligus lebih aman dan gampang diingat."
        autoComplete="new-password"
        minLength={10}
        required
      />
    </>
  );
}
