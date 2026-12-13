import { Link } from "react-router";
import { Page } from "../components/page.tsx";

export function NotFoundPage() {
  return (
    <Page title="Halaman tidak ditemukan">
      <p>
        Alamatnya mungkin salah ketik. <Link to="/">Kembali ke Hari ini</Link>
      </p>
    </Page>
  );
}
