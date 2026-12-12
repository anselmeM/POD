import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// Better Auth client mock (replaced the Clerk mocks in the auth migration).
// Shape mirrors what components consume: useSession() → { data: { user }, isPending }.
vi.mock("better-auth/react", () => ({
  createAuthClient: () => ({
    useSession: () => ({
      data: {
        user: {
          id: "usr-demo",
          name: "Alex Morgan",
          email: "alex@example.com",
          image: null,
          emailVerified: true,
        },
        session: {
          id: "sess-demo",
          userId: "usr-demo",
          token: "test-token",
          expiresAt: new Date(Date.now() + 60_000),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      isPending: false,
      error: null,
    }),
    signIn: {
      email: vi.fn().mockResolvedValue({ data: {}, error: null }),
    },
    signUp: {
      email: vi.fn().mockResolvedValue({ data: {}, error: null }),
    },
    signOut: vi.fn().mockResolvedValue({ data: {}, error: null }),
  }),
}));

// Proxy cookie check: pretend a session cookie is always present in tests.
vi.mock("better-auth/cookies", () => ({
  getSessionCookie: () => "test-session-cookie",
  getCookieCache: () => null,
}));

// Server instance mock for any module graph that pulls in lib/auth-server.
vi.mock("better-auth", () => ({
  betterAuth: vi.fn(() => ({
    api: {
      getSession: vi.fn().mockResolvedValue({
        user: { id: "usr-demo", name: "Alex Morgan", email: "alex@example.com", image: null },
        session: { id: "sess-demo", userId: "usr-demo", token: "test-token", expiresAt: new Date(Date.now() + 60_000), createdAt: new Date(), updatedAt: new Date() },
      }),
    },
    handler: vi.fn(),
  })),
}));

vi.mock("better-auth/next-js", () => ({
  toNextJsHandler: () => ({ GET: vi.fn(), POST: vi.fn() }),
  nextCookies: () => ({}),
}));
