import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { useAddCategory } from "./categories.ts";
import { CategoryForm } from "./category-form.tsx";

const parent = { to: "/produk/kategori", label: "Kategori" };

export function AddCategoryPage() {
  const add = useAddCategory();
  const navigate = useNavigate();

  return (
    <Page title="Tambah kategori" parent={parent}>
      <Section title="Data kategori">
        <CategoryForm
          submit="Tambah kategori"
          onSubmit={async (input) => {
            await add.mutateAsync(input);
            await navigate(parent.to);
          }}
        />
      </Section>
    </Page>
  );
}
