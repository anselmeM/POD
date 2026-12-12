"use client";

import React, { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { BRAND } from "@/lib/constants";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // Always report success to avoid account enumeration; Better Auth also
    // returns success for unknown emails.
    const { error: reqErr } = await authClient.requestPasswordReset({
      email: email.trim(),
      redirectTo: "/reset-password",
    });
    setBusy(false);
    if (reqErr) {
      const msg = (reqErr.message || "").toLowerCase();
      if (msg.includes("disabled") || msg.includes("not enabled")) {
        setError("Password reset email isn't configured. Ask an administrator to issue a reset link.");
        return;
      }
      setError(reqErr.message || "Could not send the reset email. Please try again.");
      return;
    }
    setSent(true);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 relative">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-blue/5 rounded-full blur-3xl" />
      </div>
      <div className="text-center mb-6 relative z-10">
        <Link href="/" className="inline-flex items-center gap-2">
          <div className="w-10 h-10 rounded-lg bg-blue flex items-center justify-center">
            <span className="text-white font-bold">P</span>
          </div>
          <span className="text-xl font-bold">{BRAND.shortName}</span>
        </Link>
      </div>

      <div className="relative z-10 w-full max-w-[400px] bg-surface border border-border shadow-2xl rounded-2xl p-8 space-y-6">
        {sent ? (
          <div className="text-center space-y-3">
            <h1 className="text-xl font-bold text-text-primary">Check your email</h1>
            <p className="text-sm text-text-secondary">
              If an account exists for <span className="font-medium text-text-primary">{email}</span>, a reset link is on its way. It expires in 1 hour.
            </p>
            <Link href="/sign-in" className="inline-block text-sm text-blue hover:underline font-medium">
              Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <div className="text-center space-y-1">
              <h1 className="text-xl font-bold text-text-primary">Forgot your password?</h1>
              <p className="text-sm text-text-secondary">Enter your email and we&rsquo;ll send you a reset link.</p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="email" className="block text-xs font-semibold text-text-secondary">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-surface-elevated border border-border text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-blue"
                  placeholder="you@company.com"
                />
              </div>
              {error && (
                <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2" role="alert">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-blue hover:bg-blue-bright text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </form>
            <p className="text-sm text-text-secondary text-center">
              <Link href="/sign-in" className="text-blue hover:underline font-medium">
                Back to sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
