import type { Metadata } from "next";
import { MarketingNav } from "@/components/marketing/nav";
import { MarketingFooter } from "@/components/marketing/footer";

export const metadata: Metadata = {
  title: "Privacy Policy — Proof of Demand",
  description: "How PoD Engine collects, uses, and protects account, telemetry, and payment-adjacent data.",
};

const LAST_UPDATED = "December 10, 2026";
const CONTACT_EMAIL = "hello@proofofdemand.dev";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold text-text-primary">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-text-secondary">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <>
      <MarketingNav />
      <main className="pt-32 pb-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div>
            <h1 className="text-4xl font-bold tracking-tight mb-3">Privacy Policy</h1>
            <p className="text-sm text-text-tertiary">Last updated: {LAST_UPDATED}</p>
            <p className="text-sm text-text-secondary mt-4 leading-relaxed">
              Proof of Demand (&ldquo;PoD&rdquo;, &ldquo;we&rdquo;) provides demand-validation experiments: you create smoke-test
              landing pages, we measure visitor behavior on them, and we summarize the signals. This policy explains what
              data we process and why. Questions:{" "}
              <a className="text-blue hover:underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </p>
          </div>

          <Section title="Data we collect">
            <p><strong className="text-text-primary">Account data.</strong> When you sign up (via Clerk), we store your name, email address, and profile image, plus the workspaces, team memberships, and settings you create.</p>
            <p><strong className="text-text-primary">Content you create.</strong> Projects, experiments, landing pages, copy variants, audiences, and AI conversations you store in your workspace.</p>
            <p><strong className="text-text-primary">Visitor telemetry.</strong> On smoke pages you publish, we record first-party events such as page views, scroll depth, pricing interactions, survey answers, and the name/email/company a visitor chooses to submit — along with UTM parameters and click IDs (e.g. gclid/fbclid) and a pseudonymous visitor ID kept in the visitor&rsquo;s browser storage. As the workspace owner, you decide what to collect with these pages and are responsible for having a lawful basis for it.</p>
            <p><strong className="text-text-primary">Payment data.</strong> Card payments and refundable reservation deposits are processed by Stripe. We receive subscription IDs, amounts, prices, and payment status — never your full card numbers.</p>
            <p><strong className="text-text-primary">Technical data.</strong> IP addresses (used for rate limiting and security), user-agent strings on conversion events, and error/usage logs from our hosting provider.</p>
          </Section>

          <Section title="How we use data">
            <ul className="list-disc pl-5 space-y-2">
              <li>To operate experiments, attribution, dashboards, notifications, and reports for your workspace.</li>
              <li>To process subscriptions and refundable reservations, enforce plan quotas, and prevent abuse.</li>
              <li>To generate AI analysis: experiment data from your workspace is sent to the configured LLM provider (OpenAI or an OpenAI-compatible endpoint) to produce summaries and recommendations. Don&rsquo;t submit sensitive personal data into experiment content.</li>
              <li>To send conversion events to webhook endpoints <em>you</em> configure (e.g. Zapier, Slack, Make, ad platforms).</li>
              <li>To improve reliability, security, and the product itself.</li>
            </ul>
          </Section>

          <Section title="Sharing & processors">
            <p>We do not sell personal data. We share data only with processors needed to run the service: Clerk (authentication), Stripe (payments), our database and hosting providers (Turso and Vercel), and the configured LLM provider for AI features. Data is also sent to endpoints you configure via webhooks when conversion events occur.</p>
          </Section>

          <Section title="Cookies & browser storage">
            <p>We use an authentication session cookie, a workspace-preference cookie, theme preferences, and — on public smoke pages — browser storage for a pseudonymous visitor ID and attribution parameters. These are first-party and used for the functions above; we do not use third-party advertising cookies ourselves (ad pixels are only loaded when a workspace owner configures them).</p>
          </Section>

          <Section title="Retention & your rights">
            <p>Account and workspace data is kept while your account is active. You can delete a workspace from Settings (Danger Zone), which removes its associated projects, pages, leads, and events. Visitor data captured on your pages is controlled by you as the workspace owner — delete leads from your dashboard or contact us to erase data relating to you. You may request access, correction, or deletion of your personal data at any time via the contact email above.</p>
          </Section>

          <Section title="Security">
            <p>Data is encrypted in transit (TLS). Workspaces are isolated per tenant with membership checks on every data API, outbound webhooks are restricted to public HTTPS endpoints, and production secrets are held in our hosting environment. No system is perfectly secure, but we treat tenant isolation and credential handling as launch-critical engineering requirements.</p>
          </Section>

          <Section title="Children">
            <p>PoD is a business tool and is not directed at children under 16. We do not knowingly collect data from children.</p>
          </Section>

          <Section title="Changes">
            <p>If we make material changes to this policy, we will update this page and revise the date above. Continued use after changes means you accept the updated policy.</p>
          </Section>
        </div>
      </main>
      <MarketingFooter />
    </>
  );
}
