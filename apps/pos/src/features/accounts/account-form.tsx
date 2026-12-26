import { CheckboxGroup } from "@cerita-kopi/ui/checkbox-group.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import {
  roleNames,
  type AccountInput,
  type Profile,
  type Role,
} from "./accounts.ts";
import { NewPasswordField } from "./password-field.tsx";
import { useAccount } from "./session.ts";
import { UsernameField } from "./username-field.tsx";

type Field = "name" | "username" | "role" | "rights" | "status" | "password";

type AccountFormProps = {
  /** Leave it out to add someone new. */
  account?: Profile;
  submit: string;
  /** The password is only there for someone new. */
  onSubmit: (input: AccountInput, password: string) => Promise<string | void>;
};

export function AccountForm({ account, submit, onSubmit }: AccountFormProps) {
  const self = useAccount().id === account?.id;
  const roles = (Object.keys(roleNames) as Role[]).filter(
    (role) => !self || role === "admin",
  );

  return (
    <Form<Field>
      onSubmit={({ name, username, role, rights, status, password }) =>
        onSubmit(
          {
            name,
            username,
            role: role as Role,
            mayDiscount: rights === "discount",
            active: self || !account || status === "active",
          },
          password ?? "",
        )
      }
    >
      <TextField
        label="Nama"
        name="name"
        defaultValue={account?.name}
        maxLength={50}
        autoComplete="off"
        required
      />
      <UsernameField defaultValue={account?.username} autoComplete="off" />
      <SelectField
        label="Peran"
        name="role"
        hint={
          self
            ? "Anda tidak bisa mengubah peran Anda sendiri."
            : "Admin juga mengimpor menu dan mengatur akun."
        }
        defaultValue={account?.role ?? "barista"}
        required
      >
        {roles.map((role) => (
          <option key={role} value={role}>
            {roleNames[role]}
          </option>
        ))}
      </SelectField>
      <CheckboxGroup
        label="Izin"
        name="rights"
        options={[
          {
            value: "discount",
            label: "Boleh memberi diskon",
            hint: "Admin selalu boleh.",
          },
        ]}
        defaultValue={account?.mayDiscount ? ["discount"] : []}
      />
      {account && !self && (
        <CheckboxGroup
          label="Status"
          name="status"
          options={[
            {
              value: "active",
              label: "Aktif",
              hint: "Akun yang tidak aktif tidak bisa masuk. Pesanan dari akun itu tetap tersimpan.",
            },
          ]}
          defaultValue={account.active ? ["active"] : []}
        />
      )}
      {!account && <NewPasswordField name="password" label="Password" />}
      <SubmitButton>{submit}</SubmitButton>
    </Form>
  );
}
