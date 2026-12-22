import type { ReservationItem } from "@cerita-kopi/api";

/** "Latte, Dingin + Roti bakar", as the server says it. */
export const menuOf = (items: ReservationItem[]) =>
  items.map(({ name }) => name).join(" + ");

export const totalOf = (items: ReservationItem[]) =>
  items.reduce((total, { price }) => total + price, 0);

// The form keeps the chosen codes in one field. Codes have no spaces.
export const joinCodes = (items: ReservationItem[]) =>
  items.map(({ code }) => code).join(" ");

export const splitCodes = (codes: string) =>
  codes.split(" ").filter((code) => code !== "");
