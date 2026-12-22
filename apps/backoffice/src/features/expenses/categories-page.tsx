import type { ExpenseCategory } from "@cerita-kopi/api";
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
import { Page, Section } from "../../components/page.tsx";
import { formatNumber } from "../../lib/numbers.ts";
import {
  categoriesQuery,
  useAddCategory,
  useDeleteCategory,
  useRenameCategory,
} from "./expenses.ts";
import styles from "./categories-page.module.css";

export function ExpenseCategoriesPage() {
  const categories = useQuery(categoriesQuery);

  return (
    <Page
      title="Kategori pengeluaran"
      parent={{ to: "/pengeluaran", label: "Pengeluaran" }}
      intro="Keuangan menjumlahkan pengeluaran per kategori."
    >
      <Section title="Kategori">
        <Loaded query={categories}>
          {(all) => (
            <ActionList>
              {all.map((category) => (
                <CategoryRow key={category.id} category={category} />
              ))}
            </ActionList>
          )}
        </Loaded>
      </Section>
      <Section title="Tambah kategori">
        <AddCategory />
      </Section>
    </Page>
  );
}

function CategoryRow({ category }: { category: ExpenseCategory }) {
  const { id, name, used } = category;
  const rename = useRenameCategory(id);
  const remove = useDeleteCategory(id);
  const [renaming, setRenaming] = useState(false);

  return (
    <ActionRow
      title={name}
      note={
        used > 0 ? `Dipakai ${formatNumber(used)} pengeluaran` : "Belum dipakai"
      }
      action={
        <div className={styles.actions}>
          <Button look="secondary" onClick={() => setRenaming(true)}>
            Ganti nama <span className="visually-hidden">{name}</span>
          </Button>
          {used === 0 && (
            <ActionButton action={remove} onClick={() => remove.mutate()}>
              Hapus <span className="visually-hidden">{name}</span>
            </ActionButton>
          )}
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
                await rename.mutateAsync({ name: values.name });
                closeDialog({ currentTarget: form });
              }}
            >
              <TextField
                label="Nama"
                name="name"
                hint="Pengeluaran yang sudah ada ikut memakai nama baru ini."
                defaultValue={name}
                maxLength={50}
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

function AddCategory() {
  const add = useAddCategory();

  return (
    <Form<"name">
      onSubmit={async ({ name }, form) => {
        const added = await add.mutateAsync({ name });
        form.reset();
        return `${added.name} sudah ditambahkan.`;
      }}
    >
      <TextField
        label="Nama kategori"
        name="name"
        hint="Misalnya Gas, Internet, atau Perbaikan."
        maxLength={50}
        autoComplete="off"
        required
      />
      <SubmitButton>Tambah kategori</SubmitButton>
    </Form>
  );
}
