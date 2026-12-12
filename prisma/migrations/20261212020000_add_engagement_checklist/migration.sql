-- Engagement deliverables checklist fields:
-- reportSentAt (manual confirmation the client report was shared) and
-- followUpOutcome (mvp | iterate | kill, empty until decided).
ALTER TABLE "Project" ADD COLUMN "reportSentAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "followUpOutcome" TEXT NOT NULL DEFAULT '';
