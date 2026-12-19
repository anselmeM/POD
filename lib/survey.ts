/**
 * Survey customization for public smoke-test pages.
 *
 * LandingPage.surveyQuestions stores a JSON string. The current format is:
 *
 *   { "problem": { "label": string, "options": string[] },
 *     "price":   { "label": string, "options": string[] } }
 *
 * Older pages stored a flat array of `{ id, question, type }` entries; those
 * (and anything malformed) fall back to the defaults below so a bad value can
 * never break the intent modal.
 */

export interface SurveyQuestionConfig {
  label: string;
  options: string[];
}

export interface SurveyConfig {
  problem: SurveyQuestionConfig;
  price: SurveyQuestionConfig;
}

export type SurveyQuestionKey = keyof SurveyConfig;

const MAX_LABEL_LENGTH = 200;
const MAX_OPTION_LENGTH = 120;
const MAX_OPTIONS = 8;

export const DEFAULT_SURVEY_CONFIG: SurveyConfig = {
  problem: {
    label: "What's the #1 frustration you need fixed?",
    options: [
      "Too much manual, repetitive workflow overhead",
      "Current tools are too slow, bloated, or overpriced",
      "Lack of real-time visibility & clear analytics",
      "Lost conversions and unpredictable customer churn",
      "Other",
    ],
  },
  price: {
    label: "What monthly price feels like a total no-brainer?",
    options: ["$19/mo", "$49/mo", "$99/mo", "$199/mo"],
  },
};

function sanitizeLabel(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().slice(0, MAX_LABEL_LENGTH);
  return trimmed || fallback;
}

function sanitizeOptions(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) return fallback;
  const options = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, MAX_OPTION_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_OPTIONS);
  return options.length > 0 ? options : fallback;
}

function sanitizeQuestion(value: unknown, defaults: SurveyQuestionConfig): SurveyQuestionConfig {
  const question =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    label: sanitizeLabel(question.label, defaults.label),
    options: sanitizeOptions(question.options, defaults.options),
  };
}

function cloneSurveyConfig(config: SurveyConfig): SurveyConfig {
  return {
    problem: { label: config.problem.label, options: [...config.problem.options] },
    price: { label: config.price.label, options: [...config.price.options] },
  };
}

/** Fresh copy of the defaults, safe to use as component state. */
export function defaultSurveyConfig(): SurveyConfig {
  return cloneSurveyConfig(DEFAULT_SURVEY_CONFIG);
}

/** Parse a stored surveyQuestions value, always returning a usable config. */
export function parseSurveyConfig(raw?: string | null): SurveyConfig {
  if (!raw) return defaultSurveyConfig();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return defaultSurveyConfig();
    }
    const record = parsed as Record<string, unknown>;
    return {
      problem: sanitizeQuestion(record.problem, DEFAULT_SURVEY_CONFIG.problem),
      price: sanitizeQuestion(record.price, DEFAULT_SURVEY_CONFIG.price),
    };
  } catch {
    return defaultSurveyConfig();
  }
}

/** Serialize a config for storage in LandingPage.surveyQuestions. */
export function serializeSurveyConfig(config: SurveyConfig): string {
  const clean = {
    problem: sanitizeQuestion(config.problem, DEFAULT_SURVEY_CONFIG.problem),
    price: sanitizeQuestion(config.price, DEFAULT_SURVEY_CONFIG.price),
  };
  return JSON.stringify(clean);
}

/** Coerce an API-supplied survey value into the JSON string stored on the page. */
export function normalizeSurveyQuestions(value: unknown): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value ?? []);
}
