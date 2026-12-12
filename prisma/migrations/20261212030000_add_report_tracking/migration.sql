-- Client report link tracking:
-- reportTokenVersion is embedded in signed tokens; incrementing it revokes
-- every previously shared link. reportViewCount/reportLastViewedAt record
-- when the client opened the (current) link.
ALTER TABLE "Project" ADD COLUMN "reportTokenVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Project" ADD COLUMN "reportViewCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Project" ADD COLUMN "reportLastViewedAt" DATETIME;
