CREATE TABLE `admin_permissions` (
	`id` text PRIMARY KEY NOT NULL,
	`admin_id` text NOT NULL,
	`branch_id` text NOT NULL,
	FOREIGN KEY (`admin_id`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admin_branch_permission` ON `admin_permissions` (`admin_id`,`branch_id`);--> statement-breakpoint
CREATE TABLE `admin_users` (
	`id` text PRIMARY KEY NOT NULL,
	`principal_id` text,
	`email` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admin_users_principal_id_unique` ON `admin_users` (`principal_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `admin_users_email_unique` ON `admin_users` (`email`);--> statement-breakpoint
CREATE TABLE `application_answers` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`question_id` text NOT NULL,
	`prompt` text NOT NULL,
	`answer` text NOT NULL,
	`awarded` integer DEFAULT 0 NOT NULL,
	`flag` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`question_id`) REFERENCES `screening_questions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `app_answers_app_idx` ON `application_answers` (`application_id`);--> statement-breakpoint
CREATE TABLE `application_location_preferences` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`city_id` text NOT NULL,
	`location_id` text,
	`preferred_branch_id` text,
	`city_name` text NOT NULL,
	`location_name` text DEFAULT '' NOT NULL,
	`branch_name` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`preferred_branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `app_prefs_app_idx` ON `application_location_preferences` (`application_id`);--> statement-breakpoint
CREATE INDEX `app_prefs_location_idx` ON `application_location_preferences` (`city_id`,`location_id`);--> statement-breakpoint
CREATE TABLE `applications` (
	`id` text PRIMARY KEY NOT NULL,
	`reference` text NOT NULL,
	`submission_token` text NOT NULL,
	`candidate_id` text NOT NULL,
	`vacancy_id` text NOT NULL,
	`full_name` text NOT NULL,
	`phone` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`score_json` text DEFAULT '{}' NOT NULL,
	`source` text DEFAULT 'website' NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`linkedin` text DEFAULT '' NOT NULL,
	`assigned_branch_id` text,
	`favorite` integer DEFAULT 0 NOT NULL,
	`rating` integer DEFAULT 0 NOT NULL,
	`consent_version` text NOT NULL,
	`applied_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`candidate_id`) REFERENCES `candidates`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`vacancy_id`) REFERENCES `vacancies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assigned_branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `applications_reference_unique` ON `applications` (`reference`);--> statement-breakpoint
CREATE UNIQUE INDEX `applications_submission_token_unique` ON `applications` (`submission_token`);--> statement-breakpoint
CREATE UNIQUE INDEX `application_unique_candidate_vacancy` ON `applications` (`candidate_id`,`vacancy_id`);--> statement-breakpoint
CREATE INDEX `applications_status_date_idx` ON `applications` (`status`,`applied_at`);--> statement-breakpoint
CREATE INDEX `applications_branch_idx` ON `applications` (`assigned_branch_id`);--> statement-breakpoint
CREATE TABLE `application_assignment_history` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`from_branch` text,
	`to_branch` text,
	`actor` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text DEFAULT '' NOT NULL,
	`details` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_date_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `branches` (
	`id` text PRIMARY KEY NOT NULL,
	`city_id` text NOT NULL,
	`location_id` text NOT NULL,
	`brand_id` text,
	`name` text NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`map_url` text DEFAULT '' NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `branches_location_idx` ON `branches` (`location_id`);--> statement-breakpoint
CREATE TABLE `brands` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `candidate_files` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`storage_key` text NOT NULL,
	`original_name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`uploaded_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `candidate_files_storage_key_unique` ON `candidate_files` (`storage_key`);--> statement-breakpoint
CREATE INDEX `candidate_files_app_idx` ON `candidate_files` (`application_id`);--> statement-breakpoint
CREATE TABLE `candidate_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`author_id` text NOT NULL,
	`author_name` text NOT NULL,
	`note` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notes_app_idx` ON `candidate_notes` (`application_id`);--> statement-breakpoint
CREATE TABLE `candidates` (
	`id` text PRIMARY KEY NOT NULL,
	`phone` text NOT NULL,
	`full_name` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `candidates_phone_unique` ON `candidates` (`phone`);--> statement-breakpoint
CREATE TABLE `cities` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `communications` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`channel` text NOT NULL,
	`status` text NOT NULL,
	`template_id` text,
	`provider_reference` text DEFAULT '' NOT NULL,
	`actor` text NOT NULL,
	`sent_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `comms_app_idx` ON `communications` (`application_id`);--> statement-breakpoint
CREATE TABLE `interviews` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`date_time` text NOT NULL,
	`location` text NOT NULL,
	`interviewer` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `locations` (
	`id` text PRIMARY KEY NOT NULL,
	`city_id` text NOT NULL,
	`parent_id` text,
	`name` text NOT NULL,
	`type` text DEFAULT 'landmark' NOT NULL,
	`aliases` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`parent_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `locations_city_idx` ON `locations` (`city_id`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`window_start` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `screening_questions` (
	`id` text PRIMARY KEY NOT NULL,
	`vacancy_id` text NOT NULL,
	`prompt` text NOT NULL,
	`type` text DEFAULT 'yesno' NOT NULL,
	`desired` text DEFAULT 'yes' NOT NULL,
	`weight` integer DEFAULT 0 NOT NULL,
	`required` integer DEFAULT 0 NOT NULL,
	`attention` integer DEFAULT 0 NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`vacancy_id`) REFERENCES `vacancies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `questions_vacancy_idx` ON `screening_questions` (`vacancy_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `application_status_history` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`from_status` text,
	`to_status` text NOT NULL,
	`actor` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `status_history_app_idx` ON `application_status_history` (`application_id`);--> statement-breakpoint
CREATE TABLE `message_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`channel` text NOT NULL,
	`name` text NOT NULL,
	`subject` text DEFAULT '' NOT NULL,
	`body` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `vacancies` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`introduction` text DEFAULT '' NOT NULL,
	`duties` text DEFAULT '' NOT NULL,
	`requirements` text DEFAULT '' NOT NULL,
	`skills` text DEFAULT '' NOT NULL,
	`benefits` text DEFAULT '' NOT NULL,
	`category` text NOT NULL,
	`department` text DEFAULT '' NOT NULL,
	`employment` text NOT NULL,
	`schedule` text NOT NULL,
	`contract` text NOT NULL,
	`duration` text DEFAULT '' NOT NULL,
	`format` text DEFAULT 'onsite' NOT NULL,
	`salary_min` integer,
	`salary_max` integer,
	`salary_public` integer DEFAULT 0 NOT NULL,
	`openings` integer,
	`status` text DEFAULT 'draft' NOT NULL,
	`published_at` text,
	`closes_at` text,
	`start_date` text,
	`end_date` text,
	`linkedin_enabled` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vacancies_slug_unique` ON `vacancies` (`slug`);--> statement-breakpoint
CREATE INDEX `vacancies_active_idx` ON `vacancies` (`status`,`published_at`,`closes_at`);--> statement-breakpoint
CREATE TABLE `vacancy_locations` (
	`id` text PRIMARY KEY NOT NULL,
	`vacancy_id` text NOT NULL,
	`city_id` text NOT NULL,
	`location_id` text,
	`branch_id` text,
	`brand_id` text,
	`active` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`vacancy_id`) REFERENCES `vacancies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `vacancy_locations_vacancy_idx` ON `vacancy_locations` (`vacancy_id`);--> statement-breakpoint
CREATE INDEX `vacancy_locations_city_idx` ON `vacancy_locations` (`city_id`,`location_id`);