import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { getClientIp, checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";
import { arePreorderDepositsLive } from "@/lib/stripe";

export async function POST(request: NextRequest) {
  // Public endpoint (called by visitors on /p/[slug]) — creates Stripe
  // Checkout sessions, so rate-limit per IP to prevent session-spam abuse.
  const clientIp = getClientIp(request);
  const rateLimitResult = checkRateLimit(`preorder:${clientIp}`, {
    limit: 10,
    windowMs: 60000,
  });
  if (!rateLimitResult.success) {
    return createRateLimitResponse(rateLimitResult);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const {
      slug,
      email,
      name = "Founding Backer",
      company = "",
      role = "",
      trackingParams = {},
    } = body;

    if (!slug) {
      return NextResponse.json({ error: "Landing page slug is required" }, { status: 400 });
    }

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "A valid email is required" }, { status: 400 });
    }

    const page = await prisma.landingPage.findUnique({
      where: { slug },
      include: {
        experiment: true,
        project: {
          select: {
            id: true,
            workspaceId: true,
          },
        },
      },
    });

    if (!page) {
      return NextResponse.json({ error: "Landing page not found" }, { status: 404 });
    }

    if (!page.preorderEnabled) {
      return NextResponse.json(
        { error: "Pre-orders are not enabled for this page" },
        { status: 403 }
      );
    }

    // Production with a test key (or no key) must never create reservations:
    // fake "paid" evidence would flow into client reports.
    if (process.env.NODE_ENV === "production" && !arePreorderDepositsLive()) {
      return NextResponse.json(
        { error: "Card reservations are not available right now — join the waitlist instead." },
        { status: 503 }
      );
    }

    const depositAmount = page.depositAmount || 100; // in cents, default $1.00
    const priceAnchor = page.priceAnchor || 4900; // in cents, default $49.00
    const depositDisplay = (depositAmount / 100).toFixed(2);
    const anchorDisplay = (priceAnchor / 100).toFixed(0);

    const stripe = getStripe();
    // Prefer the configured app URL for Stripe return URLs — never let a
    // caller-supplied Origin/Referer dictate where Stripe redirects buyers.
    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      request.headers.get("origin") ||
      request.headers.get("referer")?.split("/p/")[0] ||
      "http://localhost:3000";

    // 1. If Stripe is configured with live/test secret key
    if (stripe) {
      try {
        const session = await stripe.checkout.sessions.create({
          payment_method_types: ["card"],
          mode: "payment",
          customer_email: email,
          line_items: [
            {
              price_data: {
                currency: "usd",
                product_data: {
                  name: `Pre-Order Founding Reservation: ${page.name}`,
                  description: `Refundable $${depositDisplay} hold securing founding pricing ($${anchorDisplay}/mo) on launch.`,
                },
                unit_amount: depositAmount,
              },
              quantity: 1,
            },
          ],
          metadata: {
            type: "preorder_reservation",
            slug: page.slug,
            landingPageId: page.id,
            workspaceId: page.project?.workspaceId || "",
            experimentId: page.experimentId || "",
            backerName: name,
            backerEmail: email,
            backerCompany: company || "",
            backerRole: role || "",
            depositAmount: String(depositAmount),
            utm_source: String(trackingParams?.utm_source || ""),
            utm_medium: String(trackingParams?.utm_medium || ""),
            utm_campaign: String(trackingParams?.utm_campaign || ""),
            utm_content: String(trackingParams?.utm_content || ""),
            utm_term: String(trackingParams?.utm_term || ""),
            gclid: String(trackingParams?.gclid || ""),
            fbclid: String(trackingParams?.fbclid || ""),
            li_fat_id: String(trackingParams?.li_fat_id || ""),
          },
          success_url: `${origin}/p/${slug}?preorder_success=1&session_id={CHECKOUT_SESSION_ID}&email=${encodeURIComponent(
            email
          )}`,
          cancel_url: `${origin}/p/${slug}?preorder_cancelled=1`,
        });

        return NextResponse.json({
          success: true,
          url: session.url,
          sessionId: session.id,
          depositAmount,
          priceAnchor,
        });
      } catch (stripeErr) {
        console.warn("Stripe Checkout creation failed:", stripeErr);
        if (process.env.NODE_ENV === "production") {
          // Never simulate a successful payment in production — a silent
          // fallback would tell the buyer they reserved while no money moved
          // and no lead was captured against a real session.
          return NextResponse.json(
            { error: "Pre-order checkout is temporarily unavailable. Please try again shortly." },
            { status: 503 }
          );
        }
      }
    }

    if (!stripe && process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Pre-order checkout is not configured" },
        { status: 503 }
      );
    }

    // 2. Fallback / Test Simulation Mode (non-production only: works offline,
    // with unconfigured keys, or during testing)
    const simulatedSessionId = `preorder_sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const redirectUrl = `${origin}/p/${slug}?preorder_success=1&session_id=${simulatedSessionId}&email=${encodeURIComponent(
      email
    )}&mock=true`;

    return NextResponse.json({
      success: true,
      url: redirectUrl,
      sessionId: simulatedSessionId,
      mock: true,
      depositAmount,
      priceAnchor,
      message: "Pre-order reservation simulated successfully (Stripe test mode).",
    });
  } catch (error) {
    console.error("Error in preorder endpoint:", error);
    return NextResponse.json({ error: "Failed to initiate pre-order reservation" }, { status: 500 });
  }
}
