"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { useLanguage, toBanglaDigits, fromBanglaDigits } from "@/lib/i18n";

export interface LocalizedNumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange" | "min" | "max"
  > {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  fallback?: number;
}

export function LocalizedNumberInput({
  value,
  onValueChange,
  min,
  max,
  allowDecimal = false,
  fallback = 0,
  onFocus,
  onBlur,
  ...props
}: LocalizedNumberInputProps) {
  const { locale } = useLanguage();
  const formatForLocale = React.useCallback(
    (num: number) => (locale === "bn" ? toBanglaDigits(num) : String(num)),
    [locale]
  );

  const [focused, setFocused] = React.useState(false);
  const [draft, setDraft] = React.useState(() => formatForLocale(value));

  React.useEffect(() => {
    if (!focused) {
      setDraft(formatForLocale(value));
    }
  }, [value, locale, focused, formatForLocale]);

  const clamp = (num: number) => {
    let next = allowDecimal ? num : Math.round(num);
    if (min !== undefined && next < min) next = min;
    if (max !== undefined && next > max) next = max;
    return next;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow empty string so Backspace can clear the field completely
    if (raw === "") {
      setDraft("");
      return;
    }

    // Keep only Bengali/ASCII digits (and at most one dot for decimals)
    const ascii = fromBanglaDigits(raw);
    let sanitized = allowDecimal
      ? ascii.replace(/[^0-9.]/g, "")
      : ascii.replace(/[^0-9]/g, "");

    if (allowDecimal) {
      const firstDot = sanitized.indexOf(".");
      if (firstDot !== -1) {
        sanitized =
          sanitized.slice(0, firstDot + 1) +
          sanitized.slice(firstDot + 1).replace(/\./g, "");
      }
    }

    setDraft(locale === "bn" ? toBanglaDigits(sanitized) : sanitized);

    if (sanitized !== "" && sanitized !== ".") {
      const parsed = Number(sanitized);
      if (Number.isFinite(parsed)) {
        onValueChange(parsed);
      }
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    const ascii = fromBanglaDigits(draft).trim();
    const parsed = ascii === "" || ascii === "." ? NaN : Number(ascii);
    const finalVal = clamp(Number.isFinite(parsed) ? parsed : fallback);
    onValueChange(finalVal);
    setDraft(formatForLocale(finalVal));
    onBlur?.(e);
  };

  return (
    <Input
      type="text"
      inputMode={allowDecimal ? "decimal" : "numeric"}
      value={draft}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      {...props}
    />
  );
}
