import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateDonationReceipt, generateSampleDocument } from "../src/lib/pdf";

/**
 * Generates sample PDFs without needing the app, database, or login.
 *
 *   npx tsx scripts/generate-receipt.ts            # donation receipt
 *   npx tsx scripts/generate-receipt.ts --all      # receipt + sample NGO documents
 *   npm run receipt:sample                         # same, via package.json
 *
 * Output is written to ./receipts/.
 */

const OUT_DIR = path.join(process.cwd(), "receipts");

const receiptData = {
  receiptNumber: "DONATION/2026-2027/00042",
  dateISO: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }),
  donorName: "Aarav Sharma",
  donorPan: "ABCDE1234F",
  ngoName: "Hope Foundation",
  ngoRegisteredName: "Hope Foundation for Children",
  ngoPan: "AAATH1234C",
  ngoDarpan: "KA-2020-0001234",
  amountInPaise: 510000, // ₹5,100
  needTitle: "Winter Clothing Kit — 50 units",
};

const sampleDocs = [
  { file: "sample-80g.pdf", opts: { type: "80g" as const, orgName: "Hope Foundation", pan: "AAATH1234C", darpan: "KA-2020-0001234" } },
  { file: "sample-pan.pdf", opts: { type: "pan" as const, orgName: "Hope Foundation", pan: "AAATH1234C" } },
  { file: "sample-registration.pdf", opts: { type: "reg" as const, orgName: "Hope Foundation" } },
  { file: "sample-cheque.pdf", opts: { type: "cheque" as const, orgName: "Hope Foundation", accountHolder: "Hope Foundation for Children", accountNumber: "XXXXXX2381", ifsc: "HDFC0001234" } },
];

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const receipt = await generateDonationReceipt(receiptData);
  const receiptPath = path.join(OUT_DIR, "donation-receipt-sample.pdf");
  await writeFile(receiptPath, receipt);
  console.log(`wrote ${receiptPath} (${receipt.length} bytes)`);

  if (process.argv.includes("--all")) {
    for (const doc of sampleDocs) {
      const pdf = await generateSampleDocument(doc.opts);
      const filePath = path.join(OUT_DIR, doc.file);
      await writeFile(filePath, pdf);
      console.log(`wrote ${filePath} (${pdf.length} bytes)`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
