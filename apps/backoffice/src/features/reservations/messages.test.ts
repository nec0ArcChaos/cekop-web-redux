import type { Reservation, ReservationMessages } from "@cerita-kopi/api";
import { expect, test } from "vitest";
import { chatLink, fillIn, formatPhone, messageFor } from "./messages.ts";

const messages: ReservationMessages = {
  confirmed:
    "Halo {nama} ({nomor})!\nAlamat: {alamat}\nCerita: {cerita}\nJadwal: {tanggal}, jam {jam} WIB. Ada {menu} untuk {nama}, {harga}.",
  onTheWay: "{menu} sedang di jalan!",
  declined: "Maaf {nama}, belum bisa.",
};

const confirmed: Reservation = {
  id: 7,
  version: 2,
  status: "confirmed",
  next: [],
  editable: true,
  date: "2026-12-25",
  time: "23:00",
  end: "02:00",
  name: "Rina",
  whatsapp: "6281234567890",
  address: "Jl. Kenanga 5",
  story: "Capek kuliah.",
  items: [{ code: "M-0001", name: "kopi susu", price: 25_000 }],
  menu: "kopi susu",
  menuPrice: 25_000,
  fee: 50_000,
  price: 75_000,
  payable: true,
  erased: false,
};

test("tells customers what they have to know", () => {
  expect(messageFor(confirmed, messages)).toBe(
    "Halo Rina (+62 812-3456-7890)!\nAlamat: Jl. Kenanga 5\nCerita: Capek kuliah.\nJadwal: Jumat, 25 Desember 2026, jam 23.00–02.00 WIB. Ada kopi susu untuk Rina, Rp\u00a075.000.",
  );
  expect(messageFor({ ...confirmed, status: "on_the_way" }, messages)).toBe(
    "kopi susu sedang di jalan!",
  );
  expect(messageFor({ ...confirmed, status: "declined" }, messages)).toBe(
    "Maaf Rina, belum bisa.",
  );
});

test("has nothing to say about other statuses", () => {
  for (const status of ["waiting", "done", "no_show", "cancelled"] as const) {
    expect(messageFor({ ...confirmed, status }, messages), status).toBe("");
  }
});

test("leaves the customer's own words as they are", () => {
  const odd = { ...confirmed, name: "$& {menu}", story: "{alamat}?" };
  expect(fillIn("Halo {nama}, ini {menu}. {cerita}", odd)).toBe(
    "Halo $& {menu}, ini kopi susu. {alamat}?",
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
