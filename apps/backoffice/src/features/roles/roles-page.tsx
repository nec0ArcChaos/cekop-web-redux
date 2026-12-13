import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ButtonLink } from "../../components/button.tsx";
import { LinkList, LinkRow } from "../../components/link-list.tsx";
import { Loaded } from "../../components/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { describeAccess } from "./permissions.ts";
import { rolesQuery } from "./roles.ts";

export function RolesPage() {
  const roles = useQuery(rolesQuery);

  return (
    <Page
      title="Peran"
      intro="Yang bisa dibuka tiap karyawan tergantung perannya."
      parent={{ to: "/karyawan", label: "Karyawan" }}
      actions={
        <ButtonLink to="/karyawan/peran/baru">
          <Plus size={20} aria-hidden="true" />
          Tambah
        </ButtonLink>
      }
    >
      <Loaded query={roles}>
        {(all) => (
          <LinkList>
            {all.map((role) => (
              <LinkRow
                key={role.id}
                to={`/karyawan/peran/${role.id}`}
                title={role.name}
                value={`${role.employeeCount} orang`}
              >
                <p>{describeAccess(role)}</p>
              </LinkRow>
            ))}
          </LinkList>
        )}
      </Loaded>
    </Page>
  );
}
