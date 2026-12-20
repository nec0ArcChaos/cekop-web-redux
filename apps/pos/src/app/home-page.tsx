import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";

export function HomePage() {
  const { name } = useUser();
  usePageTitle("Kasir");
  return (
    <>
      <h1>Halo, {name}</h1>
      <p>Pesanan belum bisa dibuat di sini.</p>
    </>
  );
}
