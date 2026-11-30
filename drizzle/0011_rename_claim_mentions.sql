ALTER TABLE "claim_mentions" RENAME TO "statements";--> statement-breakpoint
ALTER TABLE "statements" RENAME CONSTRAINT "claim_mentions_pkey" TO "statements_pkey";--> statement-breakpoint
ALTER TABLE "statements" RENAME CONSTRAINT "claim_mentions_answer_id_answers_id_fk" TO "statements_answer_id_answers_id_fk";--> statement-breakpoint
ALTER TABLE "statements" RENAME CONSTRAINT "claim_mentions_claim_id_claims_id_fk" TO "statements_claim_id_claims_id_fk";--> statement-breakpoint
ALTER TABLE "statements" RENAME CONSTRAINT "claim_mentions_id_not_null" TO "statements_id_not_null";--> statement-breakpoint
ALTER TABLE "statements" RENAME CONSTRAINT "claim_mentions_answer_id_not_null" TO "statements_answer_id_not_null";--> statement-breakpoint
ALTER TABLE "statements" RENAME CONSTRAINT "claim_mentions_text_not_null" TO "statements_text_not_null";--> statement-breakpoint
ALTER TABLE "statements" RENAME CONSTRAINT "claim_mentions_quote_not_null" TO "statements_quote_not_null";
