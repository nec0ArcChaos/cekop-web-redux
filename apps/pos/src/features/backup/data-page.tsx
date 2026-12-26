import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { formatLongMoment } from "../../lib/moments.ts";
import { appVersion } from "../../app/version.ts";
import { isAdmin, useAccount } from "../accounts/session.ts";
import {
  cashierKeyQuery,
  keyFile,
  keyFileName,
} from "../cashier-key/cashier-key.ts";
import { ExportButtons } from "../files/export-buttons.tsx";
import { backupQuery, makeBackup, markBackedUp } from "./backup.ts";
import { RestoreForm } from "./restore-form.tsx";
import styles from "./backup.module.css";

export function DataPage() {
  const admin = isAdmin(useAccount());
  return (
    <Page
      title="Data"
      intro="Semua data kasir hanya tersimpan di tablet ini. Cadangkan secara rutin agar tidak hilang."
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

  return (
    <Section title="Cadangan">
      <p>
        Simpan semua data kasir dalam satu file: akun, menu, pesanan, dan
        hitungan kas. Simpan file itu di tempat lain, misalnya Google Drive atau
        laptop, agar data tidak hilang jika tablet rusak. Cadangkan setidaknya
        setiap 3 hari.
      </p>
      {state.data && (
        <p>
          {state.data.last
            ? `Terakhir dicadangkan ${formatLongMoment(state.data.last)}.`
            : "Belum pernah dicadangkan."}
        </p>
      )}
      <p className={styles.small}>
        File ini berisi data akun dan penjualan. Jangan kirim ke orang di luar
        kafe.
      </p>
      <ExportButtons
        label="Cadangkan"
        file={makeBackup}
        onExported={async ({ madeAt }) => {
          await markBackedUp(madeAt);
          await queryClient.invalidateQueries({
            queryKey: backupQuery.queryKey,
          });
        }}
      />
    </Section>
  );
}

function RestoreSection() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return (
    <Section title="Pulihkan dari cadangan">
      <p>
        Ganti semua data di kasir ini dengan isi file cadangan. Setelah itu,
        semua pengguna perlu masuk lagi dengan akun yang ada di cadangan.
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
        Back office memakai kunci ini untuk memeriksa file penjualan dari kasir
        ini. Bagikan atau simpan file kunci, lalu daftarkan sekali di back
        office. Setiap tablet memiliki kunci sendiri, jadi daftarkan lagi jika
        kasir pindah ke tablet baru.
      </p>
      {key.error && <Notice kind="error">{key.error.message}</Notice>}
      {key.isPending && <Waiting />}
      {key.data && (
        <>
          <p>
            Kode kunci: <span className={styles.key}>{key.data.id}</span>
          </p>
          <ExportButtons
            label="Kunci kasir"
            file={() => ({
              name: keyFileName(key.data),
              type: "application/json",
              content: keyFile(key.data),
            })}
            next="Daftarkan file itu di back office."
          />
        </>
      )}
    </Section>
  );
}
