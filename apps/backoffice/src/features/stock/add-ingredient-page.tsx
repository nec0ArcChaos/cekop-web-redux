import { useState } from "react";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { IngredientForm } from "./ingredient-form.tsx";
import { stockPage } from "./paths.ts";
import { useAddIngredient } from "./stock.ts";

/** Goes on with the next ingredient, because a café buys many of them. */
export function AddIngredientPage() {
  const add = useAddIngredient();
  const [added, setAdded] = useState<string[]>([]);
  const last = added.at(-1);

  return (
    <Page title="Tambah bahan" parent={stockPage}>
      {/* The key empties the form after each ingredient. */}
      <Section key={added.length} title="Data bahan">
        {last && <Notice kind="success">{last} sudah ditambahkan.</Notice>}
        <IngredientForm
          autoFocus={last !== undefined}
          submit="Tambah bahan"
          onSubmit={async (input) => {
            const ingredient = await add.mutateAsync(input);
            setAdded([...added, ingredient.name]);
          }}
        />
      </Section>
    </Page>
  );
}
