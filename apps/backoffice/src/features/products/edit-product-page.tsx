import { useState } from "react";
import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { LoadProduct, type Found } from "./load-product.tsx";
import { ProductForm } from "./product-form.tsx";
import { useEditProduct } from "./products.ts";

export function EditProductPage() {
  return <LoadProduct>{(found) => <EditProduct found={found} />}</LoadProduct>;
}

function EditProduct({ found }: { found: Found }) {
  // The fields keep what they started with, even if someone else changes the
  // product meanwhile. With this version, the server notices that.
  const [{ product, category, categories }] = useState(found);
  const { id, version, name } = product;
  const edit = useEditProduct(id);
  const navigate = useNavigate();
  const page = `/produk/${id}`;

  return (
    <Page title="Ubah produk" parent={{ to: page, label: name }}>
      <Section title="Data produk">
        <ProductForm
          categories={categories}
          categoryId={category.id}
          product={product}
          submit="Simpan"
          onSubmit={async (input) => {
            await edit.mutateAsync({ ...input, version });
            await navigate(page, { replace: true });
          }}
        />
      </Section>
    </Page>
  );
}
