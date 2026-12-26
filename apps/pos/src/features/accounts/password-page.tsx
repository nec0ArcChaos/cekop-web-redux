import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { PasswordField } from "@cerita-kopi/ui/password-field.tsx";
import { Page, Section } from "../../components/page.tsx";
import { changeOwnPassword } from "./accounts.ts";
import { NewPasswordField } from "./password-field.tsx";
import { useAccount } from "./session.ts";

/** For everyone, for their own account. */
export function PasswordPage() {
  const account = useAccount();

  return (
    <Page
      title="Ganti password"
      intro={`Untuk akun ${account.username}.`}
      parent={{ to: "/akun", label: "Akun" }}
    >
      <Section title="Password baru">
        <Form<"currentPassword" | "newPassword">
          onSubmit={async ({ currentPassword, newPassword }, form) => {
            await changeOwnPassword(account.id, currentPassword, newPassword);
            form.reset();
            return "Password baru tersimpan.";
          }}
        >
          {/* Tells password managers which account this is. */}
          <input
            autoComplete="username"
            value={account.username}
            readOnly
            hidden
          />
          <PasswordField
            label="Password sekarang"
            name="currentPassword"
            autoComplete="current-password"
            required
          />
          <NewPasswordField name="newPassword" label="Password baru" />
          <SubmitButton>Simpan</SubmitButton>
        </Form>
      </Section>
    </Page>
  );
}
