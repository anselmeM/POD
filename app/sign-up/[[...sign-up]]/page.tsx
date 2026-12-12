import { SignUpForm } from "./SignUpForm";
import Link from "next/link";
import { BRAND } from "@/lib/constants";
import { isInternalMode } from "@/lib/internal-mode";

export default function SignUpPage() {
  // Internal deployment (FirstMileDev): accounts are provisioned by an
  // administrator — public sign-up is closed (defense-in-depth alongside
  // disabling sign-ups in the Clerk dashboard).
  if (isInternalMode()) {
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
        <div className="relative z-10 w-full max-w-[400px] bg-surface border border-border shadow-2xl rounded-2xl p-8 text-center space-y-4">
          <h1 className="text-lg font-bold text-text-primary">Internal tool</h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            Proof of Demand is deployed privately for the FirstMileDev team.
            Accounts are provisioned by an administrator — public sign-up is disabled.
          </p>
          <Link
            href="/sign-in"
            className="inline-flex w-full items-center justify-center rounded-lg bg-blue hover:bg-blue-bright text-white text-sm font-semibold py-2.5 transition-colors"
          >
            Team Sign In
          </Link>
        </div>
      </div>
    );
  }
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

      <div className="relative z-10 flex justify-center w-full min-h-[520px]">
        <SignUpForm />
      </div>
    </div>
  );
}
