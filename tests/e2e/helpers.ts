import { expect, type Page } from "@playwright/test";

export const E2E_PASSWORD = "e2e-password-123";

/**
 * Provisions a unique Better Auth user through the real auth HTTP endpoints.
 * The session cookie lands in the browser context jar, so both page
 * navigations and page.request calls are authenticated afterwards.
 */
export async function provisionUser(page: Page, prefix: string) {
  const stamp = Date.now();
  const email = `e2e-${prefix}-${stamp}@example.com`;
  const name = `E2E ${prefix}`;

  const signUp = await page.request.post("/api/auth/sign-up/email", {
    data: { email, password: E2E_PASSWORD, name },
  });
  if (!signUp.ok()) {
    const signIn = await page.request.post("/api/auth/sign-in/email", {
      data: { email, password: E2E_PASSWORD },
    });
    expect(signIn.ok()).toBeTruthy();
  }

  return { email, name };
}

/** Deletes the caller's workspace project with the given name (best effort). */
export async function deleteProjectByName(page: Page, name: string) {
  const res = await page.request.get("/api/projects");
  if (!res.ok()) return;
  const body = (await res.json()) as { data?: Array<{ id: string; name: string }> };
  const project = body.data?.find((p) => p.name === name);
  if (project) {
    await page.request.delete(`/api/projects/${project.id}`);
  }
}
