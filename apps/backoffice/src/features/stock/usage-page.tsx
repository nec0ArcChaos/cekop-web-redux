import type {
  SoldWithoutRecipe,
  StockUsage,
  UsageSource,
} from "@cerita-kopi/api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { PeriodNav } from "../../components/period-nav.tsx";
import { ViewSwitch } from "../../components/view-switch.tsx";
import { formatPeriod, monthOf } from "../../lib/dates.ts";
import { formatNumber } from "../../lib/numbers.ts";
import { useToday } from "../../lib/use-today.ts";
import { shownOf } from "../finance/views.ts";
import { menuRecipePage } from "./menu-recipes.ts";
import { stockPage, usagePage } from "./paths.ts";
import { usageQuery, useRecountUsage } from "./stock.ts";
import { UsedIngredients } from "./used-ingredients.tsx";
import styles from "./usage-page.module.css";

const views = ["hari", "bulan"] as const;

const viewLabels = { hari: "Hari", bulan: "Bulan" };

export function UsagePage() {
  const today = useToday();
  const [search] = useSearchParams();
  const view = views.find((one) => one === search.get("lihat")) ?? "bulan";
  const shown = shownOf(view, search.get("periode") ?? "", today);
  const usage = useQuery({
    ...usageQuery(shown.from, shown.to),
    // An empty page in between would make the screen jump.
    placeholderData: keepPreviousData,
  });
  const unit = view === "hari" ? "Hari" : "Bulan";

  return (
    <Page
      title="Pemakaian"
      intro="Bahan yang terpakai untuk menu yang terjual di kafe dan reservasi, menurut resepnya."
      parent={stockPage}
    >
      <ViewSwitch
        label="Lihat per"
        views={views.map((option) => ({
          label: viewLabels[option],
          to: usagePage(option),
          current: option === view,
        }))}
      />
      <div className={styles.period}>
        <nav aria-label="Periode">
          <PeriodNav
            title={shown.title}
            previous={{
              to: usagePage(view, shown.previous),
              label: `${unit} sebelumnya`,
            }}
            next={
              shown.next
                ? {
                    to: usagePage(view, shown.next),
                    label: `${unit} berikutnya`,
                  }
                : undefined
            }
          />
        </nav>
        <div className={styles.loaded} aria-busy={usage.isPlaceholderData}>
          {usage.data && <Total usage={usage.data} />}
        </div>
      </div>
      <div className={styles.loaded} aria-busy={usage.isPlaceholderData}>
        <Loaded query={usage}>
          {(found) => (
            // Counting again is about the period on the screen only.
            <Usage key={`${found.from} ${found.to}`} usage={found} />
          )}
        </Loaded>
      </div>
    </Page>
  );
}

function Total({ usage }: { usage: StockUsage }) {
  return (
    <>
      <p className={styles.total}>{formatRupiah(usage.cost)}</p>
      <p>
        Kafe {formatRupiah(usage.cafe)} · Reservasi{" "}
        {formatRupiah(usage.reservations)}
      </p>
    </>
  );
}

function Usage({ usage }: { usage: StockUsage }) {
  const { from, to, cost, ingredients, withoutRecipe } = usage;
  const recount = useRecountUsage();
  const sold = ingredients.length > 0 || withoutRecipe.length > 0;

  return (
    <div className={styles.lists}>
      {ingredients.length > 0 && (
        <Section
          look="plain"
          title="Per bahan"
          intro="Dari yang paling besar biayanya."
        >
          <UsedIngredients
            ingredients={ingredients}
            total={cost}
            month={monthOf(from)}
          />
        </Section>
      )}
      {!sold && <p>Belum ada menu terjual yang tercatat di sini.</p>}
      {withoutRecipe.length > 0 && (
        <Section
          look="plain"
          title="Terjual tanpa resep"
          intro="Bahannya belum berkurang dari stok."
        >
          <WithoutRecipe items={withoutRecipe} />
        </Section>
      )}
      {sold && (
        <Section title="Hitung ulang">
          {recount.data && (
            <Notice kind="success">
              Sudah dihitung ulang: {recount.data.sales} file penjualan dan{" "}
              {recount.data.reservations} reservasi.
            </Notice>
          )}
          <p>
            Pemakaian {formatPeriod(from, to)} dihitung lagi dengan resep yang
            sekarang. Pakai ini setelah melengkapi atau membetulkan resep.
          </p>
          <ActionButton
            action={recount}
            onClick={() => recount.mutate({ from, to })}
          >
            Hitung ulang
          </ActionButton>
        </Section>
      )}
    </div>
  );
}

const sourceNames: Record<UsageSource, string> = {
  cafe: "Kafe",
  reservations: "Reservasi",
};

type OnMenu = SoldWithoutRecipe & { variantId: number };

function WithoutRecipe({ items }: { items: SoldWithoutRecipe[] }) {
  const onMenu = items.filter((item): item is OnMenu => !!item.variantId);
  const notOnMenu = items.filter(({ variantId }) => !variantId);
  return (
    <>
      {onMenu.length > 0 && (
        <LinkList>
          {onMenu.map((item) => (
            <LinkRow
              key={`${item.source} ${item.code}`}
              to={menuRecipePage(item.variantId)}
              title={item.name}
              value={`${formatNumber(item.quantity)} terjual`}
            >
              <p>{sourceNames[item.source]}</p>
              <p>
                {item.hasRecipe
                  ? "Resepnya sudah ada. Hitung ulang supaya ikut terhitung."
                  : "Belum ada resep"}
              </p>
            </LinkRow>
          ))}
        </LinkList>
      )}
      {notOnMenu.length > 0 && (
        <p>
          Tidak ada di menu, jadi tidak punya resep:{" "}
          {notOnMenu
            .map(({ name, quantity }) => `${name} (${formatNumber(quantity)})`)
            .join(", ")}
          .
        </p>
      )}
    </>
  );
}
