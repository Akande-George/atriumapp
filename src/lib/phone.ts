/** Digits after the country code, for the countries we have campuses in. */
const NATIONAL_LENGTH: Record<string, number> = { "+234": 10, "+44": 10 };

/** Turns 0803..., 234803..., 00234803... and +234803... into the same number. Null when it is not a phone number. */
export function normalisePhone(raw: string, countryCode: string): string | null {
  if (/[^\d\s()+.-]/.test(raw)) return null;
  const typed = raw.replace(/[^\d+]/g, "").replace(/^00/, "+");
  const code = countryCode.slice(1);
  const length = NATIONAL_LENGTH[countryCode];
  let full: string;
  if (typed.startsWith("+")) full = typed;
  else if (typed.startsWith(code) && (length === undefined || typed.length === code.length + length)) full = `+${typed}`;
  else full = `${countryCode}${typed.replace(/^0/, "")}`;
  // +234 0803... is a common way to write it.
  if (full.startsWith(`${countryCode}0`)) full = countryCode + full.slice(countryCode.length + 1);
  if (!/^\+[1-9]\d{7,14}$/.test(full)) return null;
  if (full.startsWith(countryCode) && length !== undefined && full.length !== countryCode.length + length) return null;
  return full;
}

/** Shows a local number the local way, for example 0800 000 0001. Other countries keep their code. */
export function formatPhone(phone: string, countryCode: string): string {
  if (!phone.startsWith(countryCode)) return phone;
  const local = `0${phone.slice(countryCode.length)}`;
  return countryCode === "+44"
    ? local.replace(/^(\d{5})(\d{6})$/, "$1 $2")
    : local.replace(/^(\d{4})(\d{3})(\d+)$/, "$1 $2 $3");
}

/** True when the typed digits appear in the number, however the number was typed. */
export function phoneMatches(phone: string, typed: string): boolean {
  const digits = typed.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length >= 3 && /^[\d\s()+.-]+$/.test(typed) && phone.includes(digits);
}

/** Opens WhatsApp with a message to edit. Keep children's names out of the text, because it becomes part of the link. */
export function whatsappLink(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}
