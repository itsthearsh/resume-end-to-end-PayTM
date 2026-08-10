import { z } from "zod";

/// Parses a rupee string into Int paise using integer arithmetic on the digits.
/// Deliberately never does `Number(rupees) * 100` — 19.99 * 100 is 1998.9999...
/// in float, and rounding that is a coin flip we should not be taking with money.
export const rupeeStringToPaise = z
  .string()
  .trim()
  .regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter an amount like 500 or 500.25")
  .transform((value) => {
    const [rupees, fraction = ""] = value.split(".");
    return Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  });

export const MIN_AMOUNT_PAISE = 100; // ₹1
export const MAX_AMOUNT_PAISE = 10_000_000; // ₹1,00,000

export const amountSchema = rupeeStringToPaise
  .refine((paise) => paise >= MIN_AMOUNT_PAISE, `Minimum is ${MIN_AMOUNT_PAISE / 100} rupee`)
  .refine((paise) => paise <= MAX_AMOUNT_PAISE, `Maximum is ${MAX_AMOUNT_PAISE / 100} rupees`);

/// Paise -> display string. The only place division by 100 is allowed.
export function formatPaise(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(paise / 100);
}
