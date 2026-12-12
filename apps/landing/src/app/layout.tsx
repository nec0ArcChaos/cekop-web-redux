import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cerita Kopi",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
