-- AlterTable: attribute landing-page traffic to a specific experiment Variant
-- (W8 counter fix). Nullable — pages without a variant simply have no
-- variant-level attribution. Prisma schema mirrors this column.
ALTER TABLE "LandingPage" ADD COLUMN "variantId" TEXT;
CREATE INDEX "LandingPage_variantId_idx" ON "LandingPage"("variantId");
