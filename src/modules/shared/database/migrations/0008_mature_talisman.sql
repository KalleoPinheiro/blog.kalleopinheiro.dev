CREATE TABLE "routine_health" (
	"routine" text PRIMARY KEY NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"alerted" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "routine_health_routine_check" CHECK ("routine_health"."routine" in ('ingest', 'ideate', 'enrich')),
	CONSTRAINT "routine_health_consecutive_failures_check" CHECK ("routine_health"."consecutive_failures" >= 0)
);
