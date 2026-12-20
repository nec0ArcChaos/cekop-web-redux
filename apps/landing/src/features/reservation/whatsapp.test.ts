import { expect, test } from "vitest";
import { site } from "@/config/site";
import type { Reservation } from "./types";
import { reservationMessage, whatsappLink } from "./whatsapp";

const reservation: Reservation = {
  name: "Rina",
  whatsapp: "0812-3456-7890",
  address: "Jl. Kenanga 5, Bandung",
  story: "Lagi capek kuliah.",
};

test("writes the reservation as a readable message", () => {
  expect(reservationMessage(reservation)).toBe(
    [
      "Halo Cerita Kopi, saya mau reservasi sesi curhat.",
      "",
      "Nama: Rina",
      "Nomor WhatsApp: 0812-3456-7890",
      "Alamat: Jl. Kenanga 5, Bandung",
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
    story: "50% sedih + 50% lega?\nBingung 😅",
  };
  const link = new URL(whatsappLink(withSymbols));
  expect(link.origin + link.pathname).toBe(`https://wa.me/${site.whatsapp}`);
  expect(link.searchParams.get("text")).toBe(reservationMessage(withSymbols));
});
