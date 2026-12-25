import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";

vi.mock("@/lib/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/stripe")>();
  return { ...actual, getStripe: vi.fn() };
});
vi.mock("@/lib/webhooks", () => ({
  dispatchAdWebhooks: vi.fn().mockResolvedValue({ dispatched: 1 }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    landingPage: { findFirst: vi.fn(), update: vi.fn() },
    lead: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    experiment: { update: vi.fn() },
    notification: { create: vi.fn() },
  },
}));

import { getStripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { dispatchAdWebhooks } from "@/lib/webhooks";
import { POST as webhookPost } from "@/app/api/webhooks/stripe/route";

describe("Stripe preorder webhook", () => {
  const origSecret = process.env.STRIPE_WEBHOOK_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (origSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = origSecret;
  });

  const signedReq = (payload: unknown) => {
    (getStripe as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      webhooks: { constructEvent: (raw: string) => JSON.parse(raw) },
    });
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    return {
      text: async () => JSON.stringify(payload),
      headers: new Headers({ "stripe-signature": "t_test_sig" }),
    } as never;
  };

  it("rejects unsigned webhook payloads with 400", async () => {
    (getStripe as unknown as ReturnType<typeof vi.fn>).mockReturnValue(null);
    const req = {
      text: async () => JSON.stringify({ type: "checkout.session.completed" }),
      headers: new Headers(),
    } as never;
    const res = await webhookPost(req);
    expect(res.status).toBe(400);
    expect(prisma.lead.create).not.toHaveBeenCalled();
  });

  it("processes preorder_reservation checkout.session.completed and creates a lead", async () => {
    (prisma.landingPage.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "lp-99",
      slug: "ai-crm",
      name: "AI CRM",
      experimentId: "exp-99",
      project: { workspaceId: "ws-001" },
    });
    (prisma.lead.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (prisma.lead.create as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "lead-new" });
    (prisma.landingPage.update as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({});
    (prisma.experiment.update as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({});
    (prisma.notification.create as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({});

    const req = signedReq({
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_preorder_123",
          amount_total: 1000,
          customer_details: { email: "backer@example.com", name: "Backer Bob" },
          metadata: {
            type: "preorder_reservation",
            slug: "ai-crm",
            landingPageId: "lp-99",
            depositAmount: "1000",
            utm_source: "meta",
            fbclid: "fb_123",
          },
        },
      },
    });

    const res = await webhookPost(req);
    expect(res.status).toBe(200);
    expect(prisma.lead.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: "backer@example.com",
          isPreorder: true,
          depositAmount: 1000,
          stripeSessionId: "cs_test_preorder_123",
        }),
      })
    );
    expect(dispatchAdWebhooks).toHaveBeenCalled();
  });

  it("does not duplicate notifications or ad conversions when Stripe replays the event", async () => {
    (prisma.landingPage.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "lp-99",
      slug: "ai-crm",
      name: "AI CRM",
      experimentId: "exp-99",
      project: { workspaceId: "ws-001" },
    });
    (prisma.lead.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "lead-existing",
      isPreorder: true,
      stripeSessionId: "cs_test_preorder_123",
    });
    (prisma.lead.update as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({});

    const req = signedReq({
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_preorder_123",
          amount_total: 1000,
          metadata: {
            type: "preorder_reservation",
            slug: "ai-crm",
            landingPageId: "lp-99",
            depositAmount: "1000",
            workspaceId: "ws-001",
          },
        },
      },
    });

    const res = await webhookPost(req);
    expect(res.status).toBe(200);
    expect(prisma.lead.create).not.toHaveBeenCalled();
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(dispatchAdWebhooks).not.toHaveBeenCalled();
  });

  it("never creates a lead with a fake experiment id when the page has no experiment", async () => {
    (prisma.landingPage.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "lp-99",
      slug: "ai-crm",
      name: "AI CRM",
      experimentId: null,
      project: { workspaceId: "ws-001" },
    });
    (prisma.lead.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const req = signedReq({
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_preorder_noexp",
          amount_total: 1000,
          metadata: {
            type: "preorder_reservation",
            slug: "ai-crm",
            landingPageId: "lp-99",
            depositAmount: "1000",
            workspaceId: "ws-001",
          },
        },
      },
    });

    const res = await webhookPost(req);
    expect(res.status).toBe(200);
    expect(prisma.lead.create).not.toHaveBeenCalled();
  });
});
