-- Per-user UI language. NULL means "no saved preference": the cookie, Accept-Language
-- and the admin default decide the locale instead.

-- AlterTable
ALTER TABLE `User` ADD COLUMN `locale` VARCHAR(191) NULL;
