import type { Permission, Role, RoleInput } from "@cerita-kopi/api";
import { CheckboxGroup } from "../../components/checkbox-group.tsx";
import { Form, SubmitButton } from "../../components/form.tsx";
import { TextField } from "../../components/text-field.tsx";
import { permissionOptions } from "./permissions.ts";

type RoleFormProps = {
  /** Leave it out to add a new one. */
  role?: Role;
  /** What the button says. */
  submit: string;
  /** Can return a text to show after saving. */
  onSubmit: (input: RoleInput) => Promise<string | void>;
};

export function RoleForm({ role, submit, onSubmit }: RoleFormProps) {
  return (
    <Form<"name">
      onSubmit={({ name }, form) => {
        const permissions = new FormData(form).getAll("permissions");
        return onSubmit({ name, permissions: permissions as Permission[] });
      }}
    >
      <TextField
        label="Nama"
        name="name"
        defaultValue={role?.name}
        maxLength={50}
        autoComplete="off"
        required
      />
      <CheckboxGroup
        label="Akses"
        name="permissions"
        options={permissionOptions}
        defaultValue={role?.permissions}
      />
      <SubmitButton>{submit}</SubmitButton>
    </Form>
  );
}
