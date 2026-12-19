import { describe, it, expect, afterEach } from "vitest";
import { getReportBranding } from "@/lib/agency-brand";

const KEYS = ["AGENCY_NAME", "AGENCY_CONTACT_EMAIL", "AGENCY_WEBSITE"] as const;

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("getReportBranding — agency report branding", () => {
  afterEach(() => {
    for (const key of KEYS) setEnv(key, undefined);
  });

  it("presents FirstMileDev agency branding by default", () => {
    const b = getReportBranding();
    expect(b.name).toBe("FirstMileDev");
    expect(b.tagline).toBe("Market validation sprints");
    expect(b.agency).toBe(true);
  });

  it("allows agency name and contact overrides via env", () => {
    setEnv("AGENCY_NAME", "Acme Studio");
    setEnv("AGENCY_CONTACT_EMAIL", "hello@acme.example");
    setEnv("AGENCY_WEBSITE", "https://acme.example");
    const b = getReportBranding();
    expect(b.name).toBe("Acme Studio");
    expect(b.contactEmail).toBe("hello@acme.example");
    expect(b.website).toBe("https://acme.example");
  });
});
