"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CheckboxProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "onChange" | "value" | "defaultChecked"
  > {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  name?: string;
}

export const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  (
    {
      className,
      checked,
      defaultChecked = false,
      onCheckedChange,
      disabled,
      name,
      id,
      onClick,
      ...props
    },
    ref
  ) => {
    const isControlled = checked !== undefined;
    const [internalChecked, setInternalChecked] = React.useState(defaultChecked);
    const isChecked = isControlled ? checked : internalChecked;

    const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(e);
      if (e.defaultPrevented || disabled) return;
      const next = !isChecked;
      if (!isControlled) {
        setInternalChecked(next);
      }
      onCheckedChange?.(next);
    };

    return (
      <>
        <button
          ref={ref}
          id={id}
          type="button"
          role="checkbox"
          aria-checked={isChecked}
          data-state={isChecked ? "checked" : "unchecked"}
          disabled={disabled}
          onClick={handleToggle}
          className={cn(
            "peer inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out cursor-pointer select-none",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:border-primary",
            "disabled:cursor-not-allowed disabled:opacity-50",
            isChecked
              ? "border-primary bg-primary text-primary-foreground shadow-2xs hover:bg-primary/90"
              : "border-border/90 dark:border-slate-600/90 bg-background/80 dark:bg-slate-900/70 hover:border-primary/70 dark:hover:border-indigo-400/80 hover:bg-muted/40 dark:hover:bg-slate-800/80",
            className
          )}
          {...props}
        >
          <Check
            className={cn(
              "h-3 w-3 stroke-[3] transition-[opacity,transform] duration-150 ease-out",
              isChecked ? "opacity-100 scale-100" : "opacity-0 scale-75"
            )}
          />
        </button>
        {name ? (
          <input
            type="checkbox"
            name={name}
            checked={isChecked}
            onChange={() => {}}
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
          />
        ) : null}
      </>
    );
  }
);

Checkbox.displayName = "Checkbox";
