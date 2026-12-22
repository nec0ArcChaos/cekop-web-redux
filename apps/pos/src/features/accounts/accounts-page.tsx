import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Page, Section } from "../../components/page.tsx";
import { renewRecoveryCode, roleNames } from "./accounts.ts";
import { RecoveryCode } from "./recovery-code.tsx";
import { accountsQuery, useAccount } from "./session.ts";
import styles from "./accounts-page.module.css";

export function AccountsPage() {
  const accounts = useQuery(accountsQuery);

  return (
    <Page title="Akun" intro="Siapa saja yang bisa masuk ke kasir ini.">
      <div>
        <ButtonLink to="/akun/baru">Tambah akun</ButtonLink>
      </div>
      <Loaded query={accounts}>
        {(all) => (
          <LinkList>
            {all.map(({ id, name, username, role, mayDiscount, active }) => (
              <LinkRow
                key={id}
                to={`/akun/${id}`}
                title={name}
                value={roleNames[role]}
              >
                <p>{username}</p>
                {role === "barista" && mayDiscount && (
                  <p>Boleh memberi diskon</p>
                )}
                {!active && <p className={styles.inactive}>Nonaktif</p>}
              </LinkRow>
            ))}
          </LinkList>
        )}
      </Loaded>
      <RecoverySection />
    </Page>
  );
}

function RecoverySection() {
  const account = useAccount();
  const renew = useMutation({ mutationFn: () => renewRecoveryCode(account) });

  return (
    <Section
      title="Kode pemulihan"
      intro="Untuk admin yang lupa password. Kalau kodenya hilang, buat yang baru. Kode yang lama langsung tidak berlaku."
    >
      {renew.data ? (
        <>
          <RecoveryCode code={renew.data} />
          <div>
            <Button look="secondary" onClick={() => renew.reset()}>
              Sudah saya simpan
            </Button>
          </div>
        </>
      ) : (
        <>
          {renew.error && <Notice kind="error">{renew.error.message}</Notice>}
          <div>
            <Button
              look="secondary"
              aria-busy={renew.isPending}
              onClick={() => {
                if (!renew.isPending) renew.mutate();
              }}
            >
              Buat kode baru
            </Button>
          </div>
        </>
      )}
    </Section>
  );
}
