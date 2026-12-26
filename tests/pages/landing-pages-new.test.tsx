import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/dashboard/landing-pages/new",
}));

import NewLandingPagePage from "@/app/dashboard/landing-pages/new/page";

describe("Add landing page flow", () => {
  let postBody: Record<string, unknown> | null;

  beforeEach(() => {
    postBody = null;
    mocks.push.mockReset();
    window.history.replaceState(
      {},
      "",
      "/dashboard/landing-pages/new?projectId=proj-real&experimentId=exp-real"
    );

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === "/api/projects") {
          return Promise.resolve({
            ok: true,
            text: () =>
              Promise.resolve(
                JSON.stringify({
                  data: [
                    {
                      id: "proj-real",
                      name: "Client — Concept",
                      experiments: [{ id: "exp-real", name: "Concept — Sprint 1" }],
                    },
                  ],
                })
              ),
          });
        }
        if (url === "/api/landing-pages" && init?.method === "POST") {
          postBody = JSON.parse(String(init.body)) as Record<string, unknown>;
          const payload = {
            data: {
              id: "page-real",
              ...postBody,
              createdAt: "2026-12-26T00:00:00.000Z",
              updatedAt: "2026-12-26T00:00:00.000Z",
            },
          };
          return Promise.resolve({
            ok: true,
            text: () => Promise.resolve(JSON.stringify(payload)),
            json: () => Promise.resolve(payload),
          });
        }
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve(JSON.stringify({ data: [] })),
        });
      })
    );
  });

  it("creates a page under the real project/experiment with neutral copy", async () => {
    const { container } = render(<NewLandingPagePage />);

    expect(container.textContent).not.toMatch(/2,000\+|2\.1x|AI Suggest|AI Recommendation|Start Free Trial|proj-001/);

    fireEvent.click(await screen.findByRole("button", { name: /^Next/i }));

    const projectSelect = await screen.findByLabelText("Project");
    expect(projectSelect).toHaveValue("proj-real");
    expect(screen.getByLabelText("Experiment (optional)")).toHaveValue("exp-real");

    fireEvent.change(screen.getByLabelText("Page Name"), { target: { value: "Concept Hero Page" } });
    fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "A real client headline" } });
    fireEvent.change(screen.getByLabelText("Subheadline"), { target: { value: "A real client subheadline" } });

    fireEvent.click(screen.getByRole("button", { name: /^Next/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Publish Page/i }));

    await waitFor(() => {
      expect(mocks.push).toHaveBeenCalledWith("/dashboard/experiments?view=pages");
    });
    expect(postBody).toMatchObject({
      projectId: "proj-real",
      experimentId: "exp-real",
      name: "Concept Hero Page",
      headline: "A real client headline",
      subheadline: "A real client subheadline",
      status: "live",
    });
    expect(JSON.stringify(postBody)).not.toContain("proj-001");
  });
});
