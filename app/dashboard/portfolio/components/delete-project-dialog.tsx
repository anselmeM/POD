"use client";

import { Button } from "@/components/ui/button";

interface DeleteProjectDialogProps {
  projectName: string;
  deleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteProjectDialog({
  projectName,
  deleting,
  error,
  onCancel,
  onConfirm,
}: DeleteProjectDialogProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={() => !deleting && onCancel()}
    >
      <div
        className="bg-surface rounded-2xl border border-border p-6 max-w-md w-full shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-text-primary">Delete this project?</h3>
        <p className="text-sm text-text-secondary">
          <span className="font-medium text-text-primary">{projectName}</span> will be permanently
          removed along with all its experiments, landing pages, leads, signal events, and AI
          insights. This cannot be undone.
        </p>
        {error && (
          <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2" role="alert">
            {error}
          </p>
        )}
        <div className="flex gap-3 justify-end">
          <Button variant="secondary" onClick={onCancel} disabled={deleting}>
            Cancel
          </Button>
          <Button className="bg-red-600 hover:bg-red-500 text-white" onClick={onConfirm} disabled={deleting}>
            {deleting ? "Deleting…" : "Delete permanently"}
          </Button>
        </div>
      </div>
    </div>
  );
}
