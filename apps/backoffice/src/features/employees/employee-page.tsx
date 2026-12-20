import type { Employee } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { Details } from "../../components/details.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { EmployeeForm } from "./employee-form.tsx";
import {
  employeesQuery,
  useEditEmployee,
  useResetPassword,
  useSetActive,
} from "./employees.ts";
import { LoginDetails } from "./login-details.tsx";

const parent = { to: "/karyawan", label: "Karyawan" };

export function EmployeePage() {
  const { id } = useParams();
  const employees = useQuery(employeesQuery);

  return (
    <Loaded query={employees}>
      {(all) => {
        const employee = all.find((one) => String(one.id) === id);
        if (!employee) {
          return (
            <Page title="Karyawan tidak ditemukan" parent={parent}>
              <p>Alamatnya mungkin salah ketik.</p>
            </Page>
          );
        }
        return (
          <Page
            title={employee.name}
            intro={employee.active ? "" : "Nonaktif, jadi tidak bisa masuk."}
            parent={parent}
          >
            {employee.editable ? (
              <EditEmployee employee={employee} />
            ) : (
              <ShowEmployee employee={employee} />
            )}
          </Page>
        );
      }}
    </Loaded>
  );
}

/** For employees who may do more than the user. */
function ShowEmployee({ employee }: { employee: Employee }) {
  const { name, username, role } = employee;

  return (
    <Section title="Data karyawan">
      <Details items={{ Nama: name, Username: username, Peran: role }} />
      <p>
        {role} punya akses yang tidak kamu punya, jadi kamu tidak bisa mengubah
        akun ini.
      </p>
    </Section>
  );
}

function EditEmployee({ employee }: { employee: Employee }) {
  const user = useUser();
  const edit = useEditEmployee(employee.id);
  const isUser = employee.id === user.id;

  return (
    <>
      <Section title="Data karyawan">
        <EmployeeForm
          employee={employee}
          submit="Simpan"
          onSubmit={async (input) => {
            await edit.mutateAsync(input);
            return "Perubahan sudah disimpan.";
          }}
        />
      </Section>
      {!isUser && employee.active && <PasswordSection employee={employee} />}
      {!isUser && <ActiveSection employee={employee} />}
    </>
  );
}

function PasswordSection({ employee: { id, name } }: { employee: Employee }) {
  const reset = useResetPassword(id);

  return (
    <Section title="Password">
      {reset.data ? (
        <LoginDetails login={reset.data} />
      ) : (
        <>
          <p>
            Kalau {name} lupa password, buat password sementara. Password yang
            lama tidak berlaku lagi, dan {name} keluar dari semua perangkat.
          </p>
          <ActionButton action={reset} onClick={() => reset.mutate()}>
            Buat password sementara
          </ActionButton>
        </>
      )}
    </Section>
  );
}

function ActiveSection({ employee }: { employee: Employee }) {
  const { id, name, active } = employee;
  const setActive = useSetActive(id);

  return (
    <Section title={active ? "Sudah berhenti?" : "Kembali bekerja?"}>
      {setActive.isSuccess && (
        <Notice kind="success">
          {name} {active ? "sudah aktif lagi." : "sudah nonaktif."}
        </Notice>
      )}
      <p>
        {active
          ? `Nonaktifkan akunnya. ${name} langsung keluar dari semua perangkat dan tidak bisa masuk lagi. Riwayatnya tetap tersimpan.`
          : `Aktifkan lagi akunnya. ${name} bisa masuk dengan password yang lama.`}
      </p>
      <ActionButton
        action={setActive}
        onClick={() => setActive.mutate(!active)}
      >
        {active ? "Nonaktifkan" : "Aktifkan lagi"}
      </ActionButton>
    </Section>
  );
}
