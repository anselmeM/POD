/**
 * Copy text to the clipboard with a legacy fallback.
 *
 * `navigator.clipboard` is unavailable on insecure origins and can reject in
 * embedded/permission-restricted contexts. Falling back to a hidden textarea
 * keeps "copy link" usable there; callers get a boolean so they can show the
 * URL for manual copying when both paths fail.
 */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to execCommand
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}
