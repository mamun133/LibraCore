export type CurrencyCode = "USD" | "BDT" | "EUR" | "GBP" | "INR" | "CAD" | "AUD";

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  rateFromUsd: number;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: "USD", symbol: "$", name: "US Dollar", rateFromUsd: 1 },
  { code: "BDT", symbol: "৳", name: "Bangladeshi Taka", rateFromUsd: 120 },
  { code: "EUR", symbol: "€", name: "Euro", rateFromUsd: 0.92 },
  { code: "GBP", symbol: "£", name: "British Pound", rateFromUsd: 0.79 },
  { code: "INR", symbol: "₹", name: "Indian Rupee", rateFromUsd: 84 },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar", rateFromUsd: 1.38 },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", rateFromUsd: 1.54 },
];

export const DEFAULT_DAILY_FINE_USD = 0.5;

export function getCurrencyConfig(code: string): CurrencyConfig {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) || SUPPORTED_CURRENCIES[0];
}

/** Convert a USD base amount into the selected display currency */
export function formatCurrency(usdAmount: number, code: string = "USD"): string {
  const cfg = getCurrencyConfig(code);
  const converted = (Number(usdAmount) || 0) * cfg.rateFromUsd;
  const decimals = code === "BDT" || code === "INR" ? (converted % 1 === 0 ? 0 : 2) : 2;
  return `${cfg.symbol}${converted.toFixed(decimals)}`;
}
