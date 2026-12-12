import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sendEmail, resetPasswordEmail } from "@/lib/email";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("lib/email — Resend transactional email", () => {
  const origKey = process.env.RESEND_API_KEY;
  const origFrom = process.env.EMAIL_FROM;

  beforeEach(() => {
    setEnv("RESEND_API_KEY", "re_test_key");
    setEnv("EMAIL_FROM", "PoD <noreply@example.com>");
  });

  afterEach(() => {
    setEnv("RESEND_API_KEY", origKey);
    setEnv("EMAIL_FROM", origFrom);
    vi.restoreAllMocks();
  });

  it("no-ops with a warning when not configured (never throws)", async () => {
    setEnv("RESEND_API_KEY", undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const ok = await sendEmail({ to: "a@b.co", subject: "s", text: "t" });
    expect(ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it("posts to Resend with auth header and returns true on 200", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ id: "email_1" }), { status: 200 }));
    const ok = await sendEmail({ to: "user@example.com", subject: "Hi", text: "Body" });
    expect(ok).toBe(true);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test_key");
    const body = JSON.parse(String(init.body));
    expect(body.to).toEqual(["user@example.com"]);
    expect(body.from).toBe("PoD <noreply@example.com>");
  });

  it("returns false and logs (without leaking the key) on upstream failure", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("bad request", { status: 422 })
    );
    const ok = await sendEmail({ to: "u@example.com", subject: "s", text: "t" });
    expect(ok).toBe(false);
    expect(err).toHaveBeenCalled();
    const logged = String(err.mock.calls[0]?.join(" ") || "");
    expect(logged).not.toContain("re_test_key");
  });

  it("returns false on network errors (never throws)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNRESET"));
    await expect(sendEmail({ to: "u@example.com", subject: "s", text: "t" })).resolves.toBe(false);
  });

  it("reset email includes the reset URL and expiry copy", () => {
    const { subject, text, html } = resetPasswordEmail("https://app.example.com/reset-password?token=abc");
    expect(subject.toLowerCase()).toContain("reset");
    expect(text).toContain("https://app.example.com/reset-password?token=abc");
    expect(text.toLowerCase()).toContain("1 hour");
    expect(html).toContain("https://app.example.com/reset-password?token=abc");
  });
});
