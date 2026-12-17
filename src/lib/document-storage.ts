import crypto from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAGIC = Buffer.from("LKDOC1");

export type StoredDocument = { id: string; name: string; mimeType: string; bytes: Buffer };

function encryptionKey(): Buffer {
  const configured = process.env.DOCUMENT_STORAGE_KEY;
  if (!configured && process.env.NODE_ENV === "production") {
    throw new Error("DOCUMENT_STORAGE_KEY must be configured in production");
  }
  const key = configured
    ? Buffer.from(configured, "base64")
    : crypto.createHash("sha256").update("lokahita-local-demo-document-key-do-not-deploy").digest();
  if (key.length !== 32) throw new Error("DOCUMENT_STORAGE_KEY must be a base64-encoded 32-byte key");
  return key;
}

function storageDirectory(): string {
  return path.resolve(process.env.DOCUMENT_STORAGE_DIR ?? path.join(process.cwd(), ".private-documents"));
}

export function validateDocument(file: File, kind: string): string | null {
  if (file.size <= 0 || file.size > MAX_FILE_BYTES) return "Files must be between 1 byte and 10 MB";
  const isImage = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
  const isPdf = file.type === "application/pdf";
  if (kind === "photo" && !isImage) return "Distribution photos must be JPEG, PNG or WebP images";
  if (kind === "80g" && !isImage && !isPdf) return "80G documents must be PDF or an image";
  if (kind === "pan" && !isImage && !isPdf) return "PAN documents must be PDF or an image";
  if (kind === "reg" && !isImage && !isPdf) return "Registration documents must be PDF or an image";
  if (kind === "passbook" && !isImage && !isPdf) return "Bank passbook must be PDF or an image";
  if (kind === "invoice" && !isImage && !isPdf) return "Invoices must be PDF or an image";
  return null;
}

export async function saveEncryptedDocument(input: {
  name: string;
  mimeType: string;
  bytes: Buffer;
}): Promise<string> {
  if (input.bytes.length > MAX_FILE_BYTES) throw new Error("File exceeds the 10 MB limit");
  const id = crypto.randomUUID();
  const safeName = path.basename(input.name).replace(/[\r\n\0]/g, "_").slice(0, 160) || "document";
  const header = Buffer.from(`${input.mimeType}\n${safeName}\n`, "utf8");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(Buffer.concat([header, input.bytes])), cipher.final()]);
  const encrypted = Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
  const directory = storageDirectory();
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, `${id}.bin`), encrypted, { flag: "wx", mode: 0o600 });
  return id;
}

export async function loadEncryptedDocument(id: string): Promise<StoredDocument | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  let encrypted: Buffer;
  try {
    encrypted = await readFile(path.join(storageDirectory(), `${id}.bin`));
  } catch {
    return null;
  }
  if (encrypted.length < MAGIC.length + 28 || !encrypted.subarray(0, MAGIC.length).equals(MAGIC)) return null;
  const ivStart = MAGIC.length;
  const tagStart = ivStart + 12;
  const bodyStart = tagStart + 16;
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), encrypted.subarray(ivStart, tagStart));
  decipher.setAuthTag(encrypted.subarray(tagStart, bodyStart));
  const plaintext = Buffer.concat([decipher.update(encrypted.subarray(bodyStart)), decipher.final()]);
  const first = plaintext.indexOf(10);
  const second = plaintext.indexOf(10, first + 1);
  if (first < 0 || second < 0) return null;
  return {
    id,
    mimeType: plaintext.subarray(0, first).toString("utf8"),
    name: plaintext.subarray(first + 1, second).toString("utf8"),
    bytes: plaintext.subarray(second + 1),
  };
}
