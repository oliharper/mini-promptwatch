CREATE TYPE "public"."sources_status" AS ENUM('pending', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."read_status" AS ENUM('pending', 'read', 'failed');--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"run_id" uuid NOT NULL,
	"url" text NOT NULL,
	"final_url" text,
	"picked" boolean NOT NULL,
	"status" "read_status" DEFAULT 'pending' NOT NULL,
	"error" text,
	"title" text,
	"published" text,
	"text" text,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "sources_status" "sources_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "sources_error" text;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
UPDATE "runs" SET "sources_status" = 'done';
