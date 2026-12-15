import { expect, test } from "vitest";
import { isWhatsAppNumber } from "./whatsapp-number";

// The same numbers as in server/internal/reservations/whatsapp_test.go.

test.each([
  "0812-3456-7890",
  " 0812 3456 7890 ",
  "+62 812-3456-7890",
  "62812.3456.7890",
  "81234567890",
  "+62 0812 3456 789",
  "0811 234 567",
  "0895-3512-34567",
  "+65 8123 4567",
  "+1 (415) 555-2671",
  // Copied from WhatsApp, with invisible characters around it.
  "\u202A+62 812\u20113456\u20117890\u202C",
])("takes %j", (number) => {
  expect(isWhatsAppNumber(number)).toBe(true);
});

test.each([
  "",
  "0812",
  "0812-3456-789012",
  "0812-3456-7890 / 0813-1111-2222",
  "021-555-1234",
  "0812-3456-789o",
  "rina@example.com",
  "-",
  "+0812 3456 7890",
])("refuses %j", (number) => {
  expect(isWhatsAppNumber(number)).toBe(false);
});
