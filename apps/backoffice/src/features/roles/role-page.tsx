import type { Role } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { ActionButton } from "../../components/action-button.tsx";
import { Loaded } from "../../components/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { RoleForm } from "./role-form.tsx";
import { rolesQuery, useDeleteRole, useEditRole } from "./roles.ts";

const parent = { to: "/karyawan/peran", label: "Peran" };

export function RolePage() {
  const { id } = useParams();
  const roles = useQuery(rolesQuery);

  return (
    <Loaded query={roles}>
      {(all) => {
        const role = all.find((one) => String(one.id) === id);
        if (!role) {
          return (
            <Page title="Peran tidak ditemukan" parent={parent}>
              <p>Mungkin sudah dihapus, atau alamatnya salah ketik.</p>
            </Page>
          );
        }
        if (role.owner) {
          return (
            <Page title={role.name} parent={parent}>
              <p>
                Peran ini selalu punya semua akses, jadi tidak bisa diubah atau
                dihapus.
              </p>
            </Page>
          );
        }
        return <EditRole role={role} />;
      }}
    </Loaded>
  );
}

function EditRole({ role }: { role: Role }) {
  const edit = useEditRole(role.id);

  return (
    <Page title={role.name} parent={parent}>
      <Section title="Data peran">
        <RoleForm
          role={role}
          submit="Simpan"
          onSubmit={async (input) => {
            await edit.mutateAsync(input);
            return "Perubahan sudah disimpan dan langsung berlaku.";
          }}
        />
      </Section>
      <DeleteSection role={role} />
    </Page>
  );
}

function DeleteSection({ role: { id, employeeCount } }: { role: Role }) {
  const remove = useDeleteRole(id);
  const navigate = useNavigate();

  return (
    <Section title="Hapus peran">
      {employeeCount > 0 ? (
        <p>
          Peran ini dipakai {employeeCount} karyawan, termasuk yang nonaktif.
          Kalau mau menghapusnya, ganti dulu peran mereka di halaman{" "}
          <Link to="/karyawan">Karyawan</Link>.
        </p>
      ) : (
        <>
          <p>Tidak ada karyawan dengan peran ini, jadi aman untuk dihapus.</p>
          <ActionButton
            action={remove}
            onClick={() =>
              remove.mutate(undefined, {
                onSuccess: () => navigate(parent.to, { replace: true }),
              })
            }
          >
            Hapus peran
          </ActionButton>
        </>
      )}
    </Section>
  );
}
