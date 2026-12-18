import { loadEncryptedDocument } from "./document-storage";
import { callAiService, remoteAiEnabled } from "./pipeline";

export interface DocumentOcrResult {
  ocrVerified: boolean;
  darpanFound: boolean;
  panFound: boolean;
  nameFound: boolean;
  bankVerified: boolean;
  ifscFound: boolean;
  accountFound: boolean;
  holderFound: boolean;
  summary: string;
}

function extractDocId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/\/api\/documents\/[^/]+\/([0-9a-f-]{8,64})/i);
  return match?.[1] ?? null;
}

/**
 * Decrypts uploaded NGO documents and runs Python OCR/PDF text extraction via FastAPI
 * to verify Darpan ID, PAN, NGO name, and bank passbook details (IFSC, account, holder).
 */
export async function verifyUploadedDocumentsOcr(input: {
  docUrls: Array<string | null | undefined>;
  expectedDarpan: string;
  expectedPan: string;
  expectedName: string;
  expectedIfsc?: string;
  expectedAccount?: string;
  expectedHolder?: string;
  passbookUrl?: string | null;
}): Promise<DocumentOcrResult> {
  if (!remoteAiEnabled()) {
    return {
      ocrVerified: false,
      darpanFound: false,
      panFound: false,
      nameFound: false,
      bankVerified: false,
      ifscFound: false,
      accountFound: false,
      holderFound: false,
      summary: "OCR skipped (AI service offline)",
    };
  }

  let darpanFound = false;
  let panFound = false;
  let nameFound = false;
  let ifscFound = false;
  let accountFound = false;
  let holderFound = false;
  let checkedAny = false;

  for (const url of input.docUrls) {
    const docId = extractDocId(url);
    if (!docId) continue;

    const stored = await loadEncryptedDocument(docId).catch(() => null);
    if (!stored) continue;
    checkedAny = true;

    const res = await callAiService<{
      darpan_found?: boolean;
      pan_found?: boolean;
      name_found?: boolean;
      ifsc_found?: boolean;
      account_found?: boolean;
      holder_found?: boolean;
    }>("/ai/ocr-document", {
      filename: stored.name,
      mime_type: stored.mimeType,
      content_base64: stored.bytes.toString("base64"),
      expected_darpan: input.expectedDarpan,
      expected_pan: input.expectedPan,
      expected_name: input.expectedName,
      expected_ifsc: input.expectedIfsc ?? "",
      expected_account: input.expectedAccount ?? "",
      expected_holder: input.expectedHolder ?? "",
    });

    if (res) {
      if (res.darpan_found) darpanFound = true;
      if (res.pan_found) panFound = true;
      if (res.name_found) nameFound = true;
      if (res.ifsc_found) ifscFound = true;
      if (res.account_found) accountFound = true;
      if (res.holder_found) holderFound = true;
    }
  }

  if (!checkedAny) {
    return {
      ocrVerified: false,
      darpanFound: false,
      panFound: false,
      nameFound: false,
      bankVerified: false,
      ifscFound: false,
      accountFound: false,
      holderFound: false,
      summary: "No uploaded documents available for OCR",
    };
  }

  const bankVerified = ifscFound || accountFound || holderFound;
  const ocrVerified = darpanFound || (panFound && nameFound);
  const hits = [
    darpanFound ? "Darpan ID matched" : null,
    panFound ? "PAN matched" : null,
    nameFound ? "NGO name matched" : null,
    bankVerified ? "Bank details matched" : input.passbookUrl ? "Bank proof mismatch" : null,
  ].filter(Boolean);

  return {
    ocrVerified,
    darpanFound,
    panFound,
    nameFound,
    bankVerified,
    ifscFound,
    accountFound,
    holderFound,
    summary: hits.length > 0 ? `OCR: ${hits.join(", ")}` : "OCR: No text match found (manual review required)",
  };
}
