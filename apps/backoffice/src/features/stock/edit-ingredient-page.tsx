import type { Ingredient } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { IngredientForm } from "./ingredient-form.tsx";
import { LoadItem } from "./load-item.tsx";
import { stockPage } from "./paths.ts";
import { ingredientsQuery, useEditIngredient } from "./stock.ts";

export function EditIngredientPage() {
  return (
    <LoadItem
      query={useQuery(ingredientsQuery)}
      missing={{ title: "Bahan tidak ditemukan", parent: stockPage }}
    >
      {(ingredient) => <EditIngredient found={ingredient} />}
    </LoadItem>
  );
}

function EditIngredient({ found }: { found: Ingredient }) {
  // The fields keep what they started with, even if someone else changes the
  // ingredient meanwhile. With this version, the server notices that.
  const [ingredient] = useState(found);
  const { id, version, name } = ingredient;
  const edit = useEditIngredient(id);
  const navigate = useNavigate();
  const page = `/stok/bahan/${id}`;

  return (
    <Page title="Ubah bahan" parent={{ to: page, label: name }}>
      <Section title="Data bahan">
        <IngredientForm
          ingredient={ingredient}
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
