/**
 * Deterministic fallback analysis and brief helpers for the AI Analyst.
 *
 * Used when no LLM key/upstream is available. Responses must stay grounded in
 * the supplied workspace context and never invent metrics, benchmarks,
 * discounts, testimonials or guarantees.
 */

export interface BriefInsight {
  title: string;
  content: string;
  confidence: number;
}

/** Only real recorded insights are exported; an empty list stays empty. */
export function selectBriefInsights<T extends BriefInsight>(
  insights: readonly T[],
  max = 4
): T[] {
  return insights.slice(0, max);
}

export function generateDynamicDemandAnalysis(
  question: string,
  context: string,
  experimentsCount: number
): string {
  if (experimentsCount === 0) {
    return `### 📊 Demand Analysis Summary

Your workspace currently has **0 experiments** with recorded data.

To begin generating demand signals:
1. **Launch an experiment**: Head to **[Experiments](/dashboard/experiments)** and set up a smoke test with two variant pages.
2. **Drive initial traffic**: Share the public variant URLs using the tracked links in Traffic & Attribution.
3. **Capture signals**: PoD Engine records page views, scroll depth, CTA clicks, pricing interactions, waitlist signups and micro-survey responses.

Once visitors start interacting, this analyst will summarize the observed evidence and highlight what is still unmeasured.`;
  }

  const q = question.toLowerCase();

  if (q.includes("price") || q.includes("pricing") || q.includes("willingness") || q.includes("survey")) {
    return `### Willingness to Pay & Pricing Signals

**Observed validation data:**
${context}

**How to read this:**
1. **Directional signal only**: Micro-survey price answers and pricing interactions show stated willingness to pay; treat them as directional until the sample is meaningful (see the sample-weighted PoD Score).
2. **Look for consistency**: Compare the leading variant's conversion and high-intent counts before changing the offer.

**Suggested next steps:**
* Review the micro-survey price answers and willingness-to-pay card in **Demand → Live Telemetry**.
* Run a follow-up variant page with a different price anchor and route fresh tracked traffic to both URLs.
* Confirm willingness to pay with direct conversations before committing to build scope.`;
  }

  return `### Demand Validation Summary

**Observed validation data:**
${context}

**What the data shows:**
* Compare the variant visitor, conversion and high-intent counts above before drawing conclusions; the sample-weighted PoD Score accounts for evidence volume.
* The lead variant is the variant with the highest observed conversion rate in the data above.
* Missing survey, lead or channel data stays missing here — check the Demand and Traffic pages for those signals.

**Suggested next steps:**
1. **Grow the sample**: Direct tracked traffic to the stronger variant's public URL, or split traffic between both URLs to compare angles.
2. **Test one change at a time**: If conversion or high-intent signals stall, run a follow-up variant targeting the main objection.
3. **Review before deciding**: Check recorded insights, micro-survey answers and cost-per-lead in Portfolio before recommending build, pivot or kill.`;
}
