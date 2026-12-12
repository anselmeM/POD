/**
 * Transactional email via Resend's HTTP API (no SDK dependency).
 *
 * Env:
 * - RESEND_API_KEY  (required to actually send; missing = no-op with warning)
 * - EMAIL_FROM      (verified sender, e.g. "PoD <noreply@firstmiledev.com>")
 * - EMAIL_REPLY_TO  (optional)
 *
 * Never throws: email failures must not break auth flows. Errors are logged
 * server-side only (no secrets, no recipient PII beyond the address itself).
 */

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendEmail(input: SendEmailInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    console.warn("Email not configured (RESEND_API_KEY / EMAIL_FROM missing); skipping send.");
    return false;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
        ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`Resend send failed (${res.status}): ${body.slice(0, 300)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error("Resend send error:", err instanceof Error ? err.message : err);
    return false;
  }
}

export function resetPasswordEmail(url: string) {
  return {
    subject: "Reset your Proof of Demand password",
    text: [
      "Someone requested a password reset for your Proof of Demand account.",
      "",
      `Set a new password (valid for 1 hour): ${url}`,
      "",
      "If you didn't request this, you can safely ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;padding:24px">
        <h2 style="margin:0 0 12px">Reset your password</h2>
        <p style="color:#475569;margin:0 0 20px">Someone requested a password reset for your Proof of Demand account.</p>
        <p style="margin:0 0 20px">
          <a href="${url}" style="display:inline-block;background:#3B82F6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">Set a new password</a>
        </p>
        <p style="color:#94A3B8;font-size:12px;margin:0">This link is valid for 1 hour. If you didn't request it, you can safely ignore this email.</p>
      </div>`,
  };
}

export interface LeadAlertEmailInput {
  projectName: string;
  leadName: string;
  leadEmail: string;
  company?: string;
  intentScore?: number;
  demandUrl: string;
}

/** New-lead alert sent to the workspace owner (best effort; requires Resend). */
export function leadAlertEmail(input: LeadAlertEmailInput) {
  const who = input.company ? `${input.leadName} (${input.company})` : input.leadName;
  return {
    subject: `New lead: ${input.leadName}`,
    text: [
      `${who} just submitted a lead for ${input.projectName}.`,
      "",
      `Email: ${input.leadEmail}`,
      `Intent score: ${input.intentScore ?? 0}/100`,
      "",
      `Review the lead: ${input.demandUrl}`,
    ].join("\n"),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:0 auto;padding:24px">
        <h2 style="margin:0 0 12px">New lead for ${input.projectName}</h2>
        <p style="color:#475569;margin:0 0 8px"><strong>${who}</strong> just submitted a lead.</p>
        <p style="color:#475569;margin:0 0 4px">Email: ${input.leadEmail}</p>
        <p style="color:#475569;margin:0 0 20px">Intent score: <strong>${input.intentScore ?? 0}/100</strong></p>
        <p style="margin:0 0 20px">
          <a href="${input.demandUrl}" style="display:inline-block;background:#3B82F6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">Open Demand</a>
        </p>
      </div>`,
  };
}
