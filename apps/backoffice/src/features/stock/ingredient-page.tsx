import type { Ingredient } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Details } from "../../components/details.tsx";
import { Page, Section } from "../../components/page.tsx";
import { LoadItem } from "./load-item.tsx";
import { stockPage } from "./paths.ts";
import { formatQuantity, unitLabels } from "./quantity.ts";
import { ingredientsQuery, useSetIngredientActive } from "./stock.ts";
import { SwitchSection } from "./switch-section.tsx";

export function IngredientPage() {
  return (
    <LoadItem
      query={useQuery(ingredientsQuery)}
      missing={{ title: "Bahan tidak ditemukan", parent: stockPage }}
    >
      {(ingredient) => <ShowIngredient ingredient={ingredient} />}
    </LoadItem>
  );
}

function ShowIngredient({ ingredient }: { ingredient: Ingredient }) {
  const { id, name, unit, packSize, minimum, active, usedIn } = ingredient;
  const setActive = useSetIngredientActive(id);

  return (
    <Page
      title={name}
      intro={active ? undefined : "Tidak dipakai lagi"}
      parent={stockPage}
      actions={
        <ButtonLink look="secondary" to={`/stok/bahan/${id}/ubah`}>
          Ubah
        </ButtonLink>
      }
    >
      <Section title="Data bahan">
        <Details
          items={{
            Satuan: unitLabels[unit],
            "Isi per kemasan": packSize && formatQuantity(packSize, unit),
            "Batas stok menipis": minimum > 0 && formatQuantity(minimum, unit),
          }}
        />
      </Section>
      <Section title="Dipakai di">
        {usedIn.length > 0 ? (
          <LinkList>
            {usedIn.map((batch) => (
              <LinkRow
                key={batch.id}
                to={`/stok/batch/${batch.id}`}
                title={batch.name}
              />
            ))}
          </LinkList>
        ) : (
          <p>Belum ada batch yang memakai bahan ini.</p>
        )}
      </Section>
      <SwitchSection
        name={name}
        active={active}
        kind="bahan"
        setActive={setActive}
      />
    </Page>
  );
}
