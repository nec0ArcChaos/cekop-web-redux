import type { Category, Product } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Download, Plus, Upload } from "lucide-react";
import { writeFile, download } from "@cerita-kopi/excel/format.ts";
import { menuFormat } from "@cerita-kopi/excel/menu.ts";
import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { formatPrice } from "@cerita-kopi/ui/menu/format-price.ts";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import { today } from "../../lib/dates.ts";
import { fileName, rowsOf } from "./menu-file.ts";
import styles from "./products-page.module.css";

export function ProductsPage() {
  const user = useUser();
  const menu = useQuery(menuQuery);
  const manages = user.permissions.includes("products");

  return (
    <Page
      title="Produk"
      actions={
        manages && (
          <>
            <ButtonLink look="secondary" to="/produk/kategori">
              Kategori
            </ButtonLink>
            <ButtonLink to="/produk/baru">
              <Plus size={20} aria-hidden="true" />
              Tambah
            </ButtonLink>
          </>
        )
      }
    >
      <Loaded query={menu}>
        {(categories) => (
          <>
            <Menu categories={categories} manages={manages} />
            <FileSection categories={categories} manages={manages} />
          </>
        )}
      </Loaded>
    </Page>
  );
}

type MenuProps = {
  categories: Category[];
  /** Whether the user can put a product back on the menu. */
  manages: boolean;
};

function Menu({ categories, manages }: MenuProps) {
  const all = categories.flatMap(({ products }) => products);
  const notSold = all.filter(({ active }) => !active);

  return (
    <>
      {all.length === notSold.length && <p>Belum ada produk.</p>}
      {categories.map(({ id, name, products }) => {
        const sold = products.filter(({ active }) => active);
        return (
          sold.length > 0 && (
            <Section key={id} look="plain" title={name}>
              <ProductList products={sold} />
            </Section>
          )
        );
      })}
      {manages && notSold.length > 0 && (
        <Section look="plain" title="Tidak dijual lagi">
          <ProductList products={notSold} />
        </Section>
      )}
    </>
  );
}

function ProductList({ products }: { products: Product[] }) {
  return (
    <LinkList>
      {products.map(({ id, name, active, variants }) => (
        <LinkRow key={id} to={`/produk/${id}`} title={name}>
          {variants.map((variant) => (
            <p key={variant.id}>
              {variant.name && `${variant.name}: `}
              {formatPrice(variant.price)}{" "}
              {active && variant.soldOut && <SoldOut />}
            </p>
          ))}
        </LinkRow>
      ))}
    </LinkList>
  );
}

function FileSection({ categories, manages }: MenuProps) {
  const save = () =>
    download(fileName(today()), writeFile(menuFormat, rowsOf(categories)));

  return (
    <Section
      title="Menu dalam Excel"
      intro={
        manages
          ? "Untuk kasir, atau untuk mengubah banyak menu sekaligus lalu mengimpornya lagi."
          : "Untuk kasir."
      }
    >
      <div className={styles.buttons}>
        <Button look="secondary" onClick={save}>
          <Download size={18} aria-hidden="true" />
          Unduh menu
        </Button>
        {manages && (
          <ButtonLink look="secondary" to="/produk/impor">
            <Upload size={18} aria-hidden="true" />
            Impor menu
          </ButtonLink>
        )}
      </div>
    </Section>
  );
}
