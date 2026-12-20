import type { Category, Product, ProductInput } from "@cerita-kopi/api";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { readProduct, type ProductField } from "./form-values.ts";
import { VariantFields } from "./variant-fields.tsx";

type ProductFormProps = {
  categories: Category[];
  /** The one to start with. */
  categoryId?: number;
  /** Leave it out to add a new one. */
  product?: Product;
  /** Puts the cursor in the first field. */
  autoFocus?: boolean;
  /** What the button says. */
  submit: string;
  onSubmit: (input: ProductInput) => Promise<void>;
};

export function ProductForm({
  categories,
  categoryId,
  product,
  autoFocus,
  submit,
  onSubmit,
}: ProductFormProps) {
  const user = useUser();

  return (
    <Form<ProductField> onSubmit={(values) => onSubmit(readProduct(values))}>
      <TextField
        label="Nama"
        name="name"
        defaultValue={product?.name}
        maxLength={100}
        autoComplete="off"
        autoFocus={autoFocus}
        required
      />
      <SelectField
        label="Kategori"
        name="categoryId"
        defaultValue={categoryId ?? ""}
        required
      >
        {!categoryId && <option value="">Pilih kategori</option>}
        {categories.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <VariantFields variants={product?.variants} />
      {!user.permissions.includes("prices") && (
        <p>Harganya diisi oleh karyawan yang punya akses harga.</p>
      )}
      <SubmitButton>{submit}</SubmitButton>
    </Form>
  );
}
