"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { MarketingNav } from "@/components/marketing/nav";
import { MarketingFooter } from "@/components/marketing/footer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useRouter } from "next/navigation";
import { PRICING_TIERS } from "@/lib/constants";
import { isInternalMode } from "@/lib/internal-mode";

export default function PricingPage() {
  const router = useRouter();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    // Internal deployment has no public plans — send visitors back to the
    // internal landing instead of showing SaaS pricing.
    if (isInternalMode()) router.replace("/");
  }, [router]);

  const checkout = async (tier: (typeof PRICING_TIERS)[number]) => {
    const plan = tier.planKey;
    setLoadingPlan(plan);
    setCheckoutError(null);
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) { router.push("/sign-up"); return; }
      if (json.url) { window.location.assign(json.url); return; }
      setCheckoutError("Checkout couldn't start just now. Please sign in and try again, or contact us.");
    } catch {
      setCheckoutError("Checkout couldn't start just now. Please check your connection and try again.");
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <>
      <MarketingNav />
      <main className="pt-32 pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <motion.h1
              className="text-4xl sm:text-5xl font-bold tracking-tight mb-4"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              Validate smarter, not harder.
            </motion.h1>
            <motion.p
              className="text-lg text-text-secondary max-w-2xl mx-auto"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
            >
              Choose the plan that fits your validation needs. Every tier includes
              AI-powered analysis and real-world demand testing.
            </motion.p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {PRICING_TIERS.map((tier, i) => (
              <motion.div
                key={tier.name}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + i * 0.1 }}
              >
                <Card className={`p-6 h-full flex flex-col ${tier.highlighted ? "border-blue ring-1 ring-blue/20" : ""}`}>
                  {tier.highlighted && (
                    <Badge variant="blue" className="self-start mb-4">Most Popular</Badge>
                  )}
                  <h3 className="text-xl font-bold mb-1">{tier.name}</h3>
                  <p className="text-sm text-text-secondary mb-4">{tier.description}</p>
                  <div className="mb-6">
                    <span className="text-4xl font-bold">{tier.price}</span>
                    <span className="text-text-secondary">{tier.period}</span>
                  </div>
                  <ul className="space-y-3 mb-8 flex-1">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm text-text-secondary">
                        <Check className="w-4 h-4 text-green shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="w-full"
                    variant={tier.highlighted ? "default" : "secondary"}
                    size="lg"
                    disabled={!!loadingPlan}
                    onClick={() => checkout(tier)}
                  >
                    {loadingPlan ? "Redirecting…" : tier.cta}
                  </Button>
                </Card>
              </motion.div>
            ))}
          </div>

          {checkoutError && (
            <p className="text-center text-sm text-red-500 mt-6" role="alert">
              {checkoutError}
            </p>
          )}

          <motion.p
            className="text-center text-sm text-text-secondary mt-8"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
          >
            Prefer performance pricing?{" "}
            <a href="mailto:hello@proofofdemand.dev" className="text-blue hover:text-blue-bright">
              Ask about outcome-based validation engagements.
            </a>
          </motion.p>
        </div>
      </main>
      <MarketingFooter />
    </>
  );
}