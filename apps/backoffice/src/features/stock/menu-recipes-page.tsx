import type { MenuRecipe } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Page, Section } from "../../components/page.tsx";
import {
  byCategory,
  formatMargin,
  menuRecipePage,
  nameOf,
} from "./menu-recipes.ts";
import { stockPage } from "./paths.ts";
import { AttentionLabel } from "./stock-state.tsx";
import { menuRecipesQuery } from "./stock.ts";
import styles from "./summary.module.css";

export function MenuRecipesPage() {
  const menu = useQuery(menuRecipesQuery);

  return (
    <Page
      title="Resep menu"
      intro="Bahan dan batch untuk satu porsi setiap menu. Saat menu terjual, bahannya berkurang dari stok."
      parent={stockPage}
    >
      <Loaded query={menu}>{(items) => <Menu items={items} />}</Loaded>
    </Page>
  );
}

function Menu({ items }: { items: MenuRecipe[] }) {
  const sold = items.filter(({ onMenu }) => onMenu);
  const notSold = items.filter(({ onMenu }) => !onMenu);
  if (sold.length === 0 && notSold.length === 0) {
    return (
      <>
        <p>Belum ada menu. Tambahkan dulu menu yang dijual kafe.</p>
        <div>
          <ButtonLink to="/produk">Buka menu</ButtonLink>
        </div>
      </>
    );
  }
  const missing = sold.filter(({ version }) => version === 0).length;

  return (
    <>
      {sold.length > 0 && (
        <div className={styles.summary}>
          <p>Menu dengan resep</p>
          <p className={styles.total}>
            {sold.length - missing} dari {sold.length}
          </p>
          {missing > 0 && (
            <p>
              {missing} menu belum punya resep, jadi bahannya belum berkurang
              saat menu itu terjual.
            </p>
          )}
        </div>
      )}
      {byCategory(sold).map(([category, inCategory]) => (
        <Section key={category} look="plain" title={category}>
          <MenuList items={inCategory} />
        </Section>
      ))}
      {notSold.length > 0 && (
        <Section
          look="plain"
          title="Tidak dijual lagi"
          intro="Resepnya tetap ada untuk penjualan sebelumnya."
        >
          <MenuList items={notSold} />
        </Section>
      )}
    </>
  );
}

function MenuList({ items }: { items: MenuRecipe[] }) {
  return (
    <LinkList>
      {items.map((item) => (
        <LinkRow
          key={item.variantId}
          to={menuRecipePage(item.variantId)}
          title={nameOf(item)}
          value={formatRupiah(item.price)}
        >
          {item.version === 0 ? (
            <p>
              <AttentionLabel look="warning">Belum ada resep</AttentionLabel>
            </p>
          ) : (
            <>
              <p>
                Modal {formatRupiah(item.cost)} · {formatMargin(item)}
              </p>
              {item.unpriced.length > 0 && (
                <p>Belum ada harga: {item.unpriced.join(", ")}</p>
              )}
            </>
          )}
        </LinkRow>
      ))}
    </LinkList>
  );
}
