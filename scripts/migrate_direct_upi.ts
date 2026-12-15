import { db } from "../src/db";
import { sql } from "drizzle-orm";

async function main() {
  console.log("Applying database migrations for Direct UPI and AI verification...");
  try {
    // 1. Add upi columns to ngos
    await db.execute(sql`
      ALTER TABLE ngos ADD COLUMN IF NOT EXISTS upi_id text;
    `);
    await db.execute(sql`
      ALTER TABLE ngos ADD COLUMN IF NOT EXISTS upi_qr_url text;
    `);
    console.log("✓ Added upi_id and upi_qr_url to ngos table");

    // 2. Add offline / direct upi verification columns to donations
    await db.execute(sql`
      ALTER TABLE donations ADD COLUMN IF NOT EXISTS payment_method text DEFAULT 'RAZORPAY';
    `);
    await db.execute(sql`
      ALTER TABLE donations ADD COLUMN IF NOT EXISTS utr_number text UNIQUE;
    `);
    await db.execute(sql`
      ALTER TABLE donations ADD COLUMN IF NOT EXISTS screenshot_url text;
    `);
    await db.execute(sql`
      ALTER TABLE donations ADD COLUMN IF NOT EXISTS ocr_extracted_utr text;
    `);
    await db.execute(sql`
      ALTER TABLE donations ADD COLUMN IF NOT EXISTS ocr_extracted_amount real;
    `);
    await db.execute(sql`
      ALTER TABLE donations ADD COLUMN IF NOT EXISTS ocr_confidence real;
    `);
    await db.execute(sql`
      ALTER TABLE donations ADD COLUMN IF NOT EXISTS verification_note text;
    `);
    console.log("✓ Added Direct UPI and AI OCR columns to donations table");

    // 3. Ensure index exists
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS donations_utr_idx ON donations(utr_number);
    `);
    console.log("✓ Created donations_utr_idx unique index");

    console.log("Database migration completed successfully!");
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

main();
