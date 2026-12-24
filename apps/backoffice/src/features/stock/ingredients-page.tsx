import type { Ingredient, StockLevel, StockOverview } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Page, Section } from "../../components/page.tsx";
import { levelOf, stateOf, type StockState } from "./levels.ts";
import { formatQuantity } from "./quantity.ts";
import { StockStateLabel } from "./stock-state.tsx";
import { ingredientsQuery, stockQuery } from "./stock.ts";
import styles from "./ingredients-page.module.css";

export function IngredientsPage() {
  const ingredients = useQuery(ingredientsQuery);
  const stock = useQuery(stockQuery);

  return (
    <Page
      title="Stok"
      intro="Sisa setiap bahan hari ini, dari belanja yang dicatat."
      actions={
        <>
          <ButtonLink look="secondary" to="/stok/batch">
            Batch
          </ButtonLink>
          <ButtonLink look="secondary" to="/stok/belanja">
            Belanja
          </ButtonLink>
          <ButtonLink to="/stok/belanja/baru">Catat belanja</ButtonLink>
        </>
      }
    >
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
      <div className={styles.worth}>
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
          {level.value > 0 && <p>Senilai {formatRupiah(level.value)}</p>}
        </LinkRow>
      ))}
    </LinkList>
  );
}
