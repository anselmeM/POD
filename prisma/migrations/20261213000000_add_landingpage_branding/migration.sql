-- Landing page branding (internal pivot): per-client brand name and accent
-- color so smoke pages can match each client's identity without code changes.
ALTER TABLE "LandingPage" ADD COLUMN "brandName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "LandingPage" ADD COLUMN "accentColor" TEXT NOT NULL DEFAULT '#2563eb';
