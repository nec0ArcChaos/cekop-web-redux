import type { Bartender } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { ActionList, ActionRow } from "../../components/action-list.tsx";
import { Section } from "../../components/page.tsx";
import {
  bartendersQuery,
  useAddBartender,
  useEditBartender,
} from "./reservation-settings.ts";
import styles from "./bartenders-section.module.css";

export function BartendersSection() {
  const bartenders = useQuery(bartendersQuery);

  return (
    <Section
      title="Bartender"
      intro="Yang bisa dipilih waktu reservasi dikonfirmasi. Bartender tidak perlu akun back office."
    >
      <Loaded query={bartenders}>
        {(all) =>
          all.length > 0 && (
            <ActionList>
              {all.map((bartender) => (
                <BartenderRow key={bartender.id} bartender={bartender} />
              ))}
            </ActionList>
          )
        }
      </Loaded>
      <AddBartender />
    </Section>
  );
}

function BartenderRow({ bartender }: { bartender: Bartender }) {
  const { id, name, active } = bartender;
  const edit = useEditBartender(id);
  const [renaming, setRenaming] = useState(false);

  return (
    <ActionRow
      title={name}
      note={!active && "Sudah tidak bekerja di kafe"}
      action={
        <div className={styles.actions}>
          <Button look="secondary" onClick={() => setRenaming(true)}>
            Ganti nama <span className="visually-hidden">{name}</span>
          </Button>
          <ActionButton
            action={edit}
            onClick={() => edit.mutate({ name, active: !active })}
          >
            {active ? "Nonaktifkan" : "Aktifkan lagi"}{" "}
            <span className="visually-hidden">{name}</span>
          </ActionButton>
        </div>
      }
    >
      {renaming && (
        <Dialog
          title={`Ganti nama ${name}`}
          compact
          onClose={() => setRenaming(false)}
        >
          <div className={styles.window}>
            <Form<"name">
              onSubmit={async (values, form) => {
                await edit.mutateAsync({ name: values.name, active });
                closeDialog({ currentTarget: form });
              }}
            >
              <TextField
                label="Nama"
                name="name"
                hint="Reservasi yang sudah ada ikut memakai nama baru ini."
                defaultValue={name}
                maxLength={100}
                autoComplete="off"
                required
              />
              <SubmitButton>Simpan</SubmitButton>
            </Form>
          </div>
        </Dialog>
      )}
    </ActionRow>
  );
}

function AddBartender() {
  const add = useAddBartender();

  return (
    <Form<"name">
      onSubmit={async ({ name }, form) => {
        await add.mutateAsync({ name });
        form.reset();
        return `${name.trim()} sudah ditambahkan.`;
      }}
    >
      <TextField
        label="Nama bartender"
        name="name"
        hint="Kalau ada dua yang namanya sama, tambahkan nama belakang atau julukannya."
        maxLength={100}
        autoComplete="off"
        required
      />
      <SubmitButton>Tambah bartender</SubmitButton>
    </Form>
  );
}
