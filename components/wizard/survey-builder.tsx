"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { SurveyConfig } from "@/lib/survey";

interface SurveyBuilderProps {
  value: SurveyConfig;
  onChange: (next: SurveyConfig) => void;
}

/**
 * Editor for the two-step intent survey shown on public smoke pages.
 * Copy and answer options are stored per landing page (surveyQuestions JSON),
 * so every client engagement can ask its own questions.
 */
export function SurveyBuilder({ value, onChange }: SurveyBuilderProps) {
  const updateQuestion = (
    key: "problem" | "price",
    patch: Partial<SurveyConfig["problem"]>
  ) => {
    onChange({ ...value, [key]: { ...value[key], ...patch } });
  };

  const updateOption = (key: "problem" | "price", index: number, text: string) => {
    const options = value[key].options.map((option, i) => (i === index ? text : option));
    updateQuestion(key, { options });
  };

  const addOption = (key: "problem" | "price") => {
    updateQuestion(key, { options: [...value[key].options, ""] });
  };

  const removeOption = (key: "problem" | "price", index: number) => {
    const options = value[key].options.filter((_, i) => i !== index);
    updateQuestion(key, { options: options.length > 0 ? options : [""] });
  };

  return (
    <div className="space-y-4">
      {(["problem", "price"] as const).map((key) => (
        <div key={key} className="rounded-xl border border-border/60 bg-card p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              {key === "problem" ? "Step 1 · Bottleneck question" : "Step 2 · Willingness-to-pay question"}
            </span>
            <button
              type="button"
              onClick={() => addOption(key)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Option
            </button>
          </div>
          <Input
            value={value[key].label}
            onChange={(e) => updateQuestion(key, { label: e.target.value })}
            className="text-sm bg-background"
            placeholder="Question text"
          />
          <div className="space-y-1.5">
            {value[key].options.map((option, index) => (
              <div key={index} className="flex items-center gap-1.5">
                <Input
                  value={option}
                  onChange={(e) => updateOption(key, index, e.target.value)}
                  className="text-xs h-8 bg-background"
                  placeholder="Answer option"
                />
                <button
                  type="button"
                  onClick={() => removeOption(key, index)}
                  className="p-1.5 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                  aria-label="Remove option"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
