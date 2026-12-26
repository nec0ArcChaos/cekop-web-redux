import { EntryPage } from "@cerita-kopi/ui/auth/entry-page.tsx";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { PasswordField } from "@cerita-kopi/ui/password-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useState } from "react";
import { logIn, recover } from "./accounts.ts";
import { NewPasswordField } from "./password-field.tsx";
import { useRefreshAccounts } from "./session.ts";
import { SaveCodePage } from "./setup-page.tsx";
import { UsernameField } from "./username-field.tsx";
import styles from "./login-page.module.css";

export function LoginPage() {
  const [recovering, setRecovering] = useState(false);
  const refresh = useRefreshAccounts();

  if (recovering) return <RecoverPage onBack={() => setRecovering(false)} />;
  return (
    <EntryPage title="Masuk ke kasir">
      <Form<"username" | "password">
        onSubmit={async ({ username, password }) => {
          await logIn(username, password);
          await refresh();
        }}
      >
        <UsernameField hint={false} />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          required
        />
        <SubmitButton>Masuk</SubmitButton>
      </Form>
      <div className={styles.forgot}>
        <p>
          Lupa password? Barista dapat meminta admin untuk menggantinya. Admin
          dapat memakai kode pemulihan.
        </p>
        <Button look="secondary" onClick={() => setRecovering(true)}>
          Pakai kode pemulihan
        </Button>
      </div>
    </EntryPage>
  );
}

function RecoverPage({ onBack }: { onBack: () => void }) {
  const [code, setCode] = useState<string>();
  if (code) return <SaveCodePage code={code} />;

  return (
    <EntryPage title="Pulihkan akun admin">
      <p>
        Masukkan kode pemulihan yang dicatat saat kasir ini disiapkan, lalu buat
        password baru. Setelah itu, kode pemulihan yang baru akan ditampilkan.
      </p>
      <Form<"username" | "code" | "newPassword">
        onSubmit={async ({ username, code, newPassword }) => {
          const recovered = await recover(username, code, newPassword);
          setCode(recovered.code);
        }}
      >
        <UsernameField hint={false} />
        <TextField
          label="Kode pemulihan"
          name="code"
          placeholder="XXXX-XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          required
        />
        <NewPasswordField name="newPassword" label="Password baru" />
        <SubmitButton>Pulihkan</SubmitButton>
      </Form>
      <Button look="secondary" onClick={onBack}>
        Kembali
      </Button>
    </EntryPage>
  );
}
