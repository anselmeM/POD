import { describe, it, expect, afterEach } from "vitest";
import { resolveAppUrl } from "@/lib/app-url";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("resolveAppUrl — public base URL", () => {
  afterEach(() => setEnv("NEXT_PUBLIC_APP_URL", undefined));

  it("prefers a configured app URL and strips the trailing slash", () => {
    setEnv("NEXT_PUBLIC_APP_URL", "https://pod.example.com/");
    expect(resolveAppUrl("http://localhost:3000")).toBe("https://pod.example.com");
  });

  it("ignores the your-domain.com placeholder", () => {
    setEnv("NEXT_PUBLIC_APP_URL", "https://your-domain.com");
    expect(resolveAppUrl("http://localhost:3000")).toBe("http://localhost:3000");
  });

  it("falls back to the request origin when unset", () => {
    expect(resolveAppUrl("https://pod-blue-nine.vercel.app")).toBe(
      "https://pod-blue-nine.vercel.app"
    );
  });
});
