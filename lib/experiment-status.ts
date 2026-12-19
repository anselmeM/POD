/**
 * Experiment status helpers.
 *
 * Canonical active status is "running" (see ExperimentStatus in lib/types.ts,
 * the onboarding wizard, seed, and dashboard); "testing"/"active" are legacy
 * values still present in seed/demo data and older rows, so they must be
 * recognized too.
 */
const ACTIVE_EXPERIMENT_STATUSES = ["running", "testing", "active"] as const;

export function isActiveExperimentStatus(status?: string | null): boolean {
  return !!status && (ACTIVE_EXPERIMENT_STATUSES as readonly string[]).includes(status);
}
