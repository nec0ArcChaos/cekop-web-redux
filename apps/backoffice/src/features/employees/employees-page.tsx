import type { Employee } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { Link } from "react-router";
import { ButtonLink } from "../../components/button.tsx";
import { Loaded } from "../../components/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { useUser } from "../auth/session.ts";
import { employeesQuery } from "./employees.ts";
import styles from "./employees-page.module.css";

export function EmployeesPage() {
  const employees = useQuery(employeesQuery);

  return (
    <Page
      title="Karyawan"
      action={
        <ButtonLink to="/karyawan/baru">
          <Plus size={20} aria-hidden="true" />
          Tambah
        </ButtonLink>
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
    <ul className={styles.list}>
      {employees.map(
        ({ id, name, username, role, active, passwordTemporary }) => (
          <li key={id}>
            <Link className={styles.employee} to={`/karyawan/${id}`}>
              <div>
                <p className={styles.name}>
                  {name}
                  {id === user.id && " (kamu)"}
                </p>
                <p className={styles.note}>{username}</p>
                {active && passwordTemporary && (
                  <p className={styles.note}>Belum memilih password sendiri</p>
                )}
              </div>
              <p>{role.name}</p>
              <ChevronRight size={20} aria-hidden="true" />
            </Link>
          </li>
        ),
      )}
    </ul>
  );
}
