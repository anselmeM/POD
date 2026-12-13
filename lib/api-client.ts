/**
 * Typed JSON fetch wrapper for client components.
 *
 * Normalizes the two things every dashboard page was re-implementing:
 * parsing JSON safely and turning non-2xx responses into a readable Error.
 * Network failures become ApiError with status 0; callers can branch on
 * `err instanceof ApiError && err.status === 404`.
 */

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function errorMessage(body: unknown, status: number): string {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof (body as { error: unknown }).error === "string"
  ) {
    return (body as { error: string }).error;
  }
  return `Request failed (${status})`;
}

export async function apiFetch<T>(input: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(input, { ...init, headers });
  } catch (err) {
    throw new ApiError(err instanceof Error ? err.message : "Network request failed", 0);
  }

  const body = await parseBody(res);
  if (!res.ok) {
    throw new ApiError(errorMessage(body, res.status), res.status);
  }
  return body as T;
}

export function apiGet<T>(
  input: string,
  init?: Omit<RequestInit, "method" | "body">
): Promise<T> {
  return apiFetch<T>(input, { ...init, method: "GET" });
}

export function apiSend<T>(
  input: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
  init?: Omit<RequestInit, "method" | "body">
): Promise<T> {
  return apiFetch<T>(input, {
    ...init,
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
