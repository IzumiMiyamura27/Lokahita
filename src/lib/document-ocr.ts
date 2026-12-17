import { loadEncryptedDocument } from "./document-storage";
import { callAiService, remoteAiEnabled } from "./pipeline";

export interface DocumentOcrResult {
  ocrVerified: boolean;
  darpanFound: boolean;
  panFound: boolean;
  nameFound: boolean;
  summary: string;
}

function extractDocId(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/\/api\/documents\/[^/]+\/([0-9a-f-]{8,64})/i);
  return match?.[1] ?? null;
}

/**
 * Decrypts uploaded NGO documents and runs Python OCR/PDF text extraction via FastAPI
 * to verify that the Darpan ID, PAN, and NGO name actually appear inside the files.
 */
export async function verifyUploadedDocumentsOcr(input: {
  docUrls: Array<string | null | undefined>;
  expectedDarpan: string;
  expectedPan: string;
  expectedName: string;
}): Promise<DocumentOcrResult> {
  if (!remoteAiEnabled()) {
    return {
      ocrVerified: false,
      darpanFound: false,
      panFound: false,
      nameFound: false,
      summary: "OCR skipped (AI service offline)",
    };
  }

  let darpanFound = false;
  let panFound = false;
  let nameFound = false;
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
      ocr_verified?: boolean;
    }>("/ai/ocr-document", {
      filename: stored.name,
      mime_type: stored.mimeType,
      content_base64: stored.bytes.toString("base64"),
      expected_darpan: input.expectedDarpan,
      expected_pan: input.expectedPan,
      expected_name: input.expectedName,
    });

    if (res) {
      if (res.darpan_found) darpanFound = true;
      if (res.pan_found) panFound = true;
      if (res.name_found) nameFound = true;
    }
  }

  if (!checkedAny) {
    return {
      ocrVerified: false,
      darpanFound: false,
      panFound: false,
      nameFound: false,
      summary: "No uploaded documents available for OCR",
    };
  }

  const ocrVerified = darpanFound || (panFound && nameFound);
  const hits = [
    darpanFound ? "Darpan ID matched" : null,
    panFound ? "PAN matched" : null,
    nameFound ? "NGO name matched" : null,
  ].filter(Boolean);

  return {
    ocrVerified,
    darpanFound,
    panFound,
    nameFound,
    summary: hits.length > 0 ? `OCR: ${hits.join(", ")}` : "OCR: No text match found (manual review required)",
  };
}
