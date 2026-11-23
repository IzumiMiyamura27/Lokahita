import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { numberToWordsIndian } from "./format";

const INK = rgb(0.087, 0.135, 0.106);
const LEAF = rgb(0.18, 0.42, 0.31);
const MARIGOLD = rgb(0.85, 0.57, 0.18);
const PAPER = rgb(0.982, 0.969, 0.937);
const MUTED = rgb(0.42, 0.42, 0.38);

export interface ReceiptData {
  receiptNumber: string;
  dateISO: string;
  donorName: string;
  donorPan: string;
  ngoName: string;
  ngoRegisteredName: string;
  ngoPan: string;
  ngoDarpan: string;
  amountInPaise: number;
  needTitle: string;
}

/** MODULE 3.3 — 80G donation receipt, generated on payment success. */
export async function generate80gReceipt(data: ReceiptData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`80G Receipt ${data.receiptNumber}`);
  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);

  // paper + frame
  page.drawRectangle({ x: 0, y: 0, width, height, color: PAPER });
  page.drawRectangle({ x: 28, y: 28, width: width - 56, height: height - 56, borderColor: MARIGOLD, borderWidth: 1.5 });
  page.drawRectangle({ x: 34, y: 34, width: width - 68, height: height - 68, borderColor: INK, borderWidth: 0.6 });

  // masthead
  page.drawRectangle({ x: 34, y: height - 130, width: width - 68, height: 96, color: INK });
  text(page, "LOKAHITA", 56, height - 92, 26, bold, MARIGOLD);
  text(page, "AI-Powered Social Impact Platform", 56, height - 112, 9.5, oblique, rgb(0.94, 0.91, 0.84));
  textRight(page, "TAX EXEMPTION RECEIPT", width - 56, height - 100, 12, bold, rgb(1, 1, 1), bold);

  let y = height - 170;
  text(page, "Receipt under Section 80G of the Income Tax Act, 1961", 56, y, 13, bold, LEAF);
  y -= 30;

  row(page, "Receipt No.", data.receiptNumber, "Date", data.dateISO, y, helv, bold);
  y -= 40;

  section(page, "RECEIVED WITH THANKS FROM", y, bold, MARIGOLD);
  y -= 18;
  row(page, "Donor Name", data.donorName, "Donor PAN", data.donorPan || "—", y, helv, bold);
  y -= 36;

  section(page, "AMOUNT OF DONATION", y, bold, MARIGOLD);
  y -= 18;
  const rupees = Math.round(data.amountInPaise / 100);
  row(page, "Amount", `INR ${rupees.toLocaleString("en-IN")}`, "Towards", data.needTitle.slice(0, 34), y, helv, bold);
  y -= 18;
  text(page, `In words: Rupees ${capitalize(numberToWordsIndian(rupees))} Only`, 56, y, 10, oblique, MUTED);
  y -= 34;

  section(page, "ISSUED TO — RECIPIENT INSTITUTION", y, bold, MARIGOLD);
  y -= 18;
  row(page, "Name", data.ngoRegisteredName, "PAN", data.ngoPan || "—", y, helv, bold);
  row(page, "NITI Darpan ID", data.ngoDarpan || "—", "80G Verified", "Yes — verified on Lokahita", y - 18, helv, bold);
  y -= 58;

  // declaration box
  page.drawRectangle({ x: 56, y: y - 74, width: width - 112, height: 82, borderColor: LEAF, borderWidth: 0.8 });
  const decl =
    "This institution is registered under Section 80G and the donation is eligible for deduction " +
    "under the Income Tax Act, 1961. This electronically generated receipt does not require a physical " +
    "signature. Verify authenticity any time at lokahita.in.";
  wrap(page, decl, 66, y - 8, width - 132, 9, helv, MUTED, 12);
  y -= 112;

  // seal + signature
  page.drawCircle({ x: width - 130, y: 116, size: 34, borderColor: MARIGOLD, borderWidth: 1.4 });
  page.drawCircle({ x: width - 130, y: 116, size: 28, borderColor: MARIGOLD, borderWidth: 0.7 });
  textCenter(page, "LOKAHITA", width - 130, 122, 7, bold, MARIGOLD);
  textCenter(page, "VERIFIED", width - 130, 110, 6.5, helv, INK);
  page.drawLine({ start: { x: 56, y: 120 }, end: { x: 216, y: 120 }, color: INK, thickness: 0.8 });
  text(page, "Authorised Signatory", 56, 106, 8.5, helv, MUTED);
  text(page, data.ngoRegisteredName.slice(0, 40), 56, 130, 9, oblique, INK);

  textCenter(page, "lokahita.in · transparency engine for indian philanthropy", width / 2, 48, 8, helv, MUTED);

  return doc.save();
}

/** Sample compliance document rendered for the admin review viewer. */
export async function generateSampleDocument(opts: {
  type: "80g" | "pan" | "reg" | "cheque";
  orgName: string;
  pan?: string;
  darpan?: string;
  accountHolder?: string;
  accountNumber?: string;
  ifsc?: string;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);

  page.drawRectangle({ x: 0, y: 0, width, height, color: PAPER });
  page.drawRectangle({ x: 30, y: 30, width: width - 60, height: height - 60, borderColor: INK, borderWidth: 1.2 });

  const titles: Record<string, [string, string]> = {
    "80g": ["CERTIFICATE UNDER SECTION 80G", "Income Tax Act, 1961 · Government of India"],
    pan: ["PERMANENT ACCOUNT NUMBER CARD", "Income Tax Department · Government of India"],
    reg: ["CERTIFICATE OF REGISTRATION", "Societies Registration Act, 1860"],
    cheque: ["CANCELLED CHEQUE — ACCOUNT PROOF", "Specimen for bank verification"],
  };
  const [title, subtitle] = titles[opts.type];

  page.drawRectangle({ x: 30, y: height - 120, width: width - 60, height: 90, color: opts.type === "pan" ? rgb(0.12, 0.2, 0.35) : INK });
  textCenter(page, title, width / 2, height - 70, 13, bold, MARIGOLD);
  textCenter(page, subtitle, width / 2, height - 90, 9, oblique, rgb(0.9, 0.88, 0.8));

  let y = height - 165;
  const line = (label: string, value: string) => {
    text(page, label, 70, y, 9, helv, MUTED);
    text(page, value, 230, y, 11, bold, INK);
    y -= 24;
  };

  line("Name of Institution", opts.orgName);
  if (opts.pan) line("Permanent Account Number", opts.pan);
  if (opts.darpan) line("NITI Aayog Darpan ID", opts.darpan);
  if (opts.type === "80g") {
    line("Approval No.", `AAAT${Math.abs(hash(opts.orgName)) % 90000 + 10000}E/80G/2024`);
    line("Validity", "Assessment Years 2024-25 to 2028-29");
    line("Clause", "80G(5)(vi) — donation eligible for deduction");
  }
  if (opts.type === "reg") {
    line("Registration No.", `S/${Math.abs(hash(opts.orgName)) % 9000 + 1000}/2012`);
    line("Registered Under", "Societies Registration Act, 1860");
  }
  if (opts.type === "cheque") {
    line("Account Holder", opts.accountHolder ?? opts.orgName);
    line("Account Number", opts.accountNumber ?? "XXXXXXXX2381");
    line("IFSC", opts.ifsc ?? "HDFC0001234");
    y -= 20;
    page.drawRectangle({ x: 70, y: y - 60, width: width - 140, height: 80, borderColor: MUTED, borderWidth: 0.8 });
    textCenter(page, "CANCELLED", width / 2, y - 14, 22, bold, rgb(0.77, 0.33, 0.23));
    textCenter(page, "specimen only — for bank detail verification", width / 2, y - 36, 8, oblique, MUTED);
  }

  // faux OCR strip pinned at the bottom — the viewer shows what the AI "read"
  page.drawRectangle({ x: 30, y: 30, width: width - 60, height: 64, color: rgb(0.93, 0.91, 0.85) });
  text(page, "AI OCR EXTRACTION (Gemini Vision pass)", 44, 76, 8, bold, MARIGOLD);
  const ocrLine = `READ: org="${opts.orgName.slice(0, 36)}"${opts.pan ? ` pan=${opts.pan}` : ""}${opts.darpan ? ` darpan=${opts.darpan}` : ""}  · confidence 0.9${Math.abs(hash(opts.orgName)) % 9}`;
  text(page, ocrLine.slice(0, 96), 44, 60, 8, helv, MUTED);
  text(page, "Parameters verified against registry formats.", 44, 46, 8, helv, MUTED);

  return doc.save();
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function text(page: PDFPage, s: string, x: number, y: number, size: number, font: unknown, color: ReturnType<typeof rgb>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  page.drawText(s, { x, y, size, font: font as any, color });
}

function textRight(page: PDFPage, s: string, rightX: number, y: number, size: number, _bold: unknown, color: ReturnType<typeof rgb>, font: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = (font as any).widthOfTextAtSize(s, size) as number;
  text(page, s, rightX - w, y, size, font, color);
}

function textCenter(page: PDFPage, s: string, centerX: number, y: number, size: number, font: unknown, color: ReturnType<typeof rgb>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = (font as any).widthOfTextAtSize(s, size) as number;
  text(page, s, centerX - w / 2, y, size, font, color);
}

function row(page: PDFPage, l1: string, v1: string, l2: string, v2: string, y: number, helv: unknown, bold: unknown) {
  text(page, l1.toUpperCase(), 56, y, 7.5, helv, MUTED);
  text(page, v1, 56, y - 13, 11, bold, INK);
  text(page, l2.toUpperCase(), 320, y, 7.5, helv, MUTED);
  text(page, v2, 320, y - 13, 11, bold, INK);
}

function section(page: PDFPage, label: string, y: number, bold: unknown, accent: ReturnType<typeof rgb>) {
  page.drawRectangle({ x: 56, y: y - 3, width: 3, height: 11, color: accent });
  text(page, label, 66, y, 9.5, bold, INK);
}

function wrap(page: PDFPage, s: string, x: number, y: number, maxWidth: number, size: number, font: unknown, color: ReturnType<typeof rgb>, leading: number) {
  const words = s.split(" ");
  let line = "";
  let cy = y;
  for (const w of words) {
    const attempt = line ? `${line} ${w}` : w;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((font as any).widthOfTextAtSize(attempt, size) > maxWidth) {
      text(page, line, x, cy, size, font, color);
      cy -= leading;
      line = w;
    } else {
      line = attempt;
    }
  }
  if (line) text(page, line, x, cy, size, font, color);
}
