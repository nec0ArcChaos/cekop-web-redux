import { expect, test } from "vitest";
import { site } from "@/config/site";
import { reservationMessage, whatsappLink } from "./whatsapp";

const reservation = {
  date: "2026-12-19",
  time: "13:00",
  name: "Rina",
  note: "",
};

test("writes the reservation as a readable message", () => {
  expect(reservationMessage(reservation)).toBe(
    [
      "Halo Cerita Kopi, saya mau reservasi.",
      "",
      "Nama: Rina",
      "Tanggal: Sabtu, 19 Desember 2026",
      "Jam: 13:00 WIB",
    ].join("\n"),
  );
});

test("adds the note only when there is one", () => {
  const message = reservationMessage({ ...reservation, note: "Lagi capek" });
  expect(message.endsWith("\nCatatan: Lagi capek")).toBe(true);
});

test("the café's number is in the format WhatsApp links need", () => {
  expect(site.whatsapp).toMatch(/^62[1-9]\d{7,12}$/);
});

test("keeps special characters intact in the link", () => {
  const withSymbols = { ...reservation, name: "A & B #1", note: "50% + 1?" };
  const link = new URL(whatsappLink(withSymbols));
  expect(link.origin + link.pathname).toBe(`https://wa.me/${site.whatsapp}`);
  expect(link.searchParams.get("text")).toBe(reservationMessage(withSymbols));
});
