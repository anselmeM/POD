export interface ApiSuccess<T> {
  ok: true;
  status: number;
  data: T;
}

export interface ApiFailure {
  ok: false;
  status: number;
  error: string;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function textOrFallback(value: unknown, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

function summarizeNonJson(text: string): string {
  return text
    .replace(/<[^>]*>?/gm, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 160);
}

/**
 * Reads a fetch Response as JSON without throwing on empty, HTML, or proxy
 * bodies, so callers get a readable error instead of a SyntaxError.
 */
export async function parseApiResponse<T>(
  res: Response,
  actionName: string
): Promise<ApiResult<T>> {
  let text: string;
  try {
    text = await res.text();
  } catch {
    return {
      ok: false,
      status: res.status || 0,
      error: `Network error while reading response for ${actionName}.`,
    };
  }

  let json: unknown = null;
  if (text.trim().length > 0) {
    try {
      json = JSON.parse(text);
    } catch {
      return {
        ok: false,
        status: res.status,
        error: `Server responded with non-JSON (${res.status}) during ${actionName}: ${
          summarizeNonJson(text) || res.statusText || "Unexpected response"
        }`,
      };
    }
  }

  if (!res.ok) {
    const body = isRecord(json) ? json : {};
    return {
      ok: false,
      status: res.status,
      error: textOrFallback(
        body.error,
        textOrFallback(body.message, `Failed to ${actionName} (HTTP ${res.status})`)
      ),
    };
  }

  return { ok: true, status: res.status, data: json as T };
}

/** Unwraps a successful result or throws the returned error message. */
export function requireApiData<T>(result: ApiResult<T>): T {
  if (result.ok) return result.data;
  throw new Error(result.error);
}
