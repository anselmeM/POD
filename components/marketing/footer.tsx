import Link from "next/link";
import { BRAND } from "@/lib/constants";

// Every footer link must resolve to a real route/anchor — no placeholder
// "#" links (walkthrough W4). Columns without a real destination were
// removed rather than left as dead ends.
const FOOTER_COLUMNS: Array<{ title: string; items: Array<{ label: string; href: string }> }> = [
  {
    title: "Product",
    items: [
      { label: "How It Works", href: "/#how-it-works" },
      { label: "Validation Method", href: "/#validation-method" },
      { label: "Pricing", href: "/pricing" },
      { label: "For Startup Studios", href: "/pricing" },
    ],
  },
  {
    title: "Company",
    items: [
      { label: "About", href: "/" },
      { label: "Contact", href: "mailto:hello@proofofdemand.dev" },
    ],
  },
  {
    title: "Legal",
    items: [
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Service", href: "/terms" },
    ],
  },
];

export function MarketingFooter() {
  return (
    <footer className="border-t border-white/[0.06] relative overflow-hidden">
      <div className="absolute inset-0 grid-pattern opacity-10" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-12">
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2.5 mb-6">
              <div className="relative w-8 h-8">
                <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-blue to-purple opacity-80" />
                <div className="absolute inset-[2px] rounded-[6px] bg-background flex items-center justify-center">
                  <span className="text-blue font-bold text-sm">P</span>
                </div>
              </div>
              <span className="text-lg font-bold">{BRAND.shortName}</span>
            </div>
            <p className="text-sm text-text-secondary max-w-xs leading-relaxed">
              {BRAND.description}
            </p>
          </div>

          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title}>
              <h4 className="text-sm font-semibold mb-5 text-text-primary">{col.title}</h4>
              <ul className="space-y-3">
                {col.items.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href} className="text-sm text-text-secondary hover:text-text-primary transition-colors">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-t border-white/[0.06] mt-16 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p className="text-xs text-text-tertiary">
            &copy; {new Date().getFullYear()} {BRAND.name}. All rights reserved.
          </p>
          <p className="text-xs text-text-tertiary">
            <span className="text-text-secondary">Don&apos;t build first. Prove first.</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
