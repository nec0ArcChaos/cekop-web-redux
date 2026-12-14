import type { Category, CategoryInput } from "@cerita-kopi/api";
import { Form, SubmitButton } from "../../components/form.tsx";
import { TextField } from "../../components/text-field.tsx";

type CategoryFormProps = {
  /** Leave it out to add a new one. */
  category?: Category;
  /** What the button says. */
  submit: string;
  /** Can return a text to show after saving. */
  onSubmit: (input: CategoryInput) => Promise<string | void>;
};

export function CategoryForm({
  category,
  submit,
  onSubmit,
}: CategoryFormProps) {
  return (
    <Form<"name"> onSubmit={onSubmit}>
      <TextField
        label="Nama"
        name="name"
        defaultValue={category?.name}
        maxLength={50}
        autoComplete="off"
        required
      />
      <SubmitButton>{submit}</SubmitButton>
    </Form>
  );
}
