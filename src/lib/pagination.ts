import { SQL, and, eq, lt, or, Column } from "drizzle-orm";

export interface CursorPayload {
  createdAt: Date;
  id: string;
}

export interface PaginationParams {
  limit: number;
  cursor: CursorPayload | null;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

/** Encode a Date and UUID into an opaque, URL-safe cursor string. */
export function encodeCursor(createdAt: Date, id: string): string {
  const payload = `${createdAt.getTime()}:${id}`;
  return Buffer.from(payload, "utf-8").toString("base64url");
}

/** Decode an opaque cursor string back into Date and UUID. */
export function decodeCursor(cursorStr: string | null | undefined): CursorPayload | null {
  if (!cursorStr || typeof cursorStr !== "string") return null;
  try {
    const raw = Buffer.from(cursorStr.trim(), "base64url").toString("utf-8");
    const [timeStr, id] = raw.split(":");
    const timestamp = parseInt(timeStr, 10);
    if (isNaN(timestamp) || !id) return null;
    return { createdAt: new Date(timestamp), id };
  } catch {
    return null;
  }
}

/** Parse query parameters with safe bounded limits. */
export function parsePaginationParams(
  urlOrParams: URL | URLSearchParams,
  defaultLimit = 12,
  maxLimit = 50,
): PaginationParams {
  const params = urlOrParams instanceof URL ? urlOrParams.searchParams : urlOrParams;
  const rawLimit = parseInt(params.get("limit") || "", 10);
  const limit = Math.max(1, Math.min(maxLimit, isNaN(rawLimit) ? defaultLimit : rawLimit));
  const cursor = decodeCursor(params.get("cursor"));

  return { limit, cursor };
}

/**
 * Builds an $O(1)$ Keyset Pagination condition for `ORDER BY created_at DESC, id DESC`.
 * Replaces slow $O(N)$ OFFSET queries with fast B-Tree index seeks.
 */
export function keysetCondition<
  TCreatedAt extends Column<any, any>,
  TId extends Column<any, any>,
>(
  createdAtCol: TCreatedAt,
  idCol: TId,
  cursor: CursorPayload | null,
): SQL | undefined {
  if (!cursor) return undefined;

  return or(
    lt(createdAtCol, cursor.createdAt),
    and(eq(createdAtCol, cursor.createdAt), lt(idCol, cursor.id)),
  );
}

/** Format array results into a standard paginated response envelope. */
export function buildPaginatedEnvelope<T extends { createdAt: Date; id: string }>(
  itemsWithExtra: T[],
  limit: number,
): PaginatedResult<T> {
  const hasMore = itemsWithExtra.length > limit;
  const items = hasMore ? itemsWithExtra.slice(0, limit) : itemsWithExtra;
  const lastItem = items[items.length - 1];
  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem.id) : null;

  return {
    items,
    nextCursor,
    hasMore,
    limit,
  };
}
