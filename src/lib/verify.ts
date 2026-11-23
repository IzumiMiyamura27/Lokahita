import { prescreenNgoDocuments, type PrescreenResult } from "./ai";

/** Narrow helper: accept a loose request body and run the 2A pre-screen. */
export function prescreenNgoDocumentInputsOf(body: {
  registeredName?: string;
  bankAccountHolderName?: string;
  panNumber?: string;
  darpanId?: string;
  bankIfsc?: string;
  doc80gUrl?: string | null;
  docPanUrl?: string | null;
  docRegCertUrl?: string | null;
}): PrescreenResult {
  return prescreenNgoDocuments({
    registeredName: String(body.registeredName ?? ""),
    bankAccountHolderName: String(body.bankAccountHolderName ?? ""),
    panNumber: String(body.panNumber ?? ""),
    darpanId: String(body.darpanId ?? ""),
    bankIfsc: body.bankIfsc ? String(body.bankIfsc) : undefined,
    doc80gUrl: body.doc80gUrl ?? null,
    docPanUrl: body.docPanUrl ?? null,
    docRegCertUrl: body.docRegCertUrl ?? null,
  });
}
