import { EntryPage } from "@cerita-kopi/ui/auth/entry-page.tsx";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useState } from "react";
import { startTill } from "./accounts.ts";
import { NewPasswordField } from "./password-field.tsx";
import { RecoveryCode } from "./recovery-code.tsx";
import { useRefreshAccounts } from "./session.ts";
import { UsernameField } from "./username-field.tsx";

/** The first time the POS opens on a device. */
export function SetupPage() {
  const [code, setCode] = useState<string>();
  if (code) return <SaveCodePage code={code} />;

  return (
    <EntryPage title="Siapkan kasir">
      <p>
        Semua data kasir disimpan di perangkat ini saja, jadi kasir tetap jalan
        tanpa internet. Mulai dengan akun admin. Admin mengimpor menu dan
        membuat akun untuk barista.
      </p>
      <Form<"name" | "username" | "password">
        onSubmit={async ({ name, username, password }) => {
          const started = await startTill({ name, username }, password);
          setCode(started.code);
        }}
      >
        <TextField
          label="Nama"
          name="name"
          maxLength={50}
          autoComplete="name"
          required
        />
        <UsernameField />
        <NewPasswordField name="password" label="Password" />
        <SubmitButton>Buat akun admin</SubmitButton>
      </Form>
    </EntryPage>
  );
}

/** Comes after a new recovery code. The admin is logged in by then. */
export function SaveCodePage({ code }: { code: string }) {
  const refresh = useRefreshAccounts();
  return (
    <EntryPage title="Simpan kode pemulihan">
      <RecoveryCode code={code} />
      <Button onClick={() => void refresh()}>Sudah saya simpan</Button>
    </EntryPage>
  );
}
