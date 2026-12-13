import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { copyText } from "@/lib/clipboard";

function setClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
}

describe("lib/clipboard", () => {
  beforeEach(() => {
    setClipboard(vi.fn().mockResolvedValue(undefined));
  });
  afterEach(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    vi.restoreAllMocks();
  });

  it("uses navigator.clipboard when available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    await expect(copyText("https://pod.example/r/token")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://pod.example/r/token");
  });

  it("falls back to a hidden textarea when the clipboard rejects", async () => {
    setClipboard(vi.fn().mockRejectedValue(new Error("blocked")));
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true });

    await expect(copyText("manual")).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("returns false when both paths fail", async () => {
    setClipboard(vi.fn().mockRejectedValue(new Error("blocked")));
    Object.defineProperty(document, "execCommand", {
      value: vi.fn().mockReturnValue(false),
      configurable: true,
    });
    await expect(copyText("manual")).resolves.toBe(false);
  });
});
