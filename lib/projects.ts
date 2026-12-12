/**
 * Shared creation path for "project + first experiment + draft smoke page".
 *
 * Used by:
 * - POST /api/projects (onboarding wizard)
 * - POST /api/internal/intake (FirstMileDev website lead intake)
 *
 * Keeping both on one helper guarantees the wizard and intake produce the
 * same shape (naming, slug rules, quota behaviour), so the dashboard and
 * engagement conventions stay consistent.
 */
import { prisma } from "@/lib/prisma";
import { checkWorkspaceLimit } from "@/lib/plan-limits";

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "smoke-test"
  );
}

export interface CreateInitialValidationInput {
  workspaceId: string;
  productName: string;
  oneLiner?: string;
  description?: string;
  expectedPrice?: string;
  budget?: number;
  channel?: string[];
  /** Extra lines prepended to the project description (e.g. Client/Source). */
  descriptionPrefix?: string;
  /** Engagement fields (FirstMileDev pipeline) */
  clientName?: string;
  clientEmail?: string;
  contractRef?: string;
  stage?: string;
}

export interface CreateInitialValidationResult {
  project: { id: string; name: string; description: string; [key: string]: unknown };
  experiment: { id: string; [key: string]: unknown };
  landingPage: Record<string, unknown> | null;
}

export async function createInitialValidation(
  input: CreateInitialValidationInput
): Promise<CreateInitialValidationResult> {
  const productName = String(input.productName).trim();
  const description = [input.descriptionPrefix?.trim(), input.description || input.oneLiner || ""]
    .filter(Boolean)
    .join("\n\n");

  const project = await prisma.project.create({
    data: {
      workspaceId: input.workspaceId,
      name: productName,
      description,
      status: "idea",
      stage: input.stage || "intake",
      clientName: input.clientName || "",
      clientEmail: input.clientEmail || "",
      contractRef: input.contractRef || "",
    },
  });

  const experimentId = `exp-${Date.now()}`;
  const experiment = await prisma.experiment.create({
    data: {
      id: experimentId,
      projectId: project.id,
      name: `${productName} — Initial Validation`,
      status: "draft",
      budget: Number(input.budget) || 100,
      channel: JSON.stringify(input.channel || ["linkedin", "meta"]),
    },
  });

  // Initial smoke-test page so the flow ends with a usable page. Non-fatal:
  // if the landing-pages quota is exhausted or creation fails, the project +
  // experiment still succeed and a page can be created manually.
  let landingPage: Record<string, unknown> | null = null;
  try {
    const quota = await checkWorkspaceLimit(input.workspaceId, "landingPages");
    if (quota.allowed) {
      const priceMatch = String(input.expectedPrice || "").match(/\d+/);
      const priceAnchor = priceMatch ? Number(priceMatch[0]) * 100 : 4900;

      let slug = slugify(productName);
      for (let attempt = 0; attempt < 5; attempt++) {
        const existing = await prisma.landingPage.findUnique({ where: { slug } });
        if (!existing) break;
        slug = `${slugify(productName)}-${Date.now().toString(36).slice(-4)}${attempt || ""}`;
      }

      landingPage = (await prisma.landingPage.create({
        data: {
          projectId: project.id,
          experimentId,
          name: `${productName} Smoke Page`,
          template: "hero",
          headline: String(input.oneLiner || productName).trim(),
          subheadline: String(input.description || "").trim(),
          cta: "Reserve Early Access",
          positioning: "",
          status: "draft",
          slug,
          priceAnchor,
        },
      })) as unknown as Record<string, unknown>;
    }
  } catch (landingErr) {
    console.warn("Initial landing page creation failed (non-fatal):", landingErr);
    landingPage = null;
  }

  return {
    project: project as unknown as CreateInitialValidationResult["project"],
    experiment: experiment as unknown as CreateInitialValidationResult["experiment"],
    landingPage,
  };
}
