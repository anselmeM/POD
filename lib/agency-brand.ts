/**
 * Client-report branding.
 *
 * Reports are presented as FirstMileDev agency work rather than a PoD product
 * page.
 *
 * Optional env:
 * - AGENCY_NAME (default "FirstMileDev")
 * - AGENCY_CONTACT_EMAIL — shown in the report footer when set
 * - AGENCY_WEBSITE — shown in the report footer when set
 */
export interface ReportBranding {
  name: string;
  tagline: string;
  contactEmail: string;
  website: string;
  /** Report is always presented as agency work. */
  agency: boolean;
}

export function getReportBranding(): ReportBranding {
  return {
    name: (process.env.AGENCY_NAME || "").trim() || "FirstMileDev",
    tagline: "Market validation sprints",
    contactEmail: (process.env.AGENCY_CONTACT_EMAIL || "").trim(),
    website: (process.env.AGENCY_WEBSITE || "").trim(),
    agency: true,
  };
}
