import { Form, SubmitButton } from "../../components/form.tsx";
import { EntryPage } from "./entry-page.tsx";
import { LogoutButton } from "./logout-button.tsx";
import { NewPasswordField } from "./new-password-field.tsx";
import { useChangePassword, useUser } from "./session.ts";

/** Comes after logging in with a temporary password. */
export function ChoosePasswordPage() {
  const user = useUser();
  const change = useChangePassword();

  return (
    <EntryPage title={`Halo, ${user.name}`}>
      <p>
        Password yang tadi kamu pakai cuma sementara. Pilih password kamu
        sendiri untuk lanjut.
      </p>
      <Form<"newPassword">
        onSubmit={async ({ newPassword }) => {
          await change.mutateAsync({ newPassword });
        }}
      >
        <NewPasswordField />
        <SubmitButton>Simpan dan lanjut</SubmitButton>
      </Form>
      <LogoutButton />
    </EntryPage>
  );
}
