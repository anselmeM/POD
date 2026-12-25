-- Remove Stripe payment integration: workspace billing identifiers, landing-page
-- preorder configuration, and Stripe checkout session ids on leads.
ALTER TABLE "Workspace" DROP COLUMN "stripeCustomerId";
ALTER TABLE "Workspace" DROP COLUMN "stripeSubscriptionId";
ALTER TABLE "LandingPage" DROP COLUMN "preorderEnabled";
ALTER TABLE "LandingPage" DROP COLUMN "depositAmount";
ALTER TABLE "LandingPage" DROP COLUMN "priceAnchor";
ALTER TABLE "Lead" DROP COLUMN "stripeSessionId";
