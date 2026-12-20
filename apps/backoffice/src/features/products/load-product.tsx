import type { Category, Product } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { useParams } from "react-router";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";

export type Found = {
  product: Product;
  category: Category;
  categories: Category[];
};

type LoadProductProps = { children: (found: Found) => ReactNode };

/** Gets the product whose number is in the address. */
export function LoadProduct({ children }: LoadProductProps) {
  const { id } = useParams();
  const menu = useQuery(menuQuery);

  return (
    <Loaded query={menu}>
      {(categories) => {
        const found = find(categories, id);
        return found ? (
          // With another number in the address, the page has to start over.
          <Fragment key={id}>{children(found)}</Fragment>
        ) : (
          <Page
            title="Produk tidak ditemukan"
            parent={{ to: "/produk", label: "Produk" }}
          >
            <p>Alamatnya mungkin salah ketik.</p>
          </Page>
        );
      }}
    </Loaded>
  );
}

function find(categories: Category[], id?: string): Found | undefined {
  for (const category of categories) {
    const product = category.products.find((one) => String(one.id) === id);
    if (product) return { product, category, categories };
  }
}
