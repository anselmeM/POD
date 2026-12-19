import { describe, it, expect } from "vitest";
import { isActiveExperimentStatus } from "@/lib/experiment-status";

describe("isActiveExperimentStatus", () => {
  it("recognizes canonical and legacy active statuses only", () => {
    expect(isActiveExperimentStatus("running")).toBe(true);
    expect(isActiveExperimentStatus("testing")).toBe(true);
    expect(isActiveExperimentStatus("active")).toBe(true);
    expect(isActiveExperimentStatus("draft")).toBe(false);
    expect(isActiveExperimentStatus("paused")).toBe(false);
    expect(isActiveExperimentStatus("completed")).toBe(false);
    expect(isActiveExperimentStatus("winner")).toBe(false);
    expect(isActiveExperimentStatus(null)).toBe(false);
    expect(isActiveExperimentStatus(undefined)).toBe(false);
  });
});
