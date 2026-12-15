import fs from "fs";
import path from "path";
import crypto from "crypto";

export const MAX_FILE_SIZE_BYTES = 12 * 1024 * 1024; // 12 MB

export type FileCategory = "verification" | "proof" | "general";

export interface StoredFileMetadata {
  storageKey: string;
  publicUrl: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

/** Detect genuine MIME type by inspecting leading magic bytes. */
export function detectMimeType(buffer: Buffer): string | null {
  if (buffer.length < 4) return null;

  // PDF: %PDF- (0x25 0x50 0x44 0x46)
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    return "application/pdf";
  }

  // PNG: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG / JPG: 0xFF 0xD8 0xFF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

/** Get base uploads directory on the persistent filesystem. */
export function getUploadRoot(): string {
  const custom = process.env.UPLOAD_DIR;
  if (custom) {
    const resolved = path.resolve(custom);
    if (!fs.existsSync(resolved)) fs.mkdirSync(resolved, { recursive: true });
    return resolved;
  }
  const defaultDir = path.resolve(process.cwd(), "uploads");
  if (!fs.existsSync(defaultDir)) fs.mkdirSync(defaultDir, { recursive: true });
  return defaultDir;
}

/** Sanitize filename to avoid path injection and dangerous characters. */
export function sanitizeFilename(filename: string): string {
  const base = path.basename(filename);
  return base
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_")
    .slice(0, 100);
}

/**
 * Production Storage Service.
 * Writes verified files to persistent storage with collision-resistant keys.
 */
export async function saveFile(
  buffer: Buffer,
  originalFilename: string,
  category: FileCategory = "general",
): Promise<StoredFileMetadata> {
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File exceeds maximum permitted size of ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB`);
  }

  const mimeType = detectMimeType(buffer);
  if (!mimeType) {
    throw new Error("Invalid or unsupported file format. Only genuine PDF, PNG, JPEG, and WebP files are accepted.");
  }

  const cleanName = sanitizeFilename(originalFilename);
  const ext = path.extname(cleanName) || (mimeType === "application/pdf" ? ".pdf" : ".jpg");
  const uniqueToken = crypto.randomBytes(8).toString("hex");
  const timestamp = Date.now();
  const storageKey = `${category}/${timestamp}_${uniqueToken}${ext}`;

  // Ensure target category directory exists
  const root = getUploadRoot();
  const targetDir = path.join(root, category);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const targetPath = path.join(root, storageKey);
  await fs.promises.writeFile(targetPath, buffer);

  const publicUrl = `/api/files/${storageKey}`;

  return {
    storageKey,
    publicUrl,
    originalName: cleanName,
    mimeType,
    size: buffer.length,
    uploadedAt: new Date().toISOString(),
  };
}

/**
 * Retrieve a stored file by its key with strict directory traversal prevention.
 */
export async function getFile(storageKey: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const root = getUploadRoot();
  const safeNormalized = path.normalize(storageKey).replace(/^(\.\.[\/\\])+/, "");
  const fullPath = path.join(root, safeNormalized);

  // Security guard: verify the resolved path stays within the upload root
  if (!fullPath.startsWith(root)) {
    return null;
  }

  if (!fs.existsSync(fullPath)) {
    return null;
  }

  const buffer = await fs.promises.readFile(fullPath);
  const mimeType = detectMimeType(buffer) || "application/octet-stream";

  return { buffer, mimeType };
}

/**
 * Delete a file from persistent storage.
 */
export async function deleteFile(storageKey: string): Promise<boolean> {
  const root = getUploadRoot();
  const safeNormalized = path.normalize(storageKey).replace(/^(\.\.[\/\\])+/, "");
  const fullPath = path.join(root, safeNormalized);

  if (!fullPath.startsWith(root)) return false;
  if (!fs.existsSync(fullPath)) return false;

  await fs.promises.unlink(fullPath);
  return true;
}
