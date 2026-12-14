import type { Reservation, ReservationMessages } from "@cerita-kopi/api";
import { expect, test } from "vitest";
import { chatLink, fillIn, formatPhone, messageFor } from "./messages.ts";

const messages: ReservationMessages = {
  visit: "Sampai {tanggal} jam {jam}, {nama}! Ada {menu} untuk {nama}.",
  delivery: "Kami antar {menu}. Totalnya {total}.",
  onTheWay: "{menu} sedang di jalan!",
  declined: "Maaf {nama}, {tanggal} belum bisa.",
};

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
  menu: "kopi susu",
  total: 0,
  erased: false,
};
const delivery = { ...visit, delivery: true, total: 25_000 };

test("tells customers what they have to know", () => {
  expect(messageFor(visit, messages)).toBe(
    "Sampai Sabtu, 19 Desember 2026 jam 13:00, Rina! Ada kopi susu untuk Rina.",
  );
  expect(messageFor(delivery, messages)).toBe(
    "Kami antar kopi susu. Totalnya Rp\u00a025.000.",
  );
  expect(messageFor({ ...delivery, status: "on_the_way" }, messages)).toBe(
    "kopi susu sedang di jalan!",
  );
  expect(messageFor({ ...visit, status: "declined" }, messages)).toBe(
    "Maaf Rina, Sabtu, 19 Desember 2026 belum bisa.",
  );
});

test("has nothing to say about other statuses", () => {
  for (const status of ["waiting", "done", "no_show", "cancelled"] as const) {
    expect(messageFor({ ...visit, status }, messages), status).toBe("");
  }
});

test("leaves the customer's own words as they are", () => {
  const odd = { ...visit, name: "$& {menu}" };
  expect(fillIn("Halo {nama}, ini {menu}.", odd)).toBe(
    "Halo $& {menu}, ini kopi susu.",
  );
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
