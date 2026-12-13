import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { EngagementEditor } from "@/app/dashboard/portfolio/components/engagement-editor";
import type { EditorState } from "@/app/dashboard/portfolio/types";

const editor: EditorState = {
  projectId: "proj-1",
  name: "Acme — Copilot",
  stage: "sprint",
  clientName: "Acme Robotics",
  clientEmail: "billing@acme.example",
  contractRef: "PO-1",
  amount: "2000",
  paid: true,
  paidDate: "2026-12-01",
  sprintStart: "2026-12-02",
  sprintEnd: "2026-12-16",
  adSpend: "500",
  leads: 4,
  retention: "2027-03-01",
  reportSent: false,
  reportSentDate: "2026-12-12",
  reportViews: 2,
  reportLastViewed: "2026-12-12T10:00:00.000Z",
  followUpOutcome: "",
  deliverables: {
    intake: true,
    pageLive: true,
    evidence: true,
    reportSent: false,
    followUpDecided: false,
    completed: 3,
    total: 5,
  },
};

function setup(overrides: Partial<EditorState> = {}) {
  const onChange = vi.fn();
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <EngagementEditor
      editor={{ ...editor, ...overrides }}
      saving={false}
      saveError={null}
      onChange={onChange}
      onSave={onSave}
      onClose={onClose}
    />
  );
  return { onChange, onSave, onClose };
}

describe("EngagementEditor", () => {
  it("renders the money model and checklist progress", () => {
    setup();
    expect(screen.getByText("Engagement")).toBeTruthy();
    expect(screen.getByText(/What the client pays FirstMileDev/)).toBeTruthy();
    expect(screen.getByText(/Traffic cost, separate from your fee/)).toBeTruthy();
    expect(screen.getByText("3/5")).toBeTruthy();
    expect(screen.getByText(/opened 2×/)).toBeTruthy();
  });

  it("emits draft updates for fields and the report checkbox", () => {
    const { onChange } = setup();
    fireEvent.change(screen.getByDisplayValue("Acme Robotics"), {
      target: { value: "Acme Labs" },
    });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ clientName: "Acme Labs" }));

    fireEvent.click(screen.getByLabelText("Sent"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ reportSent: true }));
  });

  it("emits the follow-up outcome and save/cancel actions", () => {
    const { onChange, onSave, onClose } = setup();
    const selects = document.querySelectorAll("select");
    fireEvent.change(selects[selects.length - 1], { target: { value: "mvp" } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ followUpOutcome: "mvp" }));

    fireEvent.click(screen.getByText("Save engagement"));
    expect(onSave).toHaveBeenCalled();

    fireEvent.click(screen.getByText("Cancel"));
    expect(onClose).toHaveBeenCalled();
  });

  it("shows save errors", () => {
    render(
      <EngagementEditor
        editor={editor}
        saving={false}
        saveError="amountCents must be a non-negative integer"
        onChange={vi.fn()}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByRole("alert").textContent).toContain("non-negative");
  });
});
