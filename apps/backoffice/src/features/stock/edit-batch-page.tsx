import type { Batch, Ingredient } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { BatchForm } from "./batch-form.tsx";
import { LoadItem } from "./load-item.tsx";
import { batchesPage } from "./paths.ts";
import { batchesQuery, ingredientsQuery, useEditBatch } from "./stock.ts";

export function EditBatchPage() {
  const ingredients = useQuery(ingredientsQuery);

  return (
    <LoadItem
      query={useQuery(batchesQuery)}
      missing={{ title: "Batch tidak ditemukan", parent: batchesPage }}
    >
      {(batch, batches) => (
        <Loaded query={ingredients}>
          {(list) => (
            <EditBatch found={batch} batches={batches} ingredients={list} />
          )}
        </Loaded>
      )}
    </LoadItem>
  );
}

type EditBatchProps = {
  found: Batch;
  batches: Batch[];
  ingredients: Ingredient[];
};

function EditBatch({ found, batches, ingredients }: EditBatchProps) {
  // The fields keep what they started with, even if someone else changes the
  // batch meanwhile. With this version, the server notices that.
  const [batch] = useState(found);
  const { id, version, name } = batch;
  const edit = useEditBatch(id);
  const navigate = useNavigate();
  const page = `/stok/batch/${id}`;

  return (
    <Page title="Ubah batch" parent={{ to: page, label: name }}>
      <Section title="Resep batch">
        <BatchForm
          batch={batch}
          ingredients={ingredients}
          batches={batches}
          submit="Simpan"
          onSubmit={async (input) => {
            await edit.mutateAsync({ ...input, version });
            await navigate(page, { replace: true });
          }}
        />
      </Section>
    </Page>
  );
}
