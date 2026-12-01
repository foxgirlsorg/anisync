-- Indexes for the hot read paths: per-user run history, admin stats over time
-- ranges, and status filters on recent runs. The User index serves signup-date stats.
-- The existing SyncRun_userId_fkey index is left in place; MySQL needs it for the FK.

-- CreateIndex
CREATE INDEX `SyncRun_userId_startedAt_idx` ON `SyncRun`(`userId`, `startedAt`);

-- CreateIndex
CREATE INDEX `SyncRun_startedAt_idx` ON `SyncRun`(`startedAt`);

-- CreateIndex
CREATE INDEX `SyncRun_status_startedAt_idx` ON `SyncRun`(`status`, `startedAt`);

-- CreateIndex
CREATE INDEX `User_createdAt_idx` ON `User`(`createdAt`);
