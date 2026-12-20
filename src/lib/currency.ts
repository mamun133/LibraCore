"use client";

import { useState, useEffect, useCallback } from "react";
import {
  SUPPORTED_CURRENCIES,
  DEFAULT_DAILY_FINE_USD,
  getCurrencyConfig,
  formatCurrency,
  type CurrencyCode,
  type CurrencyConfig,
} from "@/lib/currency-config";

export {
  SUPPORTED_CURRENCIES,
  DEFAULT_DAILY_FINE_USD as DAILY_FINE_USD,
  getCurrencyConfig,
  formatCurrency,
  type CurrencyCode,
  type CurrencyConfig,
};

const CURRENCY_STORAGE_KEY = "libracore_currency_pref";
const CURRENCY_EVENT = "libracore-currency-changed";

export function getStoredCurrency(): CurrencyCode {
  if (typeof window === "undefined") return "USD";
  try {
    const val = localStorage.getItem(CURRENCY_STORAGE_KEY) as CurrencyCode | null;
    if (val && SUPPORTED_CURRENCIES.some((c) => c.code === val)) {
      return val;
    }
  } catch {}
  return "USD";
}

export function setStoredCurrency(code: CurrencyCode): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CURRENCY_STORAGE_KEY, code);
    window.dispatchEvent(new CustomEvent(CURRENCY_EVENT, { detail: code }));
  } catch {}
}

/** Reactive hook for universal currency display across all screens */
export function useCurrency() {
  const [currency, setCurrencyState] = useState<CurrencyCode>("USD");

  useEffect(() => {
    setCurrencyState(getStoredCurrency());

    const handleChange = (e: Event) => {
      const custom = e as CustomEvent<CurrencyCode>;
      if (custom.detail) {
        setCurrencyState(custom.detail);
      } else {
        setCurrencyState(getStoredCurrency());
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === CURRENCY_STORAGE_KEY) {
        setCurrencyState(getStoredCurrency());
      }
    };

    window.addEventListener(CURRENCY_EVENT, handleChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(CURRENCY_EVENT, handleChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const setCurrency = useCallback((code: CurrencyCode) => {
    setCurrencyState(code);
    setStoredCurrency(code);
  }, []);

  const format = useCallback(
    (usdAmount: number) => formatCurrency(usdAmount, currency),
    [currency]
  );

  const dailyFineLabel = formatCurrency(DEFAULT_DAILY_FINE_USD, currency);

  return {
    currency,
    config: getCurrencyConfig(currency),
    setCurrency,
    format,
    dailyFineLabel,
  };
}
