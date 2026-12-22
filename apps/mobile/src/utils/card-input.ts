/**
 * Checks and formatting for the card form. Pure functions: nothing here keeps, logs or sends
 * what was typed.
 */

export type CardBrand = 'Visa' | 'Mastercard' | 'RuPay' | 'American Express' | 'Diners Club' | 'Maestro';

export type CardForm = {
  name: string;
  /** Digits, with the display spaces. */
  number: string;
  /** "MM" and "YY". */
  month: string;
  year: string;
  cvv: string;
};

export type CardField = keyof CardForm;

export const EMPTY_CARD: CardForm = { name: '', number: '', month: '', year: '', cvv: '' };

export const digitsOf = (value: string) => value.replace(/\D/g, '');

/** The network, from the first digits. Null until enough has been typed to tell. */
export function cardBrand(number: string): CardBrand | null {
  const d = digitsOf(number);
  if (/^4/.test(d)) return 'Visa';
  if (/^3[47]/.test(d)) return 'American Express';
  if (/^3(0[0-5]|[689])/.test(d)) return 'Diners Club';
  // RuPay before Maestro: they share the 5 and 6 ranges.
  if (/^(508[5-9]|60(80|81|82|83|84|85)|65[2-3]|81[7-9]|82|353|356)/.test(d)) return 'RuPay';
  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(d)) return 'Mastercard';
  if (/^(50|5[6-9]|6)/.test(d)) return 'Maestro';
  return null;
}

/** Longest number this network issues (Maestro and unknown ones go up to 19). */
function maxDigits(brand: CardBrand | null) {
  if (brand === 'American Express') return 15;
  if (brand === 'Diners Club') return 14;
  if (brand === 'Mastercard' || brand === 'RuPay') return 16;
  return 19;
}

export const cvvLength = (number: string) => (cardBrand(number) === 'American Express' ? 4 : 3);

/** "4100 2800 0000 1007"; Amex and Diners group as 4-6-5 and 4-6-4, as printed on the card. */
export function formatCardNumber(value: string) {
  const brand = cardBrand(value);
  const d = digitsOf(value).slice(0, maxDigits(brand));
  const groups =
    brand === 'American Express' || brand === 'Diners Club'
      ? [d.slice(0, 4), d.slice(4, 10), d.slice(10)]
      : d.match(/.{1,4}/g) ?? [];
  return groups.filter(Boolean).join(' ');
}

/** The check digit every card number carries; catches a mistyped or swapped digit. */
export function passesLuhn(number: string) {
  const d = digitsOf(number);
  let sum = 0;
  for (let i = 0; i < d.length; i += 1) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return d.length > 0 && sum % 10 === 0;
}

/** "2030" (as autofill gives it) or "30" → "30". */
export const formatYear = (value: string) => {
  const d = digitsOf(value);
  return d.length === 4 ? d.slice(2) : d.slice(0, 2);
};

/** What is wrong with each field; an empty object means the card can be sent to Razorpay. */
export function cardErrors(form: CardForm, now = new Date()): Partial<Record<CardField, string>> {
  const errors: Partial<Record<CardField, string>> = {};
  const number = digitsOf(form.number);
  const month = Number(form.month);

  if (form.name.trim().length < 2) errors.name = 'Enter the name on the card';
  else if (/\d/.test(form.name)) errors.name = 'The name can’t contain numbers';

  const brand = cardBrand(number);
  const exact = brand === 'American Express' || brand === 'Diners Club' || brand === 'Mastercard' || brand === 'RuPay';
  if (!number) errors.number = 'Enter the card number';
  else if (number.length < (exact ? maxDigits(brand) : 12) || !passesLuhn(number)) errors.number = 'Check the card number';

  if (!/^\d{1,2}$/.test(form.month) || month < 1 || month > 12) errors.month = 'Enter 01 to 12';
  if (!/^\d{2}$/.test(form.year)) errors.year = 'Enter 2 digits, like 30';
  else {
    const thisYear = now.getFullYear();
    const year = 2000 + Number(form.year);
    if (year < thisYear || (!errors.month && year === thisYear && month < now.getMonth() + 1)) errors.year = 'This card has expired';
    else if (year > thisYear + 30) errors.year = 'Check the year';
  }

  if (form.cvv.length !== cvvLength(number)) errors.cvv = `Enter the ${cvvLength(number)}-digit CVV`;
  return errors;
}
