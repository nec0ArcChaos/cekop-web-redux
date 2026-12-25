import type { Ingredient, StockLevel } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Details } from "../../components/details.tsx";
import { Page, Section } from "../../components/page.tsx";
import { IngredientHistory } from "./ingredient-history.tsx";
import { formatUnitPrice, levelOf, stateOf } from "./levels.ts";
import { LoadItem } from "./load-item.tsx";
import { menuRecipePage, menuUsing, nameOf } from "./menu-recipes.ts";
import { stockPage } from "./paths.ts";
import { formatQuantity, unitLabels } from "./quantity.ts";
import { StockStateLabel } from "./stock-state.tsx";
import {
  ingredientsQuery,
  menuRecipesQuery,
  stockQuery,
  useSetIngredientActive,
} from "./stock.ts";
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
  const stock = useQuery(stockQuery);
  const menu = useQuery(menuRecipesQuery);
  const onMenu = menuUsing(menu.data ?? [], (line) => line.ingredientId === id);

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
      <Section title="Stok hari ini">
        <Loaded query={stock}>
          {(overview) => (
            <Level
              ingredient={ingredient}
              level={levelOf(overview, ingredient)}
            />
          )}
        </Loaded>
      </Section>
      <IngredientHistory ingredient={ingredient} />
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
        {usedIn.length > 0 || onMenu.length > 0 ? (
          <LinkList>
            {usedIn.map((batch) => (
              <LinkRow
                key={batch.id}
                to={`/stok/batch/${batch.id}`}
                title={batch.name}
              >
                <p>Batch</p>
              </LinkRow>
            ))}
            {onMenu.map((item) => (
              <LinkRow
                key={item.variantId}
                to={menuRecipePage(item.variantId)}
                title={nameOf(item)}
              >
                <p>Menu</p>
              </LinkRow>
            ))}
          </LinkList>
        ) : (
          <p>Belum ada batch atau menu yang memakai bahan ini.</p>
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

type LevelProps = { ingredient: Ingredient; level: StockLevel };

function Level({ ingredient, level }: LevelProps) {
  const { unit, active } = ingredient;
  const { quantity, averagePrice, value } = level;
  const state = active && stateOf(level, ingredient);
  return (
    <Details
      items={{
        Sisa: (
          <>
            {formatQuantity(quantity, unit)}{" "}
            {state && <StockStateLabel state={state} />}
          </>
        ),
        "Harga rata-rata":
          averagePrice === undefined
            ? "Belum pernah dibeli"
            : formatUnitPrice(averagePrice, unit),
        Nilai: formatRupiah(value),
      }}
    />
  );
}
