import type { Employee, EmployeeInput } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { rolesQuery } from "../roles/roles.ts";

type EmployeeFormProps = {
  /** Leave it out to add someone new. */
  employee?: Employee;
  /** What the button says. */
  submit: string;
  /** Can return a text to show after saving. */
  onSubmit: (input: EmployeeInput) => Promise<string | void>;
};

export function EmployeeForm({
  employee,
  submit,
  onSubmit,
}: EmployeeFormProps) {
  const user = useUser();
  const roles = useQuery(rolesQuery);
  const isUser = employee?.id === user.id;

  return (
    <Loaded query={roles}>
      {(all) => (
        <Form<"name" | "username" | "roleId">
          onSubmit={({ name, username, roleId }) =>
            onSubmit({ name, username, roleId: Number(roleId) })
          }
        >
          <TextField
            label="Nama"
            name="name"
            defaultValue={employee?.name}
            maxLength={100}
            autoComplete="off"
            required
          />
          <TextField
            label="Username"
            name="username"
            hint="Dipakai untuk masuk. Huruf kecil atau angka, tanpa spasi."
            defaultValue={employee?.username}
            maxLength={30}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
          />
          <SelectField
            label="Peran"
            name="roleId"
            hint={isUser ? "Kamu tidak bisa mengubah peranmu sendiri." : ""}
            defaultValue={employee?.roleId ?? ""}
            required
          >
            {!employee && <option value="">Pilih peran</option>}
            {all
              .filter(({ id }) => !isUser || id === employee.roleId)
              .map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </SelectField>
          <SubmitButton>{submit}</SubmitButton>
        </Form>
      )}
    </Loaded>
  );
}
