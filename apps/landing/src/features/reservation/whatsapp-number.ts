const indonesianMobile = /^628\d{8,11}$/;
const anyNumber = /^[1-9]\d{7,14}$/;

/**
 * Whether the server takes this as someone's WhatsApp number. The rules are
 * those of cleanWhatsApp in server/internal/reservations/whatsapp.go. Checking
 * them here too keeps a typo from using up one of the few requests that a
 * visitor may send.
 */
export function isWhatsAppNumber(written: string): boolean {
  const number = written.trim();
  if (number === "" || /[\p{L}@]/u.test(number)) return false;

  // Numbers copied from WhatsApp have invisible characters around them, so
  // everything else is simply left out.
  let digits = number.replace(/\D/g, "");
  if (!number.includes("+")) {
    if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
    else if (digits.startsWith("8")) digits = `62${digits}`;
  }
  // Some people write +62 0812, with a zero too many.
  if (digits.startsWith("620")) digits = `62${digits.slice(3)}`;

  return digits.startsWith("62")
    ? indonesianMobile.test(digits)
    : anyNumber.test(digits);
}
