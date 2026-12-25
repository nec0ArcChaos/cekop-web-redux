import type { StockUsage, UsedIngredient } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Section } from "../../components/page.tsx";
import { monthOf } from "../../lib/dates.ts";
import { menuRecipesPage, usagePage } from "./paths.ts";
import { formatQuantity } from "./quantity.ts";
import { AttentionLabel } from "./stock-state.tsx";
import { usageQuery } from "./stock.ts";

type UsedIngredientsProps = {
  ingredients: UsedIngredient[];
  total: number;
  /** Where the history of an ingredient opens, such as "2026-12". */
  month: string;
};

/** What was used, the most costly first. */
export function UsedIngredients({
  ingredients,
  total,
  month,
}: UsedIngredientsProps) {
  return (
    <LinkList>
      {ingredients.map((used) => (
        <LinkRow
          key={used.ingredientId}
          to={`/stok/bahan/${used.ingredientId}?bulan=${month}`}
          title={used.name}
          value={formatRupiah(used.cost)}
        >
          <p>
            {formatQuantity(used.quantity, used.unit)}
            {total > 0 && ` · ${Math.round((used.cost / total) * 100)}%`}
          </p>
          {used.unpriced && (
            <p>
              <AttentionLabel look="warning">Belum ada harga</AttentionLabel>
            </p>
          )}
        </LinkRow>
      ))}
    </LinkList>
  );
}

/** What the café used on a day, on the page with the sales of that day. */
export function UsedOnDay({ date }: { date: string }) {
  const usage = useQuery(usageQuery(date, date, "cafe"));

  return (
    <Section title="Bahan terpakai" intro="Menurut resep menu yang terjual.">
      <Loaded query={usage}>
        {(found) => <Used usage={found} date={date} />}
      </Loaded>
    </Section>
  );
}

function Used({ usage, date }: { usage: StockUsage; date: string }) {
  const { cost, ingredients, withoutRecipe } = usage;
  return (
    <>
      {ingredients.length > 0 ? (
        <>
          <p>Senilai {formatRupiah(cost)}.</p>
          <UsedIngredients
            ingredients={ingredients}
            total={cost}
            month={monthOf(date)}
          />
        </>
      ) : (
        <p>
          Belum ada bahan yang berkurang.{" "}
          <Link to={menuRecipesPage.to}>Isi resep menu</Link> supaya bahan yang
          terpakai ikut tercatat.
        </p>
      )}
      {ingredients.length > 0 && withoutRecipe.length > 0 && (
        <p>
          {withoutRecipe.length} menu terjual tanpa resep, jadi bahannya belum
          dihitung. <Link to={usagePage("hari", date)}>Lihat yang mana</Link>
        </p>
      )}
    </>
  );
}
