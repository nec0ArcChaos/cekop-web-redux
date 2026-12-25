import type { Batch, Ingredient, MenuRecipe } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { Details } from "../../components/details.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatMargin, nameOf } from "./menu-recipes.ts";
import { menuRecipesPage } from "./paths.ts";
import { RecipeLines } from "./recipe-lines.tsx";
import { onLineMistakes, readLines, type LineField } from "./recipe-values.ts";
import {
  batchesQuery,
  ingredientsQuery,
  menuRecipesQuery,
  useSaveMenuRecipe,
} from "./stock.ts";

export function MenuRecipePage() {
  const { id } = useParams();
  const menu = useQuery(menuRecipesQuery);
  const ingredients = useQuery(ingredientsQuery);
  const batches = useQuery(batchesQuery);

  return (
    <Loaded query={menu}>
      {(items) => {
        const item = items.find(({ variantId }) => String(variantId) === id);
        if (!item) {
          return (
            <Page title="Menu tidak ditemukan" parent={menuRecipesPage}>
              <p>Alamatnya mungkin salah ketik.</p>
            </Page>
          );
        }
        return (
          <Loaded query={ingredients}>
            {(allIngredients) => (
              <Loaded query={batches}>
                {(allBatches) => (
                  <ShowRecipe
                    // With another item in the address, the page starts over.
                    key={item.variantId}
                    item={item}
                    menu={items}
                    ingredients={allIngredients}
                    batches={allBatches}
                  />
                )}
              </Loaded>
            )}
          </Loaded>
        );
      }}
    </Loaded>
  );
}

type ShowRecipeProps = {
  item: MenuRecipe;
  menu: MenuRecipe[];
  ingredients: Ingredient[];
  batches: Batch[];
};

function ShowRecipe({ item, menu, ingredients, batches }: ShowRecipeProps) {
  const { variantId, price, onMenu, cost, unpriced } = item;
  // The fields keep what they started with, even if someone else saves the
  // recipe meanwhile. With this version, the server notices that.
  const [version, setVersion] = useState(item.version);
  const [lines, setLines] = useState(item.lines);
  // Goes up with every copy, which fills the lines in again.
  const [copies, setCopies] = useState(0);
  const save = useSaveMenuRecipe(variantId);
  const others = menu.filter(
    (other) => other.version > 0 && other.variantId !== variantId,
  );

  function copy(chosen: string) {
    const from = others.find((other) => String(other.variantId) === chosen);
    if (!from) return;
    setLines(from.lines);
    setCopies(copies + 1);
  }

  return (
    <Page
      title={nameOf(item)}
      intro={`Dijual ${formatRupiah(price)}${onMenu ? "" : ", tidak dijual lagi"}`}
      parent={menuRecipesPage}
    >
      {item.version > 0 && (
        <Section
          title="Perkiraan modal"
          intro="Dari harga rata-rata bahan hari ini."
        >
          <Details
            items={{
              "Modal 1 porsi": formatRupiah(cost),
              Selisih: formatMargin(item),
              "Belum ada harga":
                unpriced.length > 0 &&
                `${unpriced.join(", ")}, dihitung Rp0 sampai belanjanya dicatat`,
            }}
          />
        </Section>
      )}
      <Section title="Resep 1 porsi">
        {others.length > 0 && (
          <SelectField
            label="Salin dari menu lain"
            name="copy"
            hint="Barisnya menggantikan isi resep di bawah. Belum tersimpan sampai kamu menekan Simpan resep."
            value=""
            onChange={(event) => copy(event.target.value)}
          >
            <option value="">Pilih</option>
            {others.map((other) => (
              <option key={other.variantId} value={other.variantId}>
                {nameOf(other)}
              </option>
            ))}
          </SelectField>
        )}
        <Form<LineField>
          onSubmit={async (values) => {
            const saved = await save
              .mutateAsync({ version, lines: readLines(values) })
              .catch(onLineMistakes);
            setVersion(saved.version);
            return "Resepnya sudah disimpan. Penjualan berikutnya memakai resep ini.";
          }}
        >
          <RecipeLines
            key={copies}
            lines={lines.length > 0 ? lines : undefined}
            ingredients={ingredients}
            batches={batches}
          />
          <SubmitButton>Simpan resep</SubmitButton>
        </Form>
      </Section>
    </Page>
  );
}
