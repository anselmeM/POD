import { describe, it, expect } from "vitest";
import {
  DEFAULT_SURVEY_CONFIG,
  parseSurveyConfig,
  serializeSurveyConfig,
} from "@/lib/survey";

describe("lib/survey — per-client intent survey config", () => {
  it("falls back to defaults when nothing is stored", () => {
    expect(parseSurveyConfig(undefined)).toEqual(DEFAULT_SURVEY_CONFIG);
    expect(parseSurveyConfig(null)).toEqual(DEFAULT_SURVEY_CONFIG);
    expect(parseSurveyConfig("")).toEqual(DEFAULT_SURVEY_CONFIG);
  });

  it("falls back to defaults for legacy array values and malformed JSON", () => {
    const legacy = JSON.stringify([{ id: "q1", question: "What is your role?", type: "text" }]);
    expect(parseSurveyConfig(legacy)).toEqual(DEFAULT_SURVEY_CONFIG);
    expect(parseSurveyConfig("{not-json")).toEqual(DEFAULT_SURVEY_CONFIG);
    expect(parseSurveyConfig('"a string"')).toEqual(DEFAULT_SURVEY_CONFIG);
  });

  it("round-trips a customized config", () => {
    const custom = {
      problem: {
        label: "What slows your team down most?",
        options: ["Manual data entry", "Slow reports"],
      },
      price: {
        label: "What would you pay monthly?",
        options: ["$9/mo", "$29/mo", "Custom"],
      },
    };
    expect(parseSurveyConfig(serializeSurveyConfig(custom))).toEqual(custom);
  });

  it("sanitizes bad options: drops non-strings and empties, caps at 8", () => {
    const raw = JSON.stringify({
      problem: {
        label: "   ",
        options: ["A", "", 42, "B", "C", "D", "E", "F", "G", "H", "I"],
      },
    });
    const parsed = parseSurveyConfig(raw);
    expect(parsed.problem.label).toBe(DEFAULT_SURVEY_CONFIG.problem.label);
    expect(parsed.problem.options).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
    // Missing price block falls back to defaults.
    expect(parsed.price).toEqual(DEFAULT_SURVEY_CONFIG.price);
  });

  it("falls back to default options when the stored list is empty", () => {
    const raw = JSON.stringify({ problem: { label: "Q", options: [] } });
    expect(parseSurveyConfig(raw).problem.options).toEqual(
      DEFAULT_SURVEY_CONFIG.problem.options
    );
  });
});
