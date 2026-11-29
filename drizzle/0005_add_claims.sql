CREATE TYPE "public"."claims_status" AS ENUM('pending', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "claim_mentions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"answer_id" uuid NOT NULL,
	"claim_id" uuid,
	"text" text NOT NULL,
	"quote" text NOT NULL,
	"unsure" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "claims" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"run_id" uuid NOT NULL,
	"text" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "answers" ADD COLUMN "claims_status" "claims_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "answers" ADD COLUMN "claims_error" text;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "claims_status" "claims_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "claims_error" text;--> statement-breakpoint
ALTER TABLE "claim_mentions" ADD CONSTRAINT "claim_mentions_answer_id_answers_id_fk" FOREIGN KEY ("answer_id") REFERENCES "public"."answers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_mentions" ADD CONSTRAINT "claim_mentions_claim_id_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claims"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claims" ADD CONSTRAINT "claims_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;