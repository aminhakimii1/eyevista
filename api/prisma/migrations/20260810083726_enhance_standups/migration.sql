-- AlterTable
ALTER TABLE `notifications` ADD COLUMN `standupId` INTEGER NULL;

-- AlterTable
ALTER TABLE `standup_meetings` ADD COLUMN `notes` VARCHAR(191) NULL,
    ADD COLUMN `recurrence` ENUM('None', 'Daily', 'Weekly') NOT NULL DEFAULT 'None',
    ADD COLUMN `seriesId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `standup_action_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `description` VARCHAR(191) NOT NULL,
    `done` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `standupId` INTEGER NOT NULL,
    `assignedToUserId` INTEGER NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `standup_meetings_seriesId_idx` ON `standup_meetings`(`seriesId`);

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_standupId_fkey` FOREIGN KEY (`standupId`) REFERENCES `standup_meetings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `standup_action_items` ADD CONSTRAINT `standup_action_items_standupId_fkey` FOREIGN KEY (`standupId`) REFERENCES `standup_meetings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `standup_action_items` ADD CONSTRAINT `standup_action_items_assignedToUserId_fkey` FOREIGN KEY (`assignedToUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
