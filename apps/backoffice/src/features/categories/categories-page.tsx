import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "../../components/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";

export function CategoriesPage() {
  const menu = useQuery(menuQuery);

  return (
    <Page
      title="Kategori"
      parent={{ to: "/produk", label: "Produk" }}
      actions={
        <ButtonLink to="/produk/kategori/baru">
          <Plus size={20} aria-hidden="true" />
          Tambah
        </ButtonLink>
      }
    >
      <Loaded query={menu}>
        {(categories) =>
          categories.length > 0 ? (
            <LinkList>
              {categories.map(({ id, name, products }) => (
                <LinkRow
                  key={id}
                  to={`/produk/kategori/${id}`}
                  title={name}
                  value={`${products.length} produk`}
                />
              ))}
            </LinkList>
          ) : (
            <p>Belum ada kategori.</p>
          )
        }
      </Loaded>
    </Page>
  );
}
