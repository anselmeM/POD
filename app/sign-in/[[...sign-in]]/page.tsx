"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BRAND } from "@/lib/constants";
import { authClient } from "@/lib/auth-client";
import { isInternalMode } from "@/lib/internal-mode";

function safeRedirectTarget(): string {
  if (typeof window === "undefined") return "/dashboard";
  const param = new URLSearchParams(window.location.search).get("redirect_url");
  if (param && param.startsWith("/") && !param.startsWith("//")) return param;
  return "/dashboard";
}

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const internalMode = isInternalMode();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const target = safeRedirectTarget();
    const { error: signInError } = await authClient.signIn.email({
      email: email.trim(),
      password,
      callbackURL: target,
    });
    if (signInError) {
      setError(signInError.message || "Sign-in failed. Please check your email and password.");
      setSubmitting(false);
      return;
    }
    router.push(target);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 relative">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-blue/5 rounded-full blur-3xl" />
      </div>

      <Link
        href="/"
        className="absolute top-6 left-6 z-20 inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back
      </Link>

      <div className="text-center mb-6 relative z-10">
        <Link href="/" className="inline-flex items-center gap-2">
          <div className="w-10 h-10 rounded-lg bg-blue flex items-center justify-center">
            <span className="text-white font-bold">P</span>
          </div>
          <span className="text-xl font-bold">{BRAND.shortName}</span>
        </Link>
      </div>

      <div className="relative z-10 w-full max-w-[400px] bg-surface border border-border shadow-2xl rounded-2xl p-8 space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-xl font-bold text-text-primary">Welcome back</h1>
          <p className="text-sm text-text-secondary">Sign in to your {BRAND.productName} account.</p>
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
          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-xs font-semibold text-text-secondary">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-surface-elevated border border-border text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-blue"
              placeholder="Your password"
            />
          </div>

          {error && (
            <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-blue hover:bg-blue-bright text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {submitting ? "Signing in…" : "Continue"}
          </button>
        </form>

        <p className="text-sm text-center">
          <Link href="/forgot-password" className="text-text-secondary hover:text-text-primary hover:underline">
            Forgot password?
          </Link>
        </p>

        {!internalMode && (
          <p className="text-sm text-text-secondary text-center">
            Don&apos;t have an account?{" "}
            <Link href="/sign-up" className="text-blue hover:underline font-medium">
              Sign up
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
