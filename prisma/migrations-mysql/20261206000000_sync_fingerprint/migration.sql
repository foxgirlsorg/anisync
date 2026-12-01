-- Fingerprint of the source list and destination settings at the last successful sync.
-- NULL means the destination has never synced with its current inputs, so the next run syncs it.
ALTER TABLE `SyncDestinationConfig` ADD COLUMN `lastSyncFingerprint` VARCHAR(191) NULL;
ALTER TABLE `SyncDestinationConfig` ADD COLUMN `lastSyncedAt` DATETIME(3) NULL;
