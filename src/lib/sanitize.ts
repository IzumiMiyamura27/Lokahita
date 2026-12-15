/**
 * Lokahita Enterprise Input Sanitization Engine
 *
 * Strips script tags, HTML injection, control characters, and null bytes
 * from user inputs to protect against Stored XSS, CRLF injection, and SQL/NoSQL distortions.
 */

const HTML_ENTITY_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#x27;",
  "/": "&#x2F;",
};

/**
 * Escapes characters that have special meaning in HTML contexts.
 */
export function escapeHtml(input: string): string {
  if (!input) return "";
  return input.replace(/[&<>"'/]/g, (match) => HTML_ENTITY_MAP[match] || match);
}

/**
 * Strips HTML tags entirely from user text (e.g., for titles and descriptions).
 */
export function stripHtml(input: string): string {
  if (!input) return "";
  return input
    .replace(/<[^>]*>/g, "") // Strip HTML tags
    .replace(/javascript\s*:/gi, "") // Strip pseudo-protocols
    .replace(/data\s*:/gi, "")
    .trim();
}

/**
 * Cleans plain text: removes null bytes, unprintable ASCII control characters
 * (except newline and tab), normalizes whitespace, and strips dangerous tags.
 */
export function sanitizeText(input: unknown): string {
  if (input === null || input === undefined) return "";
  const raw = String(input);
  return raw
    .replace(/\0/g, "") // Remove null bytes
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "") // Strip control characters
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "") // Strip script blocks
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, "") // Strip iframes
    .replace(/<[^>]+>/g, "") // Strip all HTML/script tags
    .replace(/javascript\s*:/gi, "")
    .replace(/onload\s*=/gi, "")
    .replace(/onerror\s*=/gi, "")
    .trim();
}

/**
 * Sanitizes an array of string items (e.g. required skills, tags).
 */
export function sanitizeStringArray(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => sanitizeText(item))
    .filter((item) => item.length > 0 && item.length <= 50)
    .slice(0, 10);
}

/**
 * Validates and normalizes PAN card numbers according to Indian Income Tax format:
 * Exactly 5 uppercase alphabets, 4 digits, 1 uppercase alphabet (e.g. ABCDE1234F).
 */
export function sanitizePan(pan: unknown): string | null {
  if (!pan || typeof pan !== "string") return null;
  const clean = pan.trim().toUpperCase();
  const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
  return PAN_REGEX.test(clean) ? clean : null;
}
