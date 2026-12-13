import { Form, SubmitButton } from "../../components/form.tsx";
import { Page, Section } from "../../components/page.tsx";
import { PasswordField } from "../../components/password-field.tsx";
import { LogoutButton } from "./logout-button.tsx";
import { useChangePassword, useUser } from "./session.ts";
import styles from "./account-page.module.css";

export function AccountPage() {
  const user = useUser();

  return (
    <Page title="Akun">
      <Section title="Data kamu">
        <dl className={styles.details}>
          <dt>Nama</dt>
          <dd>{user.name}</dd>
          <dt>Username</dt>
          <dd>{user.username}</dd>
          <dt>Peran</dt>
          <dd>{user.role}</dd>
        </dl>
        <div className={styles.logout}>
          <LogoutButton />
        </div>
      </Section>
      <Section title="Ganti password">
        <ChangePasswordForm />
      </Section>
    </Page>
  );
}

function ChangePasswordForm() {
  const user = useUser();
  const change = useChangePassword();

  return (
    <Form<"currentPassword" | "newPassword">
      onSubmit={async ({ currentPassword, newPassword }, form) => {
        await change.mutateAsync({ currentPassword, newPassword });
        form.reset();
        return "Password sudah diganti. Perangkat lain harus masuk lagi.";
      }}
    >
      {/* Tells password managers which account this is. */}
      <input autoComplete="username" value={user.username} readOnly hidden />
      <PasswordField
        label="Password saat ini"
        name="currentPassword"
        autoComplete="current-password"
        required
      />
      <PasswordField
        label="Password baru"
        name="newPassword"
        hint="Minimal 10 karakter. Beberapa kata sekaligus lebih aman dan gampang diingat."
        autoComplete="new-password"
        minLength={10}
        required
      />
      <SubmitButton>Ganti password</SubmitButton>
    </Form>
  );
}
