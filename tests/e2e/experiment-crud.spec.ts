import { test, expect } from "@playwright/test";
import { deleteProjectByName, provisionUser } from "./helpers";

test("experiment wizard creates, lists, and deletes a smoke test", async ({ page }) => {
  await provisionUser(page, "experiment");
  const productName = `E2E Exp ${Date.now()}`;
  const experimentName = `${productName} Smoke Test`;

  try {
    // On the trial plan the wizard's launch publishes two variant pages, so
    // the draft page created with the project would push it past the quota.
    // Pre-create the project and drop that draft page; the wizard then reuses
    // the project by name (see ensureProjectId) and has room for both variants.
    const createRes = await page.request.post("/api/projects", {
      data: { productName, description: "Created by tests/e2e/experiment-crud.spec.ts" },
    });
    expect(createRes.ok()).toBeTruthy();
    const created = await createRes.json();
    const draftPage = created.landingPage as { id: string } | null;
    if (draftPage) {
      const removeDraft = await page.request.delete(`/api/landing-pages/${draftPage.id}`);
      expect(removeDraft.ok()).toBeTruthy();
    }

    const projectsLoaded = page.waitForResponse(
      (res) => res.url().endsWith("/api/projects") && res.request().method() === "GET"
    );
    await page.goto("/dashboard/experiments/new");
    await projectsLoaded;

    // Step 1: Concept
    await page.getByPlaceholder("e.g. DocuFlow AI").fill(productName);
    await page
      .getByPlaceholder("e.g. Reconcile client invoices and receipts automatically in 15 seconds without spreadsheets.")
      .fill("Automate E2E reporting in seconds");
    await page.getByRole("button", { name: /Next: Define the Offer/ }).click();

    // Step 2: Offer (defaults are valid)
    await expect(
      page.getByRole("heading", { name: /What is your offer & commitment model\?/ })
    ).toBeVisible();
    await page.getByRole("button", { name: /Next: Choose Template/ }).click();

    // Step 3: Template & Launch
    await page.getByRole("button", { name: /Launch 60-Second Smoke Test/ }).click();
    await expect(page.getByRole("heading", { name: `${productName} is Live!` })).toBeVisible({
      timeout: 30_000,
    });

    // Open the experiment detail page from the launch screen
    await page.getByRole("link", { name: /View Experiment Analytics/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/experiments\/(?!new$)[^/]+/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: experimentName })).toBeVisible({
      timeout: 15_000,
    });

    // View in the experiments list
    await page.goto("/dashboard/experiments");
    await expect(page.getByText(experimentName).first()).toBeVisible({ timeout: 10_000 });

    // Delete via API (to keep the shared CI database clean)
    const projectsRes = await page.request.get("/api/projects");
    expect(projectsRes.ok()).toBeTruthy();
    const projects = (await projectsRes.json()) as {
      data?: Array<{ id: string; name: string }>;
    };
    const project = projects.data?.find((p) => p.name === productName);
    expect(project).toBeTruthy();
    const deleteRes = await page.request.delete(`/api/projects/${project!.id}`);
    expect(deleteRes.ok()).toBeTruthy();

    await page.goto("/dashboard/experiments");
    await expect(page.getByText("No experiments yet")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(experimentName)).not.toBeVisible();
  } finally {
    await deleteProjectByName(page, productName);
  }
});
