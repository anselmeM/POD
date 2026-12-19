import { test, expect } from "@playwright/test";
import { deleteProjectByName, provisionUser } from "./helpers";

test("onboarding wizard creates project and redirects", async ({ page }) => {
  await provisionUser(page, "onboarding");
  const productName = `E2E Product ${Date.now()}`;

  try {
    await page.goto("/onboarding");

    // Step 1: Product
    await page.getByLabel("Product Name").fill(productName);
    await page.getByLabel("One-Line Description").fill("E2E tagline for validation");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 2: Problem
    await page.getByLabel("Core Problem").fill("Manual reporting wastes time");
    await page.getByLabel("Existing Alternatives").fill("Spreadsheets, Notion");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 3: Pricing/Business
    await page.getByLabel("Expected Price Range").fill("$49-99");
    await page.getByLabel("Business Model").fill("SaaS subscription");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 4: Full description
    await page.getByLabel("Full Description").fill("E2E full description of the product idea for testing.");
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 5: Audience
    const jobTitle = page.getByLabel("Job Title");
    if (await jobTitle.isVisible()) {
      await jobTitle.fill("Operations Manager");
      const industry = page.getByLabel("Industry");
      if (await industry.isVisible()) await industry.fill("SaaS");
      const companySize = page.getByLabel("Company Size");
      if (await companySize.isVisible()) await companySize.fill("20-200");
    }
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // Step 6: Review / Launch
    await page.getByRole("button", { name: "Launch" }).last().click();
    await expect(page).toHaveURL(/\/dashboard\/experiments\//, { timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: `${productName} — Initial Validation` })
    ).toBeVisible({ timeout: 15_000 });
  } finally {
    // Keep the shared CI database clean even when assertions fail.
    await deleteProjectByName(page, productName);
  }
});
