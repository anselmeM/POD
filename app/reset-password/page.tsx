"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { BRAND } from "@/lib/constants";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const { error: resetErr } = await authClient.resetPassword({ newPassword: password, token });
    setBusy(false);
    if (resetErr) {
      setError(
        resetErr.message?.toLowerCase().includes("token")
          ? "This reset link is invalid or has expired. Ask an administrator for a new one."
          : resetErr.message || "Password reset failed. Please try again."
      );
      return;
    }
    setDone(true);
    setTimeout(() => router.push("/sign-in"), 2500);
  };

  if (!token) {
    return (
      <div className="w-full max-w-[400px] bg-surface border border-border shadow-2xl rounded-2xl p-8 text-center space-y-4">
        <h1 className="text-lg font-bold text-text-primary">Invalid reset link</h1>
        <p className="text-sm text-text-secondary">
          This link is missing its token. Ask an administrator to generate a new password reset link.
        </p>
        <Link href="/sign-in" className="inline-flex w-full items-center justify-center rounded-lg bg-blue hover:bg-blue-bright text-white text-sm font-semibold py-2.5 transition-colors">
          Back to sign in
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="w-full max-w-[400px] bg-surface border border-border shadow-2xl rounded-2xl p-8 text-center space-y-4">
        <h1 className="text-lg font-bold text-text-primary">Password updated</h1>
        <p className="text-sm text-text-secondary">Your password has been set. Redirecting to sign in…</p>
      </div>
    );
  }

  const inputClass =
    "w-full px-3 py-2.5 rounded-lg bg-surface-elevated border border-border text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-blue";

  return (
    <div className="w-full max-w-[400px] bg-surface border border-border shadow-2xl rounded-2xl p-8 space-y-6">
      <div className="text-center space-y-1">
        <h1 className="text-xl font-bold text-text-primary">Set a new password</h1>
        <p className="text-sm text-text-secondary">Choose a password you&rsquo;ll remember — at least 8 characters.</p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="new-password" className="block text-xs font-semibold text-text-secondary">
            New password
          </label>
          <input
            id="new-password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            placeholder="At least 8 characters"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="confirm-password" className="block text-xs font-semibold text-text-secondary">
            Confirm password
          </label>
          <input
            id="confirm-password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputClass}
            placeholder="Repeat the password"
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
          {busy ? "Saving…" : "Set Password"}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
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
      <div className="relative z-10 flex justify-center w-full">
        <React.Suspense fallback={null}>
          <ResetPasswordForm />
        </React.Suspense>
      </div>
    </div>
  );
}
