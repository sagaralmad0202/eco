/**
 * Who sells the goods, printed on invoices. Only real details go here: a line is
 * left off the invoice until its value is set. In VITE_SELLER_ADDRESS, "|" starts
 * a new line. Keep in step with SELLER in apps/mobile/src/constants/brand.ts.
 *
 * Set the values in Netlify, or in apps/web/.env.local on your own computer, and
 * never in apps/web/.env: that file is in Git, and the repository is public.
 */
export const SELLER = {
  name: import.meta.env.VITE_SELLER_NAME || "eco",
  address: (import.meta.env.VITE_SELLER_ADDRESS || "").split("|").map((line) => line.trim()).filter(Boolean),
  gstin: import.meta.env.VITE_SELLER_GSTIN || "",
  pan: import.meta.env.VITE_SELLER_PAN || "",
};
