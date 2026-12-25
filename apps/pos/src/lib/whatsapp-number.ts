const indonesianMobile = /^628\d{8,11}$/;
const anyNumber = /^[1-9]\d{7,14}$/;

/**
 * A WhatsApp number as a chat needs it: only digits, starting with the country
 * code. Numbers without one are Indonesian. Gives nothing if it cannot be a
 * number. The rules are those of cleanWhatsApp in
 * server/internal/reservations/whatsapp.go, so that a number that works for a
 * reservation works here too.
 */
export function whatsAppNumber(written: string): string | undefined {
  const number = written.trim();
  if (number === "" || /[\p{L}@]/u.test(number)) return undefined;

  // Numbers copied from WhatsApp have invisible characters around them, so
  // everything else is simply left out.
  let digits = number.replace(/\D/g, "");
  if (!number.includes("+")) {
    if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
    else if (digits.startsWith("8")) digits = `62${digits}`;
  }
  // Some people write +62 0812, with a zero too many.
  if (digits.startsWith("620")) digits = `62${digits.slice(3)}`;

  const rule = digits.startsWith("62") ? indonesianMobile : anyNumber;
  return rule.test(digits) ? digits : undefined;
}
