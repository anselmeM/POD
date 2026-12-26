-- Remove legacy preorder/deposit analytics fields and dead plan/billing columns
-- (internal-only app: no payments, no plans).
ALTER TABLE "Lead" DROP COLUMN "isPreorder";
ALTER TABLE "Lead" DROP COLUMN "depositAmount";
ALTER TABLE "Workspace" DROP COLUMN "plan";
ALTER TABLE "Workspace" DROP COLUMN "currentPeriodEnd";
