/**
 * Client-report branding.
 *
 * Internal deployments (FirstMileDev) present the report as agency work rather
 * than a PoD product page. In public SaaS mode the original PoD branding is
 * kept, so the dormant external variant still behaves as before.
 *
 * Optional env (internal mode):
 * - AGENCY_NAME (default "FirstMileDev")
 * - AGENCY_CONTACT_EMAIL — shown in the report footer when set
 * - AGENCY_WEBSITE — shown in the report footer when set
 */
import { BRAND } from "@/lib/constants";
import { isInternalMode } from "@/lib/internal-mode";

export interface ReportBranding {
  name: string;
  tagline: string;
  contactEmail: string;
  website: string;
  /** True on internal deployments — report is presented as agency work. */
  agency: boolean;
}

export function getReportBranding(): ReportBranding {
  const agency = isInternalMode();
  return {
    name: (process.env.AGENCY_NAME || "").trim() || (agency ? "FirstMileDev" : BRAND.name),
    tagline: agency ? "Market validation sprints" : BRAND.tagline,
    contactEmail: (process.env.AGENCY_CONTACT_EMAIL || "").trim(),
    website: (process.env.AGENCY_WEBSITE || "").trim(),
    agency,
  };
}
