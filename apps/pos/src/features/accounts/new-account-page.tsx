import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { AccountForm } from "./account-form.tsx";
import { addAccount } from "./accounts.ts";
import { useAccount, useRefreshAccounts } from "./session.ts";

export function NewAccountPage() {
  const account = useAccount();
  const refresh = useRefreshAccounts();
  const navigate = useNavigate();

  return (
    <Page
      title="Tambah akun"
      parent={{ to: "/akun", label: "Akun" }}
      intro="Minta pemilik akun mengetik sendiri password-nya."
    >
      <Section title="Data akun">
        <AccountForm
          submit="Tambah akun"
          onSubmit={async (input, password) => {
            await addAccount(input, password, account);
            await refresh();
            await navigate("/akun");
          }}
        />
      </Section>
    </Page>
  );
}
