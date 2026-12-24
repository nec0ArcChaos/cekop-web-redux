import type { Ingredient } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatQuantity, unitLabels } from "./quantity.ts";
import { ingredientsQuery } from "./stock.ts";

export function IngredientsPage() {
  const ingredients = useQuery(ingredientsQuery);

  return (
    <Page
      title="Stok"
      intro="Bahan yang dibeli kafe. Menu dibuat dari batch, dan batch dibuat dari bahan-bahan ini."
      actions={
        <>
          <ButtonLink look="secondary" to="/stok/batch">
            Batch
          </ButtonLink>
          <ButtonLink to="/stok/bahan/baru">
            <Plus size={20} aria-hidden="true" />
            Tambah bahan
          </ButtonLink>
        </>
      }
    >
      <Loaded query={ingredients}>
        {(all) => <Ingredients ingredients={all} />}
      </Loaded>
    </Page>
  );
}

function Ingredients({ ingredients }: { ingredients: Ingredient[] }) {
  if (ingredients.length === 0) {
    return (
      <p>
        Belum ada bahan. Mulai dari yang paling sering dibeli, misalnya biji
        kopi, susu, dan cup.
      </p>
    );
  }
  const used = ingredients.filter(({ active }) => active);
  const notUsed = ingredients.filter(({ active }) => !active);
  return (
    <>
      {used.length > 0 && (
        <Section look="plain" title="Bahan">
          <IngredientList ingredients={used} />
        </Section>
      )}
      {notUsed.length > 0 && (
        <Section look="plain" title="Tidak dipakai lagi">
          <IngredientList ingredients={notUsed} />
        </Section>
      )}
    </>
  );
}

function IngredientList({ ingredients }: { ingredients: Ingredient[] }) {
  return (
    <LinkList>
      {ingredients.map(({ id, name, unit, packSize }) => (
        <LinkRow key={id} to={`/stok/bahan/${id}`} title={name}>
          <p>
            Dalam {unitLabels[unit]}
            {packSize && `, sekemasan ${formatQuantity(packSize, unit)}`}
          </p>
        </LinkRow>
      ))}
    </LinkList>
  );
}
