CREATE TABLE `date_underline_marker` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`color` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `date_underline_marker_date_unique` ON `date_underline_marker` (`date`);