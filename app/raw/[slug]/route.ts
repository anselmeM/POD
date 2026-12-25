/**
 * GET /raw/[slug]
 *
 * Serves the stored custom HTML document for a landing page. The response is
 * locked down with a CSP `sandbox` directive (no `allow-same-origin`), so the
 * document runs in an opaque origin even if opened directly — it cannot read
 * app cookies, storage, or authenticated APIs. The bridge script injected
 * before `</body>` forwards CTA clicks and scroll depth to the parent shell.
 *
 * Non-live pages (draft/paused/archived) are only served with a valid
 * `?preview=<token>` scoped to that page; live pages are public.
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  CUSTOM_PAGE_CSP,
  injectCustomPageBridge,
} from "@/lib/custom-page";
import { verifyPagePreviewToken } from "@/lib/page-preview-token";

function plainText(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  const page = await prisma.landingPage.findUnique({
    where: { slug },
    select: {
      id: true,
      status: true,
      template: true,
      customPageHtml: { select: { html: true } },
    },
  });

  if (!page || page.template !== "custom" || !page.customPageHtml?.html) {
    return plainText("Not found", 404);
  }

  // Draft/paused/archived pages are not public: require the page's preview token.
  if (page.status !== "live") {
    const token = request.nextUrl.searchParams.get("preview");
    if (!verifyPagePreviewToken(page.id, token)) {
      return plainText("Not found", 404);
    }
  }

  return new Response(injectCustomPageBridge(page.customPageHtml.html), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": CUSTOM_PAGE_CSP,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
