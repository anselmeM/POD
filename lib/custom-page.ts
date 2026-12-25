/**
 * Custom HTML landing pages — shared helpers for the upload API, the public
 * `/raw/[slug]` document route, and the sandboxed iframe runtime.
 *
 * Custom HTML is intentionally served inside a sandboxed, opaque-origin frame
 * (CSP + iframe sandbox without `allow-same-origin`). The page can run its own
 * scripts but cannot touch app cookies, localStorage, or authenticated APIs.
 * A tiny injected bridge script forwards CTA clicks and scroll depth to the
 * trusted parent shell via `postMessage`, where existing tracking and the
 * intent modal live.
 */

/** Maximum accepted custom HTML document size (2 MB). */
export const CUSTOM_PAGE_MAX_BYTES = 2 * 1024 * 1024;

/** Attribute that marks clickable elements as the page CTA. */
export const CUSTOM_PAGE_CTA_ATTRIBUTE = "data-pod-cta";

/** Marker attribute on the injected bridge script tag. */
export const CUSTOM_PAGE_BRIDGE_ATTRIBUTE = "data-pod-bridge";

/** Message source marker so the parent ignores unrelated messages. */
export const CUSTOM_PAGE_BRIDGE_SOURCE = "pod-custom-page";

/** Scroll depth thresholds tracked for custom pages (percent). */
export const CUSTOM_PAGE_SCROLL_THRESHOLDS = [25, 50, 75] as const;

/**
 * Sandbox tokens applied to the custom page iframe AND its HTTP response.
 * `allow-same-origin` is deliberately absent: the document runs in an opaque
 * origin, isolated from the app's session cookies and storage.
 */
export const CUSTOM_PAGE_SANDBOX_TOKENS = [
  "allow-scripts",
  "allow-forms",
  "allow-popups",
  "allow-modals",
  "allow-downloads",
] as const;

export const CUSTOM_PAGE_IFRAME_SANDBOX = CUSTOM_PAGE_SANDBOX_TOKENS.join(" ");

/** CSP `sandbox` directive mirroring the iframe sandbox tokens. */
export const CUSTOM_PAGE_CSP = `sandbox ${CUSTOM_PAGE_IFRAME_SANDBOX}`;

export type CustomHtmlValidation =
  | { ok: true; html: string; sizeBytes: number }
  | { ok: false; error: string; code: "empty" | "invalid" | "too_large" };

const HTML_DOCUMENT_PATTERN = /<(?:!doctype\s+html|html|head|body)(?:\s|>)/i;

/** Byte length of a string as UTF-8 without relying on Node's Buffer. */
export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/**
 * Validates an uploaded custom HTML document: must be a non-empty HTML-like
 * document within the size limit. Returns the normalized content or an error.
 */
export function validateCustomHtml(input: unknown): CustomHtmlValidation {
  if (typeof input !== "string") {
    return { ok: false, error: "HTML content is required", code: "empty" };
  }
  const html = input.trim();
  if (!html) {
    return { ok: false, error: "HTML content is required", code: "empty" };
  }
  const sizeBytes = utf8ByteLength(html);
  if (sizeBytes > CUSTOM_PAGE_MAX_BYTES) {
    return { ok: false, error: "Custom HTML must be 2 MB or smaller", code: "too_large" };
  }
  if (!HTML_DOCUMENT_PATTERN.test(html)) {
    return {
      ok: false,
      error: "File does not look like an HTML document (expected <!DOCTYPE html> or <html>)",
      code: "invalid",
    };
  }
  return { ok: true, html, sizeBytes };
}

/**
 * Bridge script injected into the custom document before `</body>`.
 * Runs inside the sandboxed iframe and talks to the parent shell only via
 * `postMessage`. Kept dependency-free and safe to inline (no `</script>`).
 */
function buildBridgeScript(): string {
  return `(function () {
  var SOURCE = "${CUSTOM_PAGE_BRIDGE_SOURCE}";
  function post(payload) {
    payload.source = SOURCE;
    try { window.parent.postMessage(payload, "*"); } catch (e) {}
  }
  document.addEventListener("click", function (event) {
    if (event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var target = event.target;
    var el = target && target.closest ? target.closest("[${CUSTOM_PAGE_CTA_ATTRIBUTE}]") : null;
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    var label = ((el.getAttribute("aria-label") || el.textContent || "").replace(/\\s+/g, " ").trim()).slice(0, 80);
    post({ type: "cta", label: label });
  }, true);
  var sent = {};
  var thresholds = [${CUSTOM_PAGE_SCROLL_THRESHOLDS.join(", ")}];
  function checkScroll() {
    var doc = document.documentElement;
    var body = document.body || doc;
    var top = window.pageYOffset || doc.scrollTop || body.scrollTop || 0;
    var height = Math.max(doc.scrollHeight, body.scrollHeight);
    var viewport = window.innerHeight || doc.clientHeight;
    var max = height - viewport;
    if (max <= 0) return;
    var pct = Math.floor((top / max) * 100);
    for (var i = 0; i < thresholds.length; i++) {
      var t = thresholds[i];
      if (pct >= t && !sent[t]) {
        sent[t] = true;
        post({ type: "scroll", depth: t });
      }
    }
  }
  window.addEventListener("scroll", checkScroll, { passive: true });
  window.addEventListener("resize", checkScroll);
})();`;
}

export const CUSTOM_PAGE_BRIDGE_SCRIPT = buildBridgeScript();

/**
 * Injects the bridge script immediately before the last `</body>` tag, or
 * appends it when the document has no body close tag.
 */
export function injectCustomPageBridge(html: string): string {
  const scriptTag = `<script ${CUSTOM_PAGE_BRIDGE_ATTRIBUTE}>${CUSTOM_PAGE_BRIDGE_SCRIPT}</script>`;
  const bodyClose = /<\/body\s*>/gi;
  let match: RegExpExecArray | null;
  let last: RegExpExecArray | null = null;
  while ((match = bodyClose.exec(html)) !== null) {
    last = match;
  }
  if (!last) {
    return `${html}\n${scriptTag}`;
  }
  return `${html.slice(0, last.index)}${scriptTag}\n${html.slice(last.index)}`;
}

export type CustomPageMessage =
  | { type: "cta"; label: string }
  | { type: "scroll"; depth: number };

/**
 * Validates a `postMessage` payload coming from a custom page iframe. The
 * caller must additionally verify `event.source === iframe.contentWindow`.
 */
export function parseCustomPageMessage(data: unknown): CustomPageMessage | null {
  if (!data || typeof data !== "object") return null;
  const payload = data as Record<string, unknown>;
  if (payload.source !== CUSTOM_PAGE_BRIDGE_SOURCE) return null;

  if (payload.type === "cta") {
    return {
      type: "cta",
      label: typeof payload.label === "string" ? payload.label.slice(0, 80) : "",
    };
  }

  if (
    payload.type === "scroll" &&
    typeof payload.depth === "number" &&
    (CUSTOM_PAGE_SCROLL_THRESHOLDS as readonly number[]).includes(payload.depth)
  ) {
    return { type: "scroll", depth: payload.depth };
  }

  return null;
}

/**
 * Builds the `/raw/[slug]` URL for a custom page's sandboxed iframe. Adds a
 * cache-busting version param and — for non-live pages — the page's preview
 * token, since draft documents are only served with a valid token.
 */
export function buildCustomPageRawUrl(page: {
  slug: string;
  status?: string | null;
  customHtmlUpdatedAt?: string | null;
  previewToken?: string;
}): string {
  const params = new URLSearchParams();
  if (page.customHtmlUpdatedAt) params.set("v", page.customHtmlUpdatedAt);
  if (page.status !== "live" && page.previewToken) params.set("preview", page.previewToken);
  const query = params.toString();
  return `/raw/${encodeURIComponent(page.slug)}${query ? `?${query}` : ""}`;
}

export interface CustomHtmlMetaSource {
  sizeBytes: number;
  updatedAt: Date | string;
}

export interface CustomHtmlMeta {
  hasCustomHtml: boolean;
  customHtmlSize: number;
  customHtmlUpdatedAt: string | null;
}

function toIsoString(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

/** Maps a page's `CustomPageHtml` relation (if loaded) to API-facing metadata. */
export function customHtmlMeta(source: CustomHtmlMetaSource | null | undefined): CustomHtmlMeta {
  if (!source) {
    return { hasCustomHtml: false, customHtmlSize: 0, customHtmlUpdatedAt: null };
  }
  return {
    hasCustomHtml: true,
    customHtmlSize: source.sizeBytes,
    customHtmlUpdatedAt: toIsoString(source.updatedAt),
  };
}

/**
 * Removes the `customPageHtml` relation from a landing-page record and
 * replaces it with lightweight `hasCustomHtml` metadata for API responses.
 */
export function withCustomHtmlMeta<T extends { customPageHtml?: CustomHtmlMetaSource | null }>(
  page: T
): Omit<T, "customPageHtml"> & CustomHtmlMeta {
  const { customPageHtml, ...rest } = page;
  return { ...rest, ...customHtmlMeta(customPageHtml) };
}
