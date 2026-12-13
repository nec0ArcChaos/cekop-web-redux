import { Page } from "../../components/page.tsx";
import { useUser } from "../auth/session.ts";
import { useToday } from "./use-today.ts";

export function HomePage() {
  const user = useUser();
  const today = useToday();

  return (
    <Page title="Hari ini" intro={today}>
      <p>
        Halo, {user.name}. Reservasi, stok, dan penjualan hari ini akan tampil
        di sini.
      </p>
    </Page>
  );
}
