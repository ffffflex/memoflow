"use client";

import { ChevronIcon } from "@/components/Icons";
import type { AccentTone } from "@/components/PrimaryActionCard";

export default function ActionButton({
  label,
  onClick,
  tone = "slate",
  dark = false,
  icon,
  chevron = true,
  fullOnMobile = false,
  variant = "secondary",
}: {
  label: string;
  onClick: () => void;
  tone?: AccentTone;
  dark?: boolean;
  icon?: React.ReactNode;
  chevron?: boolean;
  fullOnMobile?: boolean;
  variant?: "primary" | "secondary" | "subtle";
}) {
  void tone;
  void dark;
  const variantClass =
    variant === "primary"
      ? "accent-bg accent-border"
      : variant === "subtle"
        ? "accent-border accent-text accent-hover bg-transparent"
        : "accent-text accent-hover border-transparent";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 flow-press border px-3 py-2 text-sm font-medium ${fullOnMobile ? "w-full sm:w-auto" : ""} ${variantClass}`}
    >
      {icon && (
        <span aria-hidden="true" className="text-base">
          {icon}
        </span>
      )}
      <span>{label}</span>
      {chevron && (
        <span
          aria-hidden="true"
          className="-mr-1 ml-auto transition-transform duration-200 group-hover:translate-x-0.5"
        >
          <ChevronIcon />
        </span>
      )}
    </button>
  );
}
