/** Resources tracked against a workspace's plan quota. */
export type QuotaResource = "activeExperiments" | "landingPages" | "teamMembers";

/** Details shown in the quota guard modal when a request is blocked by a plan limit. */
export interface QuotaDetail {
  current?: number;
  limit?: number;
  message?: string;
  resource?: QuotaResource;
}
