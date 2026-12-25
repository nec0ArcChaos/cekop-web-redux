import type {
  Ingredient,
  MenuRecipe,
  StockLevel,
  StockOverview,
} from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Page, Section } from "../../components/page.tsx";
import { formatDaysLeft, levelOf, stateOf, type StockState } from "./levels.ts";
import {
  batchesPage,
  menuRecipesPage,
  purchasesPage,
  usagePage,
} from "./paths.ts";
import { formatQuantity } from "./quantity.ts";
import { AttentionLabel, StockStateLabel } from "./stock-state.tsx";
import { ingredientsQuery, menuRecipesQuery, stockQuery } from "./stock.ts";
import styles from "./summary.module.css";

export function IngredientsPage() {
  const ingredients = useQuery(ingredientsQuery);
  const stock = useQuery(stockQuery);
  const menu = useQuery(menuRecipesQuery);

  return (
    <Page
      title="Stok"
      intro="Sisa setiap bahan hari ini: yang dibeli, dikurangi yang terpakai untuk menu yang terjual."
      actions={<ButtonLink to="/stok/belanja/baru">Catat belanja</ButtonLink>}
    >
      <StockPages menu={menu.data} />
      <Loaded query={ingredients}>
        {(all) => (
          <Loaded query={stock}>
            {(overview) => <Ingredients ingredients={all} stock={overview} />}
          </Loaded>
        )}
      </Loaded>
    </Page>
  );
}

/** The other pages about the stock, with what needs attention there. */
function StockPages({ menu = [] }: { menu?: MenuRecipe[] }) {
  const missing = menu.filter(
    ({ onMenu, version }) => onMenu && version === 0,
  ).length;
  return (
    <nav aria-label="Catatan stok">
      <LinkList>
        <LinkRow to={usagePage("bulan")} title="Pemakaian" />
        <LinkRow to={menuRecipesPage.to} title="Resep menu">
          {missing > 0 && (
            <p>
              <AttentionLabel look="warning">
                {missing} menu belum punya resep
              </AttentionLabel>
            </p>
          )}
        </LinkRow>
        <LinkRow to={purchasesPage.to} title="Belanja" />
        <LinkRow to={batchesPage.to} title="Batch" />
      </LinkList>
    </nav>
  );
}

type IngredientsProps = { ingredients: Ingredient[]; stock: StockOverview };

function Ingredients({ ingredients, stock }: IngredientsProps) {
  if (ingredients.length === 0) {
    return (
      <>
        <p>
          Belum ada bahan. Mulai dari yang paling sering dibeli, misalnya biji
          kopi, susu, dan cup.
        </p>
        <div>
          <ButtonLink to="/stok/bahan/baru">Tambah bahan</ButtonLink>
        </div>
      </>
    );
  }
  const rows = ingredients.map((ingredient) => {
    const level = levelOf(stock, ingredient);
    return { ingredient, level, state: stateOf(level, ingredient) };
  });
  const used = rows.filter(({ ingredient }) => ingredient.active);
  const toBuy = used.filter(({ state }) => state);
  const enough = used.filter(({ state }) => !state);
  const notUsed = rows.filter(({ ingredient }) => !ingredient.active);

  return (
    <>
      <div className={styles.summary}>
        <p>Nilai stok hari ini</p>
        <p className={styles.total}>{formatRupiah(stock.value)}</p>
      </div>
      {toBuy.length > 0 && (
        <Section look="plain" title="Perlu dibeli">
          <IngredientList rows={toBuy} />
        </Section>
      )}
      {enough.length > 0 && (
        <Section look="plain" title="Bahan">
          <IngredientList rows={enough} />
        </Section>
      )}
      <div>
        <ButtonLink look="secondary" to="/stok/bahan/baru">
          <Plus size={20} aria-hidden="true" />
          Tambah bahan
        </ButtonLink>
      </div>
      {notUsed.length > 0 && (
        <Section look="plain" title="Tidak dipakai lagi">
          <IngredientList rows={notUsed} />
        </Section>
      )}
    </>
  );
}

type Row = { ingredient: Ingredient; level: StockLevel; state?: StockState };

function IngredientList({ rows }: { rows: Row[] }) {
  return (
    <LinkList>
      {rows.map(({ ingredient: { id, name, unit, active }, level, state }) => (
        <LinkRow
          key={id}
          to={`/stok/bahan/${id}`}
          title={name}
          value={formatQuantity(level.quantity, unit)}
        >
          {active && state && (
            <p>
              <StockStateLabel state={state} />
            </p>
          )}
          <Worth level={level} active={active} />
        </LinkRow>
      ))}
    </LinkList>
  );
}

/** What is left is worth, and how long it lasts. */
function Worth({ level, active }: { level: StockLevel; active: boolean }) {
  const notes = [
    level.value > 0 && `Senilai ${formatRupiah(level.value)}`,
    active && level.daysLeft !== undefined && formatDaysLeft(level.daysLeft),
  ].filter(Boolean);
  if (notes.length === 0) return null;
  return <p>{notes.join(" · ")}</p>;
}
