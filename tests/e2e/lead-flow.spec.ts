import { test, expect } from "@playwright/test";

/**
 * End-to-end lead flow without UI fragility:
 * sign up → create project + publish page → visitor beacons a lead →
 * authenticated reads prove the lead and portfolio evidence.
 *
 * Uses the real Better Auth HTTP endpoints and the public /api/track contract,
 * so it exercises the same code path as a visitor's browser.
 */
test("public lead capture reaches the portfolio", async ({ page }) => {
  const stamp = Date.now();
  const email = `e2e-lead-${stamp}@example.com`;
  const password = "e2e-password-123";
  const productName = `E2E Lead Flow ${stamp}`;

  const signUp = await page.request.post("/api/auth/sign-up/email", {
    data: { email, password, name: "E2E Lead Flow" },
  });
  if (!signUp.ok()) {
    const signIn = await page.request.post("/api/auth/sign-in/email", {
      data: { email, password },
    });
    expect(signIn.ok()).toBeTruthy();
  }

  const createRes = await page.request.post("/api/projects", {
    data: {
      productName,
      oneLiner: "E2E lead capture",
      description: "Created by tests/e2e/lead-flow.spec.ts",
    },
  });
  expect(createRes.ok()).toBeTruthy();
  const created = await createRes.json();
  const projectId: string = created.project.id;
  const experimentId: string = created.experiment.id;
  const landingPage = created.landingPage as { id: string; slug: string } | null;
  expect(landingPage?.slug).toBeTruthy();

  try {
    const publish = await page.request.patch(`/api/landing-pages/${landingPage!.id}`, {
      data: { status: "live" },
    });
    expect(publish.ok()).toBeTruthy();

    await page.goto(`/p/${landingPage!.slug}`);
    await expect(page).toHaveTitle(new RegExp(productName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    const leadEmail = `visitor-${stamp}@example.com`;
    const track = await page.request.post("/api/track", {
      data: {
        slug: landingPage!.slug,
        eventType: "intent_submitted",
        metadata: { utm_source: "e2e", utm_medium: "test" },
        leadData: {
          name: "E2E Visitor",
          email: leadEmail,
          company: "E2E Co",
          pricingInteraction: true,
        },
      },
    });
    expect(track.ok()).toBeTruthy();

    const leadsRes = await page.request.get(`/api/leads?experimentId=${experimentId}`);
    expect(leadsRes.ok()).toBeTruthy();
    const leads = await leadsRes.json();
    const captured = leads.data.find((l: { email: string }) => l.email === leadEmail);
    expect(captured).toBeTruthy();
    expect(captured.source).toContain("e2e");

    const portfolioRes = await page.request.get("/api/portfolio");
    expect(portfolioRes.ok()).toBeTruthy();
    const portfolio = await portfolioRes.json();
    const row = portfolio.data.find((r: { projectId: string }) => r.projectId === projectId);
    expect(row).toBeTruthy();
    expect(row.leads).toBeGreaterThanOrEqual(1);
    expect(row.traffic).toBeGreaterThanOrEqual(1);
    expect(row.deliverables.evidence).toBe(true);
  } finally {
    // Keep the shared CI database clean even when assertions fail.
    await page.request.delete(`/api/projects/${projectId}`);
  }
});
