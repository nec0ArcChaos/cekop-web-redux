import { ButtonLink } from "../../components/button.tsx";
import { Page, Section } from "../../components/page.tsx";
import { EmployeeForm } from "./employee-form.tsx";
import { useAddEmployee } from "./employees.ts";
import { LoginDetails } from "./login-details.tsx";

const parent = { to: "/karyawan", label: "Karyawan" };

export function AddEmployeePage() {
  const add = useAddEmployee();

  if (add.data) {
    return (
      <Page title={`${add.data.name} sudah ditambahkan`} parent={parent}>
        <Section title="Untuk masuk pertama kali">
          <LoginDetails login={add.data} />
        </Section>
        <div>
          <ButtonLink to={parent.to}>Selesai</ButtonLink>
        </div>
      </Page>
    );
  }
  return (
    <Page title="Tambah karyawan" parent={parent}>
      <Section title="Data karyawan">
        <EmployeeForm
          submit="Tambah karyawan"
          onSubmit={async (input) => {
            await add.mutateAsync(input);
          }}
        />
      </Section>
    </Page>
  );
}
