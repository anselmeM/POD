"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function SignUpForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error: signUpError } = await authClient.signUp.email({
      name: name.trim(),
      email: email.trim(),
      password,
      callbackURL: "/onboarding",
    });
    if (signUpError) {
      setError(signUpError.message || "Sign-up failed. Please try again.");
      setSubmitting(false);
      return;
    }
    router.push("/onboarding");
  };

  const inputClass =
    "w-full px-3 py-2.5 rounded-lg bg-surface-elevated border border-border text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-blue";

  return (
    <div className="w-full max-w-[400px] bg-surface border border-border shadow-2xl rounded-2xl p-8 space-y-6">
      <div className="text-center space-y-1">
        <h1 className="text-xl font-bold text-text-primary">Create your account</h1>
        <p className="text-sm text-text-secondary">Welcome! Please fill in the details to get started.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="name" className="block text-xs font-semibold text-text-secondary">
            Full name
          </label>
          <input
            id="name"
            type="text"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
            placeholder="Alex Morgan"
          />
        </div>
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
            className={inputClass}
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
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            placeholder="At least 8 characters"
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
          {submitting ? "Creating account…" : "Continue"}
        </button>
      </form>

      <p className="text-sm text-text-secondary text-center">
        Already have an account?{" "}
        <Link href="/sign-in" className="text-blue hover:underline font-medium">
          Sign in
        </Link>
      </p>
    </div>
  );
}
