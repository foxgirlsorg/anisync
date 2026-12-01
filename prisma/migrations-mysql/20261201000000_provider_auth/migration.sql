-- Provider-based login: local accounts may exist without a password
-- (email/passwordHash become nullable), and users get an optional displayName.
-- ServiceConnection gets a unique (service, externalUserId) so one external
-- identity maps to at most one local account.

-- AlterTable
ALTER TABLE `User` MODIFY `email` VARCHAR(191) NULL, MODIFY `passwordHash` VARCHAR(191) NULL, ADD COLUMN `displayName` VARCHAR(191) NULL;

-- Dedupe before the unique index: keep the oldest row (lowest id) for each
-- (service, externalUserId) pair and clear externalUserId on the rest, so the
-- index can be created. Rows with a NULL externalUserId are untouched, since
-- NULLs never collide in a unique index. MySQL forbids selecting from the table
-- being updated directly, so the keeper ids come from a derived table.
UPDATE `ServiceConnection` AS sc
JOIN (
    SELECT `service`, `externalUserId`, MIN(`id`) AS `keepId`
    FROM `ServiceConnection`
    WHERE `externalUserId` IS NOT NULL
    GROUP BY `service`, `externalUserId`
) AS keepers
  ON keepers.`service` = sc.`service`
 AND keepers.`externalUserId` = sc.`externalUserId`
SET sc.`externalUserId` = NULL
WHERE sc.`id` <> keepers.`keepId`;

-- CreateIndex
CREATE UNIQUE INDEX `ServiceConnection_service_externalUserId_key` ON `ServiceConnection`(`service`, `externalUserId`);
