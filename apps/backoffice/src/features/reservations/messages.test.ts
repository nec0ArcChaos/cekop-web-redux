import type { Reservation } from "@cerita-kopi/api";
import { expect, test } from "vitest";
import { chatLink, formatPhone, messageFor } from "./messages.ts";

const visit: Reservation = {
  id: 7,
  version: 2,
  status: "confirmed",
  next: [],
  editable: true,
  date: "2026-12-19",
  time: "13:00",
  name: "Rina",
  delivery: false,
  whatsapp: "6281234567890",
  address: "",
  story: "Capek kuliah.",
  menu: "kopi susu gula aren",
  total: 0,
  erased: false,
};
const delivery = { ...visit, delivery: true, total: 25_000 };

test("tells customers what they have to know", () => {
  expect(messageFor(visit)).toBe(
    "Halo Rina, sesi curhatmu di Cerita Kopi sudah dikonfirmasi: Sabtu, 19 Desember 2026, jam 13:00 WIB. Kami siapkan kopi susu gula aren untukmu. Sampai ketemu!",
  );
  expect(messageFor(delivery)).toBe(
    "Halo Rina, pesananmu di Cerita Kopi sudah dikonfirmasi: Sabtu, 19 Desember 2026, jam 13:00 WIB. Kami siapkan kopi susu gula aren dan antar ke alamatmu. Totalnya Rp 25.000. Terima kasih sudah bercerita!",
  );
  expect(messageFor({ ...delivery, total: 0 })).not.toContain("Totalnya");
  expect(messageFor({ ...delivery, status: "on_the_way" })).toBe(
    "Halo Rina, pesananmu dari Cerita Kopi sedang di jalan. Selamat menikmati!",
  );
  expect(messageFor({ ...visit, status: "declined" })).toContain(
    "belum bisa menerima reservasimu untuk Sabtu, 19 Desember 2026, jam 13:00 WIB",
  );
});

test("has nothing to say about other statuses", () => {
  for (const status of ["waiting", "done", "no_show", "cancelled"] as const) {
    expect(messageFor({ ...visit, status }), status).toBeUndefined();
  }
});

test("links to a chat, with every character of the message", () => {
  expect(chatLink("6281234567890")).toBe("https://wa.me/6281234567890");
  const message = "50% & gratis? Ya!\n#1";
  const link = new URL(chatLink("6281234567890", message));
  expect(link.pathname).toBe("/6281234567890");
  expect(link.searchParams.get("text")).toBe(message);
});

test("writes numbers the way people read them", () => {
  expect(formatPhone("6281234567890")).toBe("+62 812-3456-7890");
  expect(formatPhone("62812345678")).toBe("+62 812-3456-78");
  expect(formatPhone("6591234567")).toBe("+6591234567");
  expect(formatPhone("")).toBe("");
});
