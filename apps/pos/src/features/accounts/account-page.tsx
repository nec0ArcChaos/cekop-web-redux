import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { AccountForm } from "./account-form.tsx";
import { changeAccount, setPassword, type Profile } from "./accounts.ts";
import { NewPasswordField } from "./password-field.tsx";
import { accountsQuery, useAccount, useRefreshAccounts } from "./session.ts";

export function AccountPage() {
  const { id } = useParams();
  const accounts = useQuery(accountsQuery);

  return (
    <Loaded query={accounts}>
      {(all) => {
        const shown = all.find((one) => one.id === id);
        return shown ? (
          <ShowAccount key={shown.id} shown={shown} />
        ) : (
          <Page title="Akun" parent={{ to: "/akun", label: "Akun" }}>
            <p>Akun ini tidak ada.</p>
          </Page>
        );
      }}
    </Loaded>
  );
}

function ShowAccount({ shown }: { shown: Profile }) {
  const account = useAccount();
  const refresh = useRefreshAccounts();

  return (
    <Page title={shown.name} parent={{ to: "/akun", label: "Akun" }}>
      <Section title="Data akun">
        <AccountForm
          account={shown}
          submit="Simpan"
          onSubmit={async (input) => {
            await changeAccount(shown.id, input, account);
            await refresh();
            return "Tersimpan.";
          }}
        />
      </Section>
      {shown.id !== account.id && (
        <Section
          title="Password baru"
          intro={`Gunakan jika ${shown.name} lupa password. Minta ${shown.name} mengetik sendiri password yang baru.`}
        >
          <Form<"password">
            onSubmit={async ({ password }, form) => {
              await setPassword(shown.id, password, account);
              form.reset();
              return "Password baru tersimpan.";
            }}
          >
            <input
              autoComplete="username"
              value={shown.username}
              readOnly
              hidden
            />
            <NewPasswordField name="password" label="Password baru" />
            <SubmitButton look="secondary">Simpan password</SubmitButton>
          </Form>
        </Section>
      )}
    </Page>
  );
}
