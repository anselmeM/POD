import { describe, it, expect, afterEach } from "vitest";
import { getReportBranding } from "@/lib/agency-brand";

const KEYS = ["INTERNAL_MODE", "NEXT_PUBLIC_INTERNAL_MODE", "AGENCY_NAME", "AGENCY_CONTACT_EMAIL", "AGENCY_WEBSITE"] as const;

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("getReportBranding — agency vs public report branding", () => {
  afterEach(() => {
    for (const key of KEYS) setEnv(key, undefined);
  });

  it("keeps PoD branding in public SaaS mode", () => {
    const b = getReportBranding();
    expect(b.name).toBe("Proof of Demand");
    expect(b.agency).toBe(false);
  });

  it("presents FirstMileDev in internal mode", () => {
    setEnv("INTERNAL_MODE", "1");
    const b = getReportBranding();
    expect(b.name).toBe("FirstMileDev");
    expect(b.tagline).toBe("Market validation sprints");
    expect(b.agency).toBe(true);
  });

  it("allows agency name and contact overrides via env", () => {
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", "1");
    setEnv("AGENCY_NAME", "Acme Studio");
    setEnv("AGENCY_CONTACT_EMAIL", "hello@acme.example");
    setEnv("AGENCY_WEBSITE", "https://acme.example");
    const b = getReportBranding();
    expect(b.name).toBe("Acme Studio");
    expect(b.contactEmail).toBe("hello@acme.example");
    expect(b.website).toBe("https://acme.example");
  });
});
