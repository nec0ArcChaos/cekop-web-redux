import { Button } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { formatLongMoment } from "../../lib/moments.ts";
import { saveFile } from "../../lib/save-file.ts";
import { appVersion } from "../../app/version.ts";
import { isAdmin, useAccount } from "../accounts/session.ts";
import {
  cashierKeyQuery,
  keyFile,
  keyFileName,
} from "../cashier-key/cashier-key.ts";
import { backupQuery, makeBackup, markBackedUp } from "./backup.ts";
import { RestoreForm } from "./restore-form.tsx";
import styles from "./backup.module.css";

export function DataPage() {
  const admin = isAdmin(useAccount());
  return (
    <Page
      title="Data"
      intro="Semua data kasir ada di tablet ini saja. Cadangkan secara rutin supaya tidak hilang."
    >
      <BackupSection />
      {admin && <RestoreSection />}
      {admin && <KeySection />}
      <p className={styles.small}>Kasir Cerita Kopi versi {appVersion}</p>
    </Page>
  );
}

function BackupSection() {
  const queryClient = useQueryClient();
  const state = useQuery(backupQuery);
  const backUp = useMutation({
    mutationFn: async () => {
      const { name, content, madeAt } = await makeBackup();
      saveFile(name, content, "application/json");
      await markBackedUp(madeAt);
      return name;
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: backupQuery.queryKey }),
  });

  return (
    <Section title="Cadangan">
      <p>
        Simpan semua data kasir dalam satu file: akun, menu, pesanan, dan
        hitungan kas. Simpan filenya juga di tempat lain, misalnya Google Drive
        atau laptop, supaya tidak hilang kalau tablet rusak. Cadangkan paling
        lama setiap 3 hari.
      </p>
      {state.data && (
        <p>
          {state.data.last
            ? `Terakhir dicadangkan ${formatLongMoment(state.data.last)}.`
            : "Belum pernah dicadangkan."}
        </p>
      )}
      <p className={styles.small}>
        File ini berisi data akun dan penjualan. Jangan dibagikan ke orang lain.
      </p>
      {backUp.error && <Notice kind="error">{backUp.error.message}</Notice>}
      {backUp.isSuccess && (
        <Notice kind="success">{backUp.data} sudah diunduh.</Notice>
      )}
      <div>
        <Button
          aria-busy={backUp.isPending}
          onClick={() => {
            if (!backUp.isPending) backUp.mutate();
          }}
        >
          Cadangkan
        </Button>
      </div>
    </Section>
  );
}

function RestoreSection() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return (
    <Section title="Pulihkan dari cadangan">
      <p>
        Ganti semua data di kasir ini dengan isi file cadangan. Sesudah itu,
        semua orang masuk lagi dengan akun yang ada di cadangan.
      </p>
      <RestoreForm
        onRestored={async () => {
          await navigate("/", { replace: true });
          await queryClient.resetQueries();
        }}
      />
    </Section>
  );
}

function KeySection() {
  const key = useQuery(cashierKeyQuery);
  return (
    <Section title="Kunci kasir">
      <p>
        Back office memeriksa file penjualan dari kasir ini dengan kunci ini.
        Unduh filenya, lalu daftarkan sekali di back office. Tablet lain punya
        kunci sendiri, jadi daftarkan lagi kalau kasir pindah ke tablet baru.
      </p>
      {key.error && <Notice kind="error">{key.error.message}</Notice>}
      {key.isPending && <Waiting />}
      {key.data && (
        <>
          <p>
            Kode kunci: <span className={styles.key}>{key.data.id}</span>
          </p>
          <div>
            <Button
              look="secondary"
              onClick={() =>
                saveFile(
                  keyFileName(key.data),
                  keyFile(key.data),
                  "application/json",
                )
              }
            >
              Unduh kunci kasir
            </Button>
          </div>
        </>
      )}
    </Section>
  );
}
