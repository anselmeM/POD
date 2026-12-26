"use client";
import React, { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpCircle, FlaskConical, Users, Trophy, ChevronDown } from "lucide-react";

const faqs = [
  {
    q: "How do I create a smoke test?",
    a: "Open Experiments → New Experiment. The wizard creates the project, the experiment and two public variant pages (/p/<slug> and /p/<slug>-b) with intent survey and telemetry enabled.",
  },
  {
    q: "What is a PoD Score?",
    a: "The PoD Score is a sample-weighted 0–100 score computed in lib/scoring.ts from four inputs: sample size (35 points), conversion rate (25), high-intent rate (25) and lead volume (15). Zero data scores 0 and shows Insufficient Data. Strong Demand is 80+, Promising 60+, Needs Iteration 40+ and Weak Demand below 40.",
  },
  {
    q: "How is traffic split between variants?",
    a: "Each variant gets its own public URL. Send traffic to either link (or tracked UTM links) and conversions attribute to the variant linked to that page. PoD does not automatically split or hash incoming traffic between variants.",
  },
  {
    q: "What do draft, paused and archived statuses do?",
    a: "Only live pages are public and collect traffic. Draft, paused and archived pages are preview-only for signed-in workspace members. Changing a page's status never deletes recorded leads, events or insights.",
  },
];

export default function HelpPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const resources = [
    {
      icon: FlaskConical,
      title: "Create a smoke test",
      description: "Set up a project, experiment and two variant pages.",
      href: "/dashboard/experiments/new",
    },
    {
      icon: Users,
      title: "Review demand evidence",
      description: "Leads CRM, micro-survey answers and live telemetry.",
      href: "/dashboard/leads",
    },
    {
      icon: Trophy,
      title: "Client reports & portfolio",
      description: "Track engagements, client-safe report links and retention.",
      href: "/dashboard/portfolio",
    },
  ];
  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold">Help & Resources</h1>
        <p className="text-sm text-text-secondary">FirstMileDev team guide for PoD Engine.</p>
      </div>
      <div className="grid gap-4">
        {resources.map((r) => {
          const Icon = r.icon;
          return (
            <Link key={r.title} href={r.href}>
              <Card className="hover:border-blue/30 transition-colors cursor-pointer">
                <CardContent className="p-5 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-blue/10 flex items-center justify-center"><Icon className="w-5 h-5 text-blue" /></div>
                  <div className="flex-1"><h3 className="font-semibold">{r.title}</h3><p className="text-sm text-text-secondary">{r.description}</p></div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* FAQ */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><HelpCircle className="w-5 h-5" /> Frequently Asked Questions</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {faqs.map((faq, i) => (
            <div key={i} className="border border-border/30 rounded-xl overflow-hidden">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full flex items-center justify-between p-4 text-left text-sm font-medium hover:bg-surface-elevated transition-colors"
              >
                {faq.q}
                <ChevronDown className={"w-4 h-4 text-text-tertiary transition-transform " + (openFaq === i ? "rotate-180" : "")} />
              </button>
              {openFaq === i && (
                <div className="px-4 pb-4 text-sm text-text-secondary">{faq.a}</div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
