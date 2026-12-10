import { describe, it, expect } from "vitest";
import {
  computePodScore,
  sampleConfidence,
  verdictFromScore,
} from "@/lib/scoring";

describe("lib/scoring — single-source PoD score & verdict (W7)", () => {
  it("scores zero data as 0 with an explicit insufficient_data verdict", () => {
    const inputs = { traffic: 0, conversions: 0, highIntentActions: 0, totalLeads: 0, preorders: 0 };
    expect(computePodScore(inputs)).toBe(0);
    expect(verdictFromScore(0, inputs).status).toBe("insufficient_data");
  });

  it("never calls a single preorder on a tiny sample 'strong'", () => {
    const inputs = { traffic: 2, conversions: 2, highIntentActions: 4, totalLeads: 1, preorders: 1 };
    const score = computePodScore(inputs);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(80);
    expect(verdictFromScore(score, inputs).status).not.toBe("strong");
  });

  it("rewards large, converting samples with a strong verdict", () => {
    const inputs = { traffic: 1200, conversions: 140, highIntentActions: 80, totalLeads: 30, preorders: 10 };
    const score = computePodScore(inputs);
    expect(score).toBeGreaterThanOrEqual(80);
    expect(verdictFromScore(score, inputs).status).toBe("strong");
  });

  it("is sample-weighted: identical rates score higher with more traffic", () => {
    const small = computePodScore({ traffic: 25, conversions: 3, highIntentActions: 2, totalLeads: 3, preorders: 1 });
    const large = computePodScore({ traffic: 250, conversions: 30, highIntentActions: 20, totalLeads: 30, preorders: 10 });
    expect(large).toBeGreaterThan(small);
  });

  it("maps score thresholds to verdict bands", () => {
    const withData = { traffic: 500, totalLeads: 10 };
    expect(verdictFromScore(80, withData).status).toBe("strong");
    expect(verdictFromScore(79, withData).status).toBe("promising");
    expect(verdictFromScore(60, withData).status).toBe("promising");
    expect(verdictFromScore(40, withData).status).toBe("needs_iteration");
    expect(verdictFromScore(39, withData).status).toBe("weak");
  });

  it("derives sample confidence from traffic only, capped at 95", () => {
    expect(sampleConfidence(0)).toBe(0);
    expect(sampleConfidence(60)).toBe(50);
    expect(sampleConfidence(100000)).toBe(95);
  });
});
