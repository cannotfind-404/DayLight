CREATE TABLE `date_marker` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`color` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `date_marker_date_unique` ON `date_marker` (`date`);--> statement-breakpoint
CREATE TABLE `journal` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `journal_active_date_unique` ON `journal` (`date`) WHERE "journal"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `journal_attachment` (
	`id` text PRIMARY KEY NOT NULL,
	`journal_id` text NOT NULL,
	`file_path` text NOT NULL,
	`mime_type` text NOT NULL,
	`file_size` integer NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `journal_attachment_journal_idx` ON `journal_attachment` (`journal_id`);