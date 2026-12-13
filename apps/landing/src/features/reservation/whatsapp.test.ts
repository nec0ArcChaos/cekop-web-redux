import { expect, test } from "vitest";
import { site } from "@/config/site";
import { reservationMessage, whatsappLink } from "./whatsapp";

const reservation = {
  date: "2026-12-19",
  time: "13:00",
  name: "Rina",
  mood: "Lagi capek kuliah.",
};

test("writes the reservation as a readable message", () => {
  expect(reservationMessage(reservation)).toBe(
    [
      "Halo Cerita Kopi, saya mau reservasi sesi curhat.",
      "",
      "Nama: Rina",
      "Tanggal: Sabtu, 19 Desember 2026",
      "Jam: 13:00 WIB",
      "",
      "Perasaan saya hari ini:",
      "Lagi capek kuliah.",
    ].join("\n"),
  );
});

test("the café's number is in the format WhatsApp links need", () => {
  expect(site.whatsapp).toMatch(/^62[1-9]\d{7,12}$/);
});

test("keeps special characters intact in the link", () => {
  const withSymbols = {
    ...reservation,
    name: "A & B #1",
    mood: "50% sedih + 50% lega?\nBingung 😅",
  };
  const link = new URL(whatsappLink(withSymbols));
  expect(link.origin + link.pathname).toBe(`https://wa.me/${site.whatsapp}`);
  expect(link.searchParams.get("text")).toBe(reservationMessage(withSymbols));
});
