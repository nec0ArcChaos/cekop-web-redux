import type { Category } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { useDeleteCategory, useEditCategory } from "./categories.ts";
import { CategoryForm } from "./category-form.tsx";

const parent = { to: "/produk/kategori", label: "Kategori" };

export function CategoryPage() {
  const { id } = useParams();
  const menu = useQuery(menuQuery);

  return (
    <Loaded query={menu}>
      {(categories) => {
        const category = categories.find((one) => String(one.id) === id);
        return category ? (
          <EditCategory key={id} category={category} />
        ) : (
          <Page title="Kategori tidak ditemukan" parent={parent}>
            <p>Mungkin sudah dihapus, atau alamatnya salah ketik.</p>
          </Page>
        );
      }}
    </Loaded>
  );
}

function EditCategory({ category }: { category: Category }) {
  const edit = useEditCategory(category.id);

  return (
    <Page title={category.name} parent={parent}>
      <Section title="Data kategori">
        <CategoryForm
          category={category}
          submit="Simpan"
          onSubmit={async (input) => {
            await edit.mutateAsync(input);
            return "Perubahan sudah disimpan.";
          }}
        />
      </Section>
      <DeleteSection category={category} />
    </Page>
  );
}

function DeleteSection({ category }: { category: Category }) {
  const { id, products } = category;
  const remove = useDeleteCategory(id);
  const navigate = useNavigate();

  return (
    <Section title="Hapus kategori">
      {products.length > 0 ? (
        <p>
          Ada {products.length} produk di kategori ini, termasuk yang tidak
          dijual lagi. Kalau mau menghapusnya, pindahkan dulu produknya ke
          kategori lain.
        </p>
      ) : (
        <>
          <p>Tidak ada produk di kategori ini, jadi aman untuk dihapus.</p>
          <ActionButton
            action={remove}
            onClick={() =>
              remove.mutate(undefined, {
                onSuccess: () => navigate(parent.to, { replace: true }),
              })
            }
          >
            Hapus kategori
          </ActionButton>
        </>
      )}
    </Section>
  );
}
