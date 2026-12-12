import type { Metadata } from "next";
import Link from "next/link";
import button from "@/components/button.module.css";
import { SiteHeader } from "@/components/site-header";
import styles from "./not-found.module.css";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className={`container ${styles.page}`}>
        <h1>Halaman ini tidak ada</h1>
        <p>Mungkin alamatnya salah ketik atau halamannya sudah dipindah.</p>
        <Link className={button.primary} href="/">
          Ke halaman utama
        </Link>
      </main>
    </>
  );
}
