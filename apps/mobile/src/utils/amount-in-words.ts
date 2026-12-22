const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function words(value: number): string {
  const join = (size: number, name: string) =>
    [words(Math.floor(value / size)), name, words(value % size)].filter(Boolean).join(' ');
  if (value < 20) return ONES[value];
  if (value < 100) return [TENS[Math.floor(value / 10)], ONES[value % 10]].filter(Boolean).join(' ');
  if (value < 1_000) return join(100, 'Hundred');
  if (value < 1_00_000) return join(1_000, 'Thousand');
  if (value < 1_00_00_000) return join(1_00_000, 'Lakh');
  return join(1_00_00_000, 'Crore');
}

/** "1250.50" → "Rupees One Thousand Two Hundred Fifty and Fifty Paise Only" (Indian grouping). */
export function rupeesInWords(amount: string): string | null {
  const paise = Math.round(Number(amount) * 100);
  if (!Number.isSafeInteger(paise) || paise < 0) return null;
  const rupees = words(Math.floor(paise / 100)) || 'Zero';
  const rest = words(paise % 100);
  return `Rupees ${rupees}${rest ? ` and ${rest} Paise` : ''} Only`;
}
