import type { Metadata } from "next";
import { MarketingNav } from "@/components/marketing/nav";
import { MarketingFooter } from "@/components/marketing/footer";

export const metadata: Metadata = {
  title: "Terms of Service — Proof of Demand",
  description: "The terms governing your use of PoD Engine demand-validation experiments, subscriptions, and AI insights.",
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

export default function TermsPage() {
  return (
    <>
      <MarketingNav />
      <main className="pt-32 pb-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div>
            <h1 className="text-4xl font-bold tracking-tight mb-3">Terms of Service</h1>
            <p className="text-sm text-text-tertiary">Last updated: {LAST_UPDATED}</p>
            <p className="text-sm text-text-secondary mt-4 leading-relaxed">
              These terms govern your use of Proof of Demand (&ldquo;PoD&rdquo;). By creating an account or using the
              service, you agree to them. Questions:{" "}
              <a className="text-blue hover:underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </p>
          </div>

          <Section title="The service">
            <p>PoD lets you design and run demand-validation experiments — smoke-test landing pages, micro-surveys, and refundable reservation holds — measure visitor behavior, and review AI-assisted analysis and scores. AI outputs are estimates to support your judgment, not guarantees of market demand or business outcomes.</p>
          </Section>

          <Section title="Accounts & workspaces">
            <p>You maintain one account per person, keep your credentials confidential, and are responsible for activity in your workspaces — including data collected through pages you publish. Workspace owners and admins are responsible for the members they invite and the permissions they grant.</p>
          </Section>

          <Section title="Acceptable use">
            <ul className="list-disc pl-5 space-y-2">
              <li>Only collect visitor data where you have a lawful basis (e.g. the visitor knowingly submits it through your page) and honor the disclosures on your own pages.</li>
              <li>Don&rsquo;t use PoD to deceive visitors: pages presented as tests must behave as they appear to (e.g. reservation holds described as refundable must actually be refundable).</li>
              <li>No abuse of the platform: bypassing quotas, rate limits, or access controls; probing other tenants&rsquo; data; or overwhelming shared infrastructure.</li>
              <li>You&rsquo;re responsible for the legality of your experiment content and targeting.</li>
            </ul>
          </Section>

          <Section title="Plans, billing & reservations">
            <p>Paid subscriptions (Self-Serve, Startup Studio) are billed in advance via Stripe and renew until cancelled; you can cancel anytime in the billing portal, effective at the end of the current period. The Validation Sprint is a one-time payment. Plan quotas (active experiments, landing pages, seats, AI usage) are enforced per your current plan and may be adjusted with reasonable notice.</p>
            <p>Refundable founding reservations collected from visitors on smoke pages are processed by Stripe as described on the applicable page at the time of reservation (amount, refundability, and purpose). Workspace owners are responsible for honoring what their pages promise to visitors.</p>
          </Section>

          <Section title="AI features">
            <p>AI summaries, scores, and recommendations are generated from your workspace data by a configured language model. They can be wrong, stale, or incomplete — verify before making build/pivot decisions. You retain ownership of your content; you grant us the rights needed to process it to provide the service (including sending experiment data to the model provider for generation).</p>
          </Section>

          <Section title="Availability & liability">
            <p>The service is provided &ldquo;as is&rdquo; without warranties of any kind. To the maximum extent permitted by law, our liability for any claim arising from the service is limited to the fees you paid us in the twelve months before the claim. We may suspend or terminate accounts that violate these terms.</p>
          </Section>

          <Section title="Termination">
            <p>You may stop using PoD at any time and delete your workspace from Settings. We may discontinue features with reasonable notice where practicable. Provisions that by their nature should survive (payment obligations accrued, liability limits) survive termination.</p>
          </Section>

          <Section title="Changes">
            <p>We may update these terms as the product evolves. Material changes will be reflected on this page with a revised date; continued use constitutes acceptance.</p>
          </Section>
        </div>
      </main>
      <MarketingFooter />
    </>
  );
}
