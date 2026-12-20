import type { Category, ProductInput } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { ProductForm } from "./product-form.tsx";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { useAddProduct } from "./products.ts";

export function AddProductPage() {
  const menu = useQuery(menuQuery);

  return (
    <Page title="Tambah produk" parent={{ to: "/produk", label: "Produk" }}>
      <Loaded query={menu}>
        {(categories) =>
          categories.length > 0 ? (
            <AddProduct categories={categories} />
          ) : (
            <Section title="Buat kategori dulu">
              <p>Setiap produk ada di satu kategori, misalnya Kopi.</p>
              <div>
                <ButtonLink to="/produk/kategori/baru">
                  Tambah kategori
                </ButtonLink>
              </div>
            </Section>
          )
        }
      </Loaded>
    </Page>
  );
}

/** Goes on with the next product, because a menu has many of them. */
function AddProduct({ categories }: { categories: Category[] }) {
  const add = useAddProduct();
  const [added, setAdded] = useState<ProductInput[]>([]);
  const last = added.at(-1);

  return (
    // The key empties the form after each product.
    <Section key={added.length} title="Data produk">
      {last && <Notice kind="success">{last.name} sudah ditambahkan.</Notice>}
      <ProductForm
        categories={categories}
        categoryId={last?.categoryId}
        autoFocus={last !== undefined}
        submit="Tambah produk"
        onSubmit={async (input) => {
          await add.mutateAsync(input);
          setAdded([...added, input]);
        }}
      />
    </Section>
  );
}
