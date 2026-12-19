"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import type {
  SurveyConfig,
  SurveyQuestionConfig,
  SurveyQuestionKey,
} from "@/lib/survey";

const QUESTION_KEYS: SurveyQuestionKey[] = ["problem", "price"];

const QUESTION_HEADINGS: Record<SurveyQuestionKey, string> = {
  problem: "Step 1 · Bottleneck question",
  price: "Step 2 · Willingness-to-pay question",
};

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
    key: SurveyQuestionKey,
    patch: Partial<SurveyQuestionConfig>
  ) => {
    onChange({ ...value, [key]: { ...value[key], ...patch } });
  };

  return (
    <div className="space-y-4">
      {QUESTION_KEYS.map((key) => (
        <QuestionEditor
          key={key}
          heading={QUESTION_HEADINGS[key]}
          question={value[key]}
          onChange={(patch) => updateQuestion(key, patch)}
        />
      ))}
    </div>
  );
}

interface QuestionEditorProps {
  heading: string;
  question: SurveyQuestionConfig;
  onChange: (patch: Partial<SurveyQuestionConfig>) => void;
}

function QuestionEditor({ heading, question, onChange }: QuestionEditorProps) {
  const updateOption = (index: number, text: string) => {
    onChange({
      options: question.options.map((option, i) => (i === index ? text : option)),
    });
  };

  const addOption = () => {
    onChange({ options: [...question.options, ""] });
  };

  const removeOption = (index: number) => {
    const remaining = question.options.filter((_, i) => i !== index);
    onChange({ options: remaining.length > 0 ? remaining : [""] });
  };

  return (
    <div className="rounded-xl border border-border/60 bg-card p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">{heading}</span>
        <button
          type="button"
          onClick={addOption}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
        >
          <Plus className="w-3 h-3" /> Option
        </button>
      </div>
      <Input
        value={question.label}
        onChange={(e) => onChange({ label: e.target.value })}
        className="text-sm bg-background"
        placeholder="Question text"
      />
      <div className="space-y-1.5">
        {question.options.map((option, index) => (
          <div key={index} className="flex items-center gap-1.5">
            <Input
              value={option}
              onChange={(e) => updateOption(index, e.target.value)}
              className="text-xs h-8 bg-background"
              placeholder="Answer option"
            />
            <button
              type="button"
              onClick={() => removeOption(index)}
              className="p-1.5 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
              aria-label="Remove option"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
