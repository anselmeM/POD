import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import HelpPage from "@/app/dashboard/help/page";

describe("Help page", () => {
  it("links to real in-app resources and documents actual behavior", () => {
    const { container } = render(<HelpPage />);
    expect(container.textContent).not.toContain("podengine.com");
    expect(container.querySelector('a[href="/dashboard/experiments/new"]')).not.toBeNull();
    expect(container.querySelector('a[href="/dashboard/leads"]')).not.toBeNull();
    expect(container.querySelector('a[href="/dashboard/portfolio"]')).not.toBeNull();

    fireEvent.click(screen.getByText(/How is traffic split between variants/i));
    expect(screen.getByText(/does not automatically split or hash incoming traffic/i)).toBeInTheDocument();
  });
});
