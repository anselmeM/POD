import { describe, it, expect } from "vitest";
import { slugify } from "@/lib/slug";

describe("lib/slug", () => {
  it("lowercases and hyphenates words", () => {
    expect(slugify("DocuFlow AI")).toBe("docuflow-ai");
    expect(slugify("  Hello, World!  ")).toBe("hello-world");
  });

  it("collapses repeated separators and trims edge hyphens", () => {
    expect(slugify("--A///B  C--")).toBe("a-b-c");
  });

  it("returns an empty string when there is nothing usable", () => {
    expect(slugify("")).toBe("");
    expect(slugify("!!!")).toBe("");
  });

  it("caps the slug at 48 characters", () => {
    const result = slugify("a".repeat(80));
    expect(result).toHaveLength(48);
  });
});
