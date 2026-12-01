-- Provider-based login: local accounts may exist without a password
-- (email/passwordHash become nullable), and users get an optional displayName.
-- ServiceConnection gets a unique (service, externalUserId) so one external
-- identity maps to at most one local account.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT,
    "passwordHash" TEXT,
    "displayName" TEXT,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("createdAt", "email", "id", "isAdmin", "passwordHash") SELECT "createdAt", "email", "id", "isAdmin", "passwordHash" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Dedupe before the unique index: keep the oldest row (lowest id) for each
-- (service, externalUserId) pair and clear externalUserId on the rest, so the
-- index can be created. Rows with a NULL externalUserId are untouched, since
-- NULLs never collide in a unique index.
UPDATE "ServiceConnection" SET "externalUserId" = NULL WHERE "externalUserId" IS NOT NULL AND "id" NOT IN (SELECT MIN("id") FROM "ServiceConnection" WHERE "externalUserId" IS NOT NULL GROUP BY "service","externalUserId");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceConnection_service_externalUserId_key" ON "ServiceConnection"("service", "externalUserId");
