-- Add lastActivity column to users table
ALTER TABLE `users` ADD COLUMN `lastActivity` DATETIME(3) NULL;

-- Set initial lastActivity to lastLogin for existing users
UPDATE `users` SET `lastActivity` = `lastLogin` WHERE `lastLogin` IS NOT NULL;
