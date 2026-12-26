import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ChannelAttribution } from "@/app/dashboard/traffic/components/ChannelAttribution";

const baseProps = {
  attribution: [],
  attributionLoading: false,
  totalVisitors: 0,
  totalLeads: 0,
  topChannel: "",
  targetVisitors: 250,
  setTargetVisitors: () => {},
  estimatedCpc: 2.2,
  setEstimatedCpc: () => {},
  expectedCvr: 6.5,
  setExpectedCvr: () => {},
  calculatedBudget: { totalCost: 0, projectedLeads: 0, costPerLead: 0 },
};

describe("ChannelAttribution empty state", () => {
  it("does not invent a top converting channel or benchmark CPCs when no data exists", () => {
    render(<ChannelAttribution {...baseProps} />);

    expect(screen.getByText("No winning channel yet")).toBeInTheDocument();
    expect(screen.queryByText(/Top Converting Channel: LinkedIn Ads/i)).toBeNull();
    expect(screen.queryByText(/Meta: ~\$1\.20/i)).toBeNull();
    expect(screen.queryByText(/Google: ~\$2\.80/i)).toBeNull();
    expect(screen.queryByText(/LinkedIn: ~\$4\.80/i)).toBeNull();
    expect(screen.getByText(/Planning estimates only/i)).toBeInTheDocument();
    expect(screen.getByText(/No attribution data recorded yet/i)).toBeInTheDocument();
  });
});
