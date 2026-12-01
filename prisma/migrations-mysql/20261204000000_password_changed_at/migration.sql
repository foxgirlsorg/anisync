-- Set when the password changes. Sessions issued before this instant stop working.

-- AlterTable
ALTER TABLE `User` ADD COLUMN `passwordChangedAt` DATETIME(3) NULL;
