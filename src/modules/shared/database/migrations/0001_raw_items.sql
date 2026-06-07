CREATE TYPE "public"."raw_item_source_type" AS ENUM('rss', 'twitter', 'linkedin', 'manual');--> statement-breakpoint
CREATE TYPE "public"."raw_item_status" AS ENUM('new', 'queued', 'ideated', 'discarded');--> statement-breakpoint
CREATE TABLE "raw_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_type" "raw_item_source_type" NOT NULL,
	"source_url" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"published_at" timestamp with time zone,
	"tags" text[] NOT NULL,
	"status" "raw_item_status" DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "raw_items_source_url_unique" UNIQUE("source_url")
);
