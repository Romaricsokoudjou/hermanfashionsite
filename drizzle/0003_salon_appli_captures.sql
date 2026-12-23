CREATE TABLE "payment_proofs" (
	"id" serial PRIMARY KEY NOT NULL,
	"enrollment_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"amount" integer NOT NULL,
	"method" text DEFAULT 'orange_money' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"image_url" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'en_attente' NOT NULL,
	"admin_note" text DEFAULT '' NOT NULL,
	"payment_id" integer,
	"reviewed_by_id" integer,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "salon_services" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"default_price" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salon_visits" (
	"id" serial PRIMARY KEY NOT NULL,
	"client_name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"service_id" integer,
	"service_name" text NOT NULL,
	"details" text DEFAULT '' NOT NULL,
	"amount" integer NOT NULL,
	"method" text DEFAULT 'especes' NOT NULL,
	"centre_id" integer,
	"recorded_by_id" integer,
	"recorded_by_name" text DEFAULT '' NOT NULL,
	"visited_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_proofs_status_idx" ON "payment_proofs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "salon_visits_visited_idx" ON "salon_visits" USING btree ("visited_at");--> statement-breakpoint
INSERT INTO "salon_services" ("name", "default_price", "sort_order") SELECT v.name, 0, v.ord FROM (VALUES ('Coiffure', 1), ('Tresses', 2), ('Soins', 3), ('Manucure', 4), ('Pédicure', 5), ('Maquillage', 6), ('Autre', 7)) AS v(name, ord) WHERE NOT EXISTS (SELECT 1 FROM "salon_services");
