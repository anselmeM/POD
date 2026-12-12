import { describe, it, expect } from "vitest";
import { computeDeliverables, FOLLOW_UP_OUTCOMES } from "@/lib/engagement";

const base = {
  clientName: "Acme Robotics",
  livePages: 1,
  traffic: 0,
  leads: 0,
  reportSentAt: null,
  followUpOutcome: "",
};

describe("computeDeliverables — engagement checklist", () => {
  it("derives intake/page/evidence from data", () => {
    const d = computeDeliverables({ ...base, traffic: 100 });
    expect(d).toMatchObject({
      intake: true,
      pageLive: true,
      evidence: true,
      reportSent: false,
      followUpDecided: false,
      completed: 3,
      total: 5,
    });
  });

  it("requires a lead or 100 visitors for evidence", () => {
    expect(computeDeliverables({ ...base, traffic: 99 }).evidence).toBe(false);
    expect(computeDeliverables({ ...base, traffic: 99, leads: 1 }).evidence).toBe(true);
  });

  it("treats whitespace client names as intake not started", () => {
    expect(computeDeliverables({ ...base, clientName: "   " }).intake).toBe(false);
  });

  it("requires a published page", () => {
    expect(computeDeliverables({ ...base, livePages: 0 }).pageLive).toBe(false);
  });

  it("counts manual confirmations", () => {
    const d = computeDeliverables({
      ...base,
      traffic: 100,
      reportSentAt: new Date(),
      followUpOutcome: "kill",
    });
    expect(d.reportSent).toBe(true);
    expect(d.followUpDecided).toBe(true);
    expect(d.completed).toBe(5);
  });

  it("exposes the allowed follow-up outcomes", () => {
    expect(FOLLOW_UP_OUTCOMES).toEqual(["", "mvp", "iterate", "kill"]);
  });
});
