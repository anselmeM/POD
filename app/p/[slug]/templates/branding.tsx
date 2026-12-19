"use client";

import { motion } from "framer-motion";
import { accentBadgeStyle, fadeIn } from "./shared";

interface BrandMarkProps {
  name?: string;
  /** Extra classes appended to the shared brand typography. */
  className?: string;
}

/** Client brand label shown above the hero copy when configured. */
export function BrandMark({ name, className = "" }: BrandMarkProps) {
  if (!name) return null;
  return (
    <motion.div
      variants={fadeIn}
      className={`mb-8 text-sm font-semibold tracking-[0.2em] uppercase ${className}`}
    >
      {name}
    </motion.div>
  );
}

interface AccentBadgeProps {
  label: string;
  color: string;
  className?: string;
}

/** Positioning pill tinted with the page's accent color. */
export function AccentBadge({ label, color, className = "" }: AccentBadgeProps) {
  return (
    <span
      className={`inline-block px-4 py-1.5 rounded-full text-sm font-medium border ${className}`}
      style={accentBadgeStyle(color)}
    >
      {label}
    </span>
  );
}
