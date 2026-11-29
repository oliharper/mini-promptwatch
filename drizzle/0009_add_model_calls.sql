CREATE TYPE "public"."model_call_step" AS ENUM('answer', 'extraction', 'grouping', 'picking', 'check');--> statement-breakpoint
CREATE TABLE "model_calls" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"run_id" uuid NOT NULL,
	"step" "model_call_step" NOT NULL,
	"model" text NOT NULL,
	"usd" numeric(12, 8) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "model_calls" ADD CONSTRAINT "model_calls_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;