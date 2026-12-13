import { useNavigate } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { RoleForm } from "./role-form.tsx";
import { useAddRole } from "./roles.ts";

const parent = { to: "/karyawan/peran", label: "Peran" };

export function AddRolePage() {
  const add = useAddRole();
  const navigate = useNavigate();

  return (
    <Page title="Tambah peran" parent={parent}>
      <Section title="Data peran">
        <RoleForm
          submit="Tambah peran"
          onSubmit={async (input) => {
            await add.mutateAsync(input);
            await navigate(parent.to);
          }}
        />
      </Section>
    </Page>
  );
}
