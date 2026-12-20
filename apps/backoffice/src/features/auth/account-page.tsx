import { Details } from "../../components/details.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Page, Section } from "../../components/page.tsx";
import { PasswordField } from "@cerita-kopi/ui/password-field.tsx";
import { ThemeButton } from "@cerita-kopi/ui/theme-button.tsx";
import { LogoutButton } from "@cerita-kopi/ui/auth/logout-button.tsx";
import { NewPasswordField } from "@cerita-kopi/ui/auth/new-password-field.tsx";
import { useChangePassword, useUser } from "@cerita-kopi/ui/auth/session.ts";
import styles from "./account-page.module.css";

export function AccountPage() {
  const user = useUser();

  return (
    <Page title="Akun">
      <Section title="Data kamu">
        <Details
          items={{
            Nama: user.name,
            Username: user.username,
            Peran: user.role,
          }}
        />
        <div className={styles.onPhone}>
          <ThemeButton />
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
  const change = useChangePassword();

  return (
    <Form<"currentPassword" | "newPassword">
      onSubmit={async ({ currentPassword, newPassword }, form) => {
        await change.mutateAsync({ currentPassword, newPassword });
        form.reset();
        return "Password sudah diganti. Perangkat lain harus masuk lagi.";
      }}
    >
      <PasswordField
        label="Password saat ini"
        name="currentPassword"
        autoComplete="current-password"
        required
      />
      <NewPasswordField />
      <SubmitButton>Ganti password</SubmitButton>
    </Form>
  );
}
