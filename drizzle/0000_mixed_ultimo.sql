CREATE TYPE "public"."badge_tier" AS ENUM('NONE', 'VERIFIED', 'GOLD');--> statement-breakpoint
CREATE TYPE "public"."donation_status" AS ENUM('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."need_category" AS ENUM('FOOD', 'CLOTHING', 'EDUCATION', 'MEDICAL', 'FUNDS', 'VOLUNTEER_TIME');--> statement-breakpoint
CREATE TYPE "public"."need_status" AS ENUM('DRAFT', 'OPEN', 'PARTIALLY_FULFILLED', 'FULFILLED', 'PROOF_PENDING', 'CLOSED_VERIFIED');--> statement-breakpoint
CREATE TYPE "public"."urgency" AS ENUM('HIGH', 'MEDIUM', 'LOW');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('NGO', 'DONOR', 'VOLUNTEER', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'RESUBMISSION_REQUIRED');--> statement-breakpoint
CREATE TYPE "public"."volunteer_match_status" AS ENUM('SUGGESTED', 'ACCEPTED', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" varchar(80) NOT NULL,
	"entity_type" varchar(60) NOT NULL,
	"entity_id" uuid,
	"meta" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "donations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"donor_id" uuid NOT NULL,
	"ngo_id" uuid NOT NULL,
	"need_id" uuid NOT NULL,
	"amount_in_paise" integer NOT NULL,
	"units" integer DEFAULT 0 NOT NULL,
	"status" "donation_status" DEFAULT 'INITIATED' NOT NULL,
	"payment_method" varchar(30) DEFAULT 'GATEWAY' NOT NULL,
	"utr_number" varchar(32),
	"screenshot_url" text,
	"ocr_extracted_utr" varchar(32),
	"ocr_extracted_amount" integer,
	"ocr_confidence" real,
	"verification_note" text,
	"razorpay_order_id" varchar(60),
	"razorpay_payment_id" varchar(60),
	"razorpay_signature" text,
	"receipt_number" varchar(60),
	"is_80g_issued" boolean DEFAULT false NOT NULL,
	"donor_name" varchar(180),
	"donor_pan" varchar(16),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "donations_utr_number_unique" UNIQUE("utr_number"),
	CONSTRAINT "donations_receipt_number_unique" UNIQUE("receipt_number"),
	CONSTRAINT "donations_amount_chk" CHECK ("donations"."amount_in_paise" > 0)
);
--> statement-breakpoint
CREATE TABLE "needs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ngo_id" uuid NOT NULL,
	"title" varchar(220) NOT NULL,
	"raw_text" text NOT NULL,
	"category" "need_category" NOT NULL,
	"urgency" "urgency" DEFAULT 'MEDIUM' NOT NULL,
	"quantity_required" integer NOT NULL,
	"quantity_fulfilled" integer DEFAULT 0 NOT NULL,
	"unit" varchar(40) DEFAULT 'units' NOT NULL,
	"location_city" varchar(120) NOT NULL,
	"lat" real NOT NULL,
	"lng" real NOT NULL,
	"deadline" timestamp with time zone,
	"proof_due_at" timestamp with time zone,
	"required_skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "need_status" DEFAULT 'DRAFT' NOT NULL,
	"proof_invoices_url" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"proof_photos_url" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ai_extraction" jsonb,
	"embedding" real[],
	"raised_in_paise" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "needs_qty_chk" CHECK ("needs"."quantity_fulfilled" >= 0 AND "needs"."quantity_fulfilled" <= "needs"."quantity_required")
);
--> statement-breakpoint
CREATE TABLE "ngo_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ngo_id" uuid NOT NULL,
	"status" "verification_status" DEFAULT 'DRAFT' NOT NULL,
	"darpan_id" varchar(40),
	"pan_number" varchar(16),
	"doc_80g_url" text,
	"doc_pan_url" text,
	"doc_reg_cert_url" text,
	"doc_passbook_url" text,
	"bank_account_number" varchar(30),
	"bank_ifsc" varchar(16),
	"bank_account_holder_name" varchar(220),
	"ai_fuzzy_match_score" real,
	"ai_ocr_text" text,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "ngo_verifications_fuzzy_chk" CHECK ("ngo_verifications"."ai_fuzzy_match_score" IS NULL OR ("ngo_verifications"."ai_fuzzy_match_score" >= 0 AND "ngo_verifications"."ai_fuzzy_match_score" <= 100))
);
--> statement-breakpoint
CREATE TABLE "ngos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"name" varchar(180) NOT NULL,
	"registered_name" varchar(220) NOT NULL,
	"mission" text DEFAULT '',
	"description" text DEFAULT '',
	"city" varchar(120) DEFAULT 'Mumbai' NOT NULL,
	"lat" real DEFAULT 19.076 NOT NULL,
	"lng" real DEFAULT 72.8777 NOT NULL,
	"is_verified" boolean DEFAULT false NOT NULL,
	"badge" "badge_tier" DEFAULT 'NONE' NOT NULL,
	"upi_id" varchar(120) DEFAULT 'ashakiran@sbi',
	"upi_qr_url" text,
	"cover_image_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" varchar(96) NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(160) NOT NULL,
	"email" varchar(200) NOT NULL,
	"role" "user_role" NOT NULL,
	"city" varchar(120) DEFAULT 'Mumbai',
	"lat" real DEFAULT 19.076,
	"lng" real DEFAULT 72.8777,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"password_hash" text,
	"password_salt" varchar(40),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "volunteer_matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"volunteer_id" uuid NOT NULL,
	"need_id" uuid NOT NULL,
	"status" "volunteer_match_status" DEFAULT 'SUGGESTED' NOT NULL,
	"match_score" real,
	"logged_hours" real DEFAULT 0 NOT NULL,
	"ngo_feedback_rating" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "volunteer_matches_rating_chk" CHECK ("volunteer_matches"."ngo_feedback_rating" IS NULL OR ("volunteer_matches"."ngo_feedback_rating" >= 1 AND "volunteer_matches"."ngo_feedback_rating" <= 5))
);
--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_donor_id_users_id_fk" FOREIGN KEY ("donor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_ngo_id_ngos_id_fk" FOREIGN KEY ("ngo_id") REFERENCES "public"."ngos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_need_id_needs_id_fk" FOREIGN KEY ("need_id") REFERENCES "public"."needs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "needs" ADD CONSTRAINT "needs_ngo_id_ngos_id_fk" FOREIGN KEY ("ngo_id") REFERENCES "public"."ngos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ngo_verifications" ADD CONSTRAINT "ngo_verifications_ngo_id_ngos_id_fk" FOREIGN KEY ("ngo_id") REFERENCES "public"."ngos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ngos" ADD CONSTRAINT "ngos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volunteer_matches" ADD CONSTRAINT "volunteer_matches_volunteer_id_users_id_fk" FOREIGN KEY ("volunteer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volunteer_matches" ADD CONSTRAINT "volunteer_matches_need_id_needs_id_fk" FOREIGN KEY ("need_id") REFERENCES "public"."needs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "donations_status_idx" ON "donations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "donations_need_idx" ON "donations" USING btree ("need_id");--> statement-breakpoint
CREATE INDEX "donations_status_created_idx" ON "donations" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "donations_order_id_idx" ON "donations" USING btree ("razorpay_order_id");--> statement-breakpoint
CREATE INDEX "donations_utr_idx" ON "donations" USING btree ("utr_number");--> statement-breakpoint
CREATE INDEX "needs_status_idx" ON "needs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "needs_category_idx" ON "needs" USING btree ("category");--> statement-breakpoint
CREATE INDEX "needs_status_created_idx" ON "needs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "needs_category_urgency_idx" ON "needs" USING btree ("category","urgency");--> statement-breakpoint
CREATE INDEX "needs_created_id_idx" ON "needs" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "ngo_verifications_status_idx" ON "ngo_verifications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "ngos_verified_idx" ON "ngos" USING btree ("is_verified");--> statement-breakpoint
CREATE INDEX "ngos_created_id_idx" ON "ngos" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "users_role_idx" ON "users" USING btree ("role");--> statement-breakpoint
CREATE INDEX "volunteer_matches_need_idx" ON "volunteer_matches" USING btree ("need_id");