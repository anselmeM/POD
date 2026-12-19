"use client";

import React from "react";
import { Input } from "@/components/ui/input";

interface AccentColorFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}

/** Paired swatch picker + hex input for a page's accent color. */
export function AccentColorField({
  value,
  onChange,
  label = "Accent Color",
}: AccentColorFieldProps) {
  return (
    <div>
      <label className="text-xs font-semibold text-foreground block mb-1">{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          className="h-9 w-12 rounded-md border border-input bg-card p-1 cursor-pointer"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label} hex value`}
          className="w-32 font-mono text-xs bg-card"
        />
      </div>
    </div>
  );
}
