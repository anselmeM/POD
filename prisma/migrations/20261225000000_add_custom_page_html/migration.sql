-- Custom HTML landing pages: one self-contained HTML document per landing page.
-- Kept in a separate table so regular landing-page queries never load the body.
CREATE TABLE "CustomPageHtml" (
    "landingPageId" TEXT NOT NULL PRIMARY KEY,
    "html" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CustomPageHtml_landingPageId_fkey" FOREIGN KEY ("landingPageId") REFERENCES "LandingPage" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
