-- Remove legacy fields from the external-SaaS era and orphaned NextAuth tables.
ALTER TABLE "User" DROP COLUMN "emailVerified";
ALTER TABLE "Project" DROP COLUMN "podScore";
ALTER TABLE "Project" DROP COLUMN "confidence";
ALTER TABLE "LandingPage" DROP COLUMN "bounceRate";
ALTER TABLE "LandingPage" DROP COLUMN "avgTimeOnPage";
ALTER TABLE "Experiment" DROP COLUMN "costPerAction";
ALTER TABLE "Variant" DROP COLUMN "costPerAction";
DROP TABLE IF EXISTS "Session";
DROP TABLE IF EXISTS "Account";
DROP TABLE IF EXISTS "VerificationToken";
