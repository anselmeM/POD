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

function cleanString(value: unknown, fallback: string, maxLength = 200): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed || fallback;
}

function cleanOptions(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const options = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 8);
  return options.length > 0 ? options : fallback;
}

/** Parse a stored surveyQuestions value, always returning a usable config. */
export function parseSurveyConfig(raw?: string | null): SurveyConfig {
  if (!raw) return DEFAULT_SURVEY_CONFIG;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return DEFAULT_SURVEY_CONFIG;
    }
    const record = parsed as Record<string, unknown>;
    const problem = (record.problem || {}) as Record<string, unknown>;
    const price = (record.price || {}) as Record<string, unknown>;
    return {
      problem: {
        label: cleanString(problem.label, DEFAULT_SURVEY_CONFIG.problem.label),
        options: cleanOptions(problem.options, DEFAULT_SURVEY_CONFIG.problem.options),
      },
      price: {
        label: cleanString(price.label, DEFAULT_SURVEY_CONFIG.price.label),
        options: cleanOptions(price.options, DEFAULT_SURVEY_CONFIG.price.options),
      },
    };
  } catch {
    return DEFAULT_SURVEY_CONFIG;
  }
}

/** Serialize a config for storage in LandingPage.surveyQuestions. */
export function serializeSurveyConfig(config: SurveyConfig): string {
  return JSON.stringify({
    problem: {
      label: config.problem.label.trim().slice(0, 200),
      options: config.problem.options.map((o) => o.trim().slice(0, 120)).filter(Boolean).slice(0, 8),
    },
    price: {
      label: config.price.label.trim().slice(0, 200),
      options: config.price.options.map((o) => o.trim().slice(0, 120)).filter(Boolean).slice(0, 8),
    },
  });
}
