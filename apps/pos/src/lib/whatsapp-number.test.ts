import { expect, test } from "vitest";
import { whatsAppNumber } from "./whatsapp-number.ts";

// The same numbers as in server/internal/reservations/whatsapp_test.go.

test.each([
  ["0812-3456-7890", "6281234567890"],
  [" 0812 3456 7890 ", "6281234567890"],
  ["+62 812-3456-7890", "6281234567890"],
  ["62812.3456.7890", "6281234567890"],
  ["81234567890", "6281234567890"],
  ["+62 0812 3456 789", "628123456789"],
  ["0811 234 567", "62811234567"],
  ["0895-3512-34567", "62895351234567"],
  ["+65 8123 4567", "6581234567"],
  ["+1 (415) 555-2671", "14155552671"],
  // Copied from WhatsApp, with invisible characters around it.
  ["\u202A+62 812\u20113456\u20117890\u202C", "6281234567890"],
])("takes %j as %s", (written, number) => {
  expect(whatsAppNumber(written)).toBe(number);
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
])("refuses %j", (written) => {
  expect(whatsAppNumber(written)).toBeUndefined();
});
