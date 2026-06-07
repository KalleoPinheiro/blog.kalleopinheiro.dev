CREATE TYPE "public"."proposal_status" AS ENUM('pending', 'approved', 'drafted', 'rejected', 'revision_requested');--> statement-breakpoint
CREATE TABLE "proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"raw_item_id" uuid,
	"title" text NOT NULL,
	"angle" text NOT NULL,
	"target_audience" text NOT NULL,
	"outline" text[] NOT NULL,
	"status" "proposal_status" DEFAULT 'pending' NOT NULL,
	"revision_notes" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_raw_item_id_raw_items_id_fk" FOREIGN KEY ("raw_item_id") REFERENCES "public"."raw_items"("id") ON DELETE set null ON UPDATE no action;