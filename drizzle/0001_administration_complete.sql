CREATE TABLE "visitors" (
	"id" serial PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT 'information' NOT NULL,
	"formation_interest" text DEFAULT '' NOT NULL,
	"centre_id" integer,
	"source" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"origin" text DEFAULT 'qr' NOT NULL,
	"follow_up" text DEFAULT 'nouveau' NOT NULL,
	"visited_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "graduated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "promotion" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX "visitors_visited_idx" ON "visitors" USING btree ("visited_at");--> statement-breakpoint
UPDATE "faqs" SET "answer" = replace("answer", ', écrire au service client et discuter avec HERMAN AI.', ' et écrire au service client.') WHERE "answer" LIKE '%HERMAN AI%';--> statement-breakpoint
UPDATE "faqs" SET "answer" = replace("answer", ' et discuter avec HERMAN AI', '') WHERE "answer" LIKE '%HERMAN AI%';--> statement-breakpoint
UPDATE "knowledge_entries" SET "active" = false;
--> statement-breakpoint
UPDATE "settings" SET "value" = '+237 674 407 046' WHERE "key" = 'whatsapp' AND "value" = '';
