import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Enums — the four lifecycle state machines                           */
/* ------------------------------------------------------------------ */

export const userRoleEnum = pgEnum("user_role", ["NGO", "DONOR", "VOLUNTEER", "ADMIN"]);

export const verificationStatusEnum = pgEnum("verification_status", [
  "DRAFT",
  "PENDING_VERIFICATION",
  "VERIFIED",
  "REJECTED",
  "RESUBMISSION_REQUIRED",
]);

export const needStatusEnum = pgEnum("need_status", [
  "DRAFT",
  "OPEN",
  "PARTIALLY_FULFILLED",
  "FULFILLED",
  "PROOF_PENDING",
  "CLOSED_VERIFIED",
]);

export const needCategoryEnum = pgEnum("need_category", [
  "FOOD",
  "CLOTHING",
  "EDUCATION",
  "MEDICAL",
  "FUNDS",
  "VOLUNTEER_TIME",
  "SHELTER",
  "DISASTER_RELIEF",
  "WATER_SANITATION",
]);

export const urgencyEnum = pgEnum("urgency", ["HIGH", "MEDIUM", "LOW"]);

export const donationStatusEnum = pgEnum("donation_status", [
  "INITIATED",
  "PENDING",
  "SUCCESS",
  "FAILED",
  "REFUNDED",
]);

export const volunteerMatchStatusEnum = pgEnum("volunteer_match_status", [
  "SUGGESTED",
  "ACCEPTED",
  "COMPLETED",
  "CANCELLED",
]);

export const badgeTierEnum = pgEnum("badge_tier", ["NONE", "VERIFIED", "GOLD"]);

/* ------------------------------------------------------------------ */
/* Actors                                                              */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    email: varchar("email", { length: 200 }).notNull().unique(),
    role: userRoleEnum("role").notNull(),
    city: varchar("city", { length: 120 }).default("Mumbai"),
    lat: real("lat").default(19.076),
    lng: real("lng").default(72.8777),
    skills: jsonb("skills").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    passwordHash: text("password_hash"),
    passwordSalt: varchar("password_salt", { length: 40 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("users_role_idx").on(t.role)],
);

/** Authenticated sessions — token lives in an httpOnly cookie. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    token: varchar("token", { length: 96 }).notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const ngos = pgTable(
  "ngos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id),
    name: varchar("name", { length: 180 }).notNull(),
    registeredName: varchar("registered_name", { length: 220 }).notNull(),
    mission: text("mission").default(""),
    city: varchar("city", { length: 120 }).notNull().default("Mumbai"),
    lat: real("lat").notNull().default(19.076),
    lng: real("lng").notNull().default(72.8777),
    isVerified: boolean("is_verified").notNull().default(false),
    badge: badgeTierEnum("badge").notNull().default("NONE"),
    upiId: varchar("upi_id", { length: 120 }).default("ashakiran@sbi"),
    upiQrUrl: text("upi_qr_url"),
    coverImageUrl: text("cover_image_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ngos_verified_idx").on(t.isVerified),
    index("ngos_created_id_idx").on(t.createdAt, t.id),
  ],
);

/* ------------------------------------------------------------------ */
/* MODULE 1.1 — NGO verification lifecycle                             */
/* ------------------------------------------------------------------ */

export const ngoVerifications = pgTable(
  "ngo_verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ngoId: uuid("ngo_id")
      .notNull()
      .references(() => ngos.id),
    status: verificationStatusEnum("status").notNull().default("DRAFT"),
    darpanId: varchar("darpan_id", { length: 40 }),
    panNumber: varchar("pan_number", { length: 16 }),
    doc80gUrl: text("doc_80g_url"),
    docPanUrl: text("doc_pan_url"),
    docRegCertUrl: text("doc_reg_cert_url"),
    docDarpanUrl: text("doc_darpan_url"),
    docPassbookUrl: text("doc_passbook_url"),
    bankAccountNumber: varchar("bank_account_number", { length: 30 }),
    bankIfsc: varchar("bank_ifsc", { length: 16 }),
    bankAccountHolderName: varchar("bank_account_holder_name", { length: 220 }),
    aiFuzzyMatchScore: real("ai_fuzzy_match_score"),
    aiOcrText: text("ai_ocr_text"),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    index("ngo_verifications_status_idx").on(t.status),
    check(
      "ngo_verifications_fuzzy_chk",
      sql`${t.aiFuzzyMatchScore} IS NULL OR (${t.aiFuzzyMatchScore} >= 0 AND ${t.aiFuzzyMatchScore} <= 100)`,
    ),
  ],
);

/* ------------------------------------------------------------------ */
/* MODULE 1.2 — Need lifecycle                                         */
/* ------------------------------------------------------------------ */

export const needs = pgTable(
  "needs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ngoId: uuid("ngo_id")
      .notNull()
      .references(() => ngos.id),
    title: varchar("title", { length: 220 }).notNull(),
    rawText: text("raw_text").notNull(),
    category: needCategoryEnum("category").notNull(),
    urgency: urgencyEnum("urgency").notNull().default("MEDIUM"),
    quantityRequired: integer("quantity_required").notNull(),
    quantityFulfilled: integer("quantity_fulfilled").notNull().default(0),
    unit: varchar("unit", { length: 40 }).notNull().default("units"),
    locationCity: varchar("location_city", { length: 120 }).notNull(),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    deadline: timestamp("deadline", { withTimezone: true }),
    proofDueAt: timestamp("proof_due_at", { withTimezone: true }),
    requiredSkills: jsonb("required_skills").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    status: needStatusEnum("status").notNull().default("DRAFT"),
    proofInvoicesUrl: jsonb("proof_invoices_url").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    proofPhotosUrl: jsonb("proof_photos_url").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    aiExtraction: jsonb("ai_extraction").$type<Record<string, unknown>>(),
    /** 384-dim dense embedding (all-MiniLM-L6-v2 compatible space) */
    embedding: real("embedding").array(),
    raisedInPaise: integer("raised_in_paise").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("needs_status_idx").on(t.status),
    index("needs_category_idx").on(t.category),
    index("needs_status_created_idx").on(t.status, t.createdAt),
    index("needs_category_urgency_idx").on(t.category, t.urgency),
    index("needs_created_id_idx").on(t.createdAt, t.id),
    check("needs_qty_chk", sql`${t.quantityFulfilled} >= 0 AND ${t.quantityFulfilled} <= ${t.quantityRequired}`),
  ],
);

/* ------------------------------------------------------------------ */
/* MODULE 1.3 — Donation & payment lifecycle                           */
/* ------------------------------------------------------------------ */

export const donations = pgTable(
  "donations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    donorId: uuid("donor_id")
      .notNull()
      .references(() => users.id),
    ngoId: uuid("ngo_id")
      .notNull()
      .references(() => ngos.id),
    needId: uuid("need_id")
      .notNull()
      .references(() => needs.id),
    amountInPaise: integer("amount_in_paise").notNull(),
    units: integer("units").notNull().default(0),
    status: donationStatusEnum("status").notNull().default("INITIATED"),
    paymentMethod: varchar("payment_method", { length: 30 }).notNull().default("GATEWAY"),
    utrNumber: varchar("utr_number", { length: 32 }).unique(),
    screenshotUrl: text("screenshot_url"),
    ocrExtractedUtr: varchar("ocr_extracted_utr", { length: 32 }),
    ocrExtractedAmount: integer("ocr_extracted_amount"),
    ocrConfidence: real("ocr_confidence"),
    verificationNote: text("verification_note"),
    razorpayOrderId: varchar("razorpay_order_id", { length: 60 }),
    razorpayPaymentId: varchar("razorpay_payment_id", { length: 60 }),
    razorpaySignature: text("razorpay_signature"),
    receiptNumber: varchar("receipt_number", { length: 60 }).unique(),
    is80gIssued: boolean("is_80g_issued").notNull().default(false),
    donorName: varchar("donor_name", { length: 180 }),
    donorPan: varchar("donor_pan", { length: 16 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  },
  (t) => [
    index("donations_status_idx").on(t.status),
    index("donations_need_idx").on(t.needId),
    index("donations_status_created_idx").on(t.status, t.createdAt),
    index("donations_order_id_idx").on(t.razorpayOrderId),
    index("donations_utr_idx").on(t.utrNumber),
    check("donations_amount_chk", sql`${t.amountInPaise} > 0`),
  ],
);

/* ------------------------------------------------------------------ */
/* MODULE 1.4 — Volunteer match lifecycle                              */
/* ------------------------------------------------------------------ */

export const volunteerMatches = pgTable(
  "volunteer_matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    volunteerId: uuid("volunteer_id")
      .notNull()
      .references(() => users.id),
    needId: uuid("need_id")
      .notNull()
      .references(() => needs.id),
    status: volunteerMatchStatusEnum("status").notNull().default("SUGGESTED"),
    matchScore: real("match_score"),
    loggedHours: real("logged_hours").notNull().default(0),
    ngoFeedbackRating: integer("ngo_feedback_rating"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("volunteer_matches_need_idx").on(t.needId),
    check(
      "volunteer_matches_rating_chk",
      sql`${t.ngoFeedbackRating} IS NULL OR (${t.ngoFeedbackRating} >= 1 AND ${t.ngoFeedbackRating} <= 5)`,
    ),
  ],
);

/* ------------------------------------------------------------------ */
/* Audit trail                                                         */
/* ------------------------------------------------------------------ */

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id"),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 60 }).notNull(),
    entityId: uuid("entity_id"),
    meta: jsonb("meta").$type<Record<string, unknown>>().default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_created_idx").on(t.createdAt)],
);

/* Inferred types */
export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Ngo = typeof ngos.$inferSelect;
export type NgoVerification = typeof ngoVerifications.$inferSelect;
export type Need = typeof needs.$inferSelect;
export type Donation = typeof donations.$inferSelect;
export type VolunteerMatch = typeof volunteerMatches.$inferSelect;
