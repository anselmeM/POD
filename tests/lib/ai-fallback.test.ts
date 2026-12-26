import { describe, it, expect } from "vitest";
import {
  generateDynamicDemandAnalysis,
  selectBriefInsights,
} from "@/lib/ai-fallback";

const FORBIDDEN = [
  /checkout/i,
  /cost-per-action/i,
  /bounce/i,
  /founder/i,
  /guarantee/i,
  /8\.4%/i,
  /2\.1x/i,
  /72%/i,
  /34%/i,
];

describe("AI fallback helpers", () => {
  it("selectBriefInsights returns only real recorded insights", () => {
    expect(selectBriefInsights([])).toEqual([]);
    const insights = Array.from({ length: 6 }, (_, i) => ({
      title: `Insight ${i}`,
      content: "Recorded content",
      confidence: 80,
    }));
    expect(selectBriefInsights(insights)).toHaveLength(4);
    expect(selectBriefInsights(insights)[0].title).toBe("Insight 0");
  });

  it("no-experiment response stays grounded and avoids legacy claims", () => {
    const reply = generateDynamicDemandAnalysis("Analyze demand", "", 0);
    expect(reply).toContain("0 experiments");
    for (const pattern of FORBIDDEN) expect(reply).not.toMatch(pattern);
  });

  it("pricing response cites context and avoids checkout/guarantee claims", () => {
    const context = '- Experiment "Pilot": 120 visitors, 12 conv (10%), 6 high-intent';
    const reply = generateDynamicDemandAnalysis("What does pricing tell us?", context, 1);
    expect(reply).toContain(context);
    for (const pattern of FORBIDDEN) expect(reply).not.toMatch(pattern);
  });

  it("generic response cites context and avoids fabricated benchmarks", () => {
    const context = '- Experiment "Pilot": 120 visitors, 12 conv (10%), 6 high-intent';
    const reply = generateDynamicDemandAnalysis("Analyze demand", context, 1);
    expect(reply).toContain(context);
    for (const pattern of FORBIDDEN) expect(reply).not.toMatch(pattern);
  });
});
