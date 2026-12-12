-- Engagement / business-ops fields on Project (FirstMileDev pipeline):
-- stage, client contact, contract ref, service fee + paid date, sprint dates,
-- ad spend (CPA reporting), and data-retention deadline.
ALTER TABLE "Project" ADD COLUMN "stage" TEXT NOT NULL DEFAULT 'intake';
ALTER TABLE "Project" ADD COLUMN "clientName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Project" ADD COLUMN "clientEmail" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Project" ADD COLUMN "contractRef" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Project" ADD COLUMN "amountCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Project" ADD COLUMN "paidAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "sprintStart" DATETIME;
ALTER TABLE "Project" ADD COLUMN "sprintEnd" DATETIME;
ALTER TABLE "Project" ADD COLUMN "adSpendCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Project" ADD COLUMN "retentionDeleteAfter" DATETIME;
