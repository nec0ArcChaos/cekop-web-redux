import type { CashierKey } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import buttonStyles from "@cerita-kopi/ui/button.module.css";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { ActionList, ActionRow } from "../../components/action-list.tsx";
import { Details } from "../../components/details.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatMoment } from "../../lib/dates.ts";
import { KeyCode } from "./key-code.tsx";
import { readKeyFile, type KeyFile } from "./key-file.ts";
import { keysQuery, useAddKey, useRemoveKey } from "./sales.ts";
import styles from "./import-sales-page.module.css";

export function CashierKeysPage() {
  const keys = useQuery(keysQuery);

  return (
    <Page
      title="Kunci kasir"
      parent={{ to: "/penjualan", label: "Penjualan" }}
      intro="File penjualan dari kasir hanya diterima kalau ditandatangani kunci yang terdaftar di sini."
    >
      <Section title="Terdaftar">
        <Loaded query={keys}>{(all) => <KeyList keys={all} />}</Loaded>
      </Section>
      <AddKeySection />
    </Page>
  );
}

function KeyList({ keys }: { keys: CashierKey[] }) {
  if (keys.length === 0) {
    return (
      <p>
        Belum ada. Daftarkan kunci dari tablet kasir supaya penjualannya bisa
        diimpor.
      </p>
    );
  }
  return (
    <>
      <ActionList>
        {keys.map((key) => (
          <KeyRow key={key.id} cashierKey={key} />
        ))}
      </ActionList>
      <p>
        Kalau tabletnya hilang atau diganti, hapus kuncinya. Penjualan yang
        sudah diimpor tetap ada.
      </p>
    </>
  );
}

function KeyRow({ cashierKey }: { cashierKey: CashierKey }) {
  const { id, code, name, addedBy, addedAt } = cashierKey;
  const remove = useRemoveKey(id);
  return (
    <ActionRow
      title={name}
      note={
        <>
          <KeyCode code={code} />
          <br />
          Didaftarkan oleh {addedBy}, {formatMoment(addedAt)}
        </>
      }
      action={
        <ActionButton action={remove} onClick={() => remove.mutate()}>
          Hapus
        </ActionButton>
      }
    />
  );
}

function AddKeySection() {
  const [chosen, setChosen] = useState<KeyFile | { mistake: string }>();
  const add = useAddKey();

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    add.reset();
    setChosen(readKeyFile(await file.text()));
  };

  return (
    <Section title="Daftarkan kunci">
      <p>
        Di POS, masuk sebagai admin, buka <b>Data</b>, lalu bagikan file di{" "}
        <b>Kunci kasir</b> ke komputer ini, misalnya lewat Google Drive. Pilih
        file itu di sini.
      </p>
      <div className={styles.buttons}>
        <label
          className={chosen ? buttonStyles.secondary : buttonStyles.primary}
        >
          <Upload size={18} aria-hidden="true" />
          Pilih file kunci
          <input
            className="visually-hidden"
            type="file"
            accept=".json,application/json"
            onChange={(event) => void choose(event)}
          />
        </label>
      </div>
      {add.isSuccess && <Notice kind="success">Kunci kasir terdaftar.</Notice>}
      {chosen && "mistake" in chosen && (
        <Notice kind="error">{chosen.mistake}</Notice>
      )}
      {chosen && "code" in chosen && !add.isSuccess && (
        <>
          <Details items={{ "Kode kunci": <KeyCode code={chosen.code} /> }} />
          <p>
            Cocokkan dengan Kode kunci di halaman Data di POS. Kalau berbeda,
            jangan didaftarkan.
          </p>
          <Form<"name">
            onSubmit={async ({ name }) => {
              await add.mutateAsync({ ...chosen, name });
            }}
          >
            <TextField
              label="Nama tablet"
              name="name"
              defaultValue="Tablet kasir"
              maxLength={50}
              autoComplete="off"
              required
            />
            <SubmitButton>Daftarkan</SubmitButton>
          </Form>
        </>
      )}
    </Section>
  );
}
