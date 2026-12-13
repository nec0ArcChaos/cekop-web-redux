import type { Employee } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ButtonLink } from "../../components/button.tsx";
import { LinkList, LinkRow } from "../../components/link-list.tsx";
import { Loaded } from "../../components/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { useUser } from "../auth/session.ts";
import { employeesQuery } from "./employees.ts";
import styles from "./employees-page.module.css";

export function EmployeesPage() {
  const user = useUser();
  const employees = useQuery(employeesQuery);

  return (
    <Page
      title="Karyawan"
      actions={
        <>
          {user.owner && (
            <ButtonLink look="secondary" to="/karyawan/peran">
              Atur peran
            </ButtonLink>
          )}
          <ButtonLink to="/karyawan/baru">
            <Plus size={20} aria-hidden="true" />
            Tambah
          </ButtonLink>
        </>
      }
    >
      <Loaded query={employees}>
        {(all) => {
          const inactive = all.filter(({ active }) => !active);
          return (
            <>
              <EmployeeList employees={all.filter(({ active }) => active)} />
              {inactive.length > 0 && (
                <section className={styles.inactive}>
                  <h2>Nonaktif</h2>
                  <EmployeeList employees={inactive} />
                </section>
              )}
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}

function EmployeeList({ employees }: { employees: Employee[] }) {
  const user = useUser();

  return (
    <LinkList>
      {employees.map(
        ({ id, name, username, role, active, passwordTemporary }) => (
          <LinkRow
            key={id}
            to={`/karyawan/${id}`}
            title={id === user.id ? `${name} (kamu)` : name}
            value={role}
          >
            <p>{username}</p>
            {active && passwordTemporary && (
              <p>Belum memilih password sendiri</p>
            )}
          </LinkRow>
        ),
      )}
    </LinkList>
  );
}
