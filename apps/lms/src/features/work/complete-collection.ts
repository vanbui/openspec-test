import type { Failure, Result } from '@/features/shell/result';

/** One page as a typed service read it: its rows and the server's own pagination. */
export type CollectionPage<T> = { rows: T[]; page: number; pageSize: number; pageCount: number; total: number };

const malformed = { status: 'unavailable', reason: 'malformed' } as const;

/**
 * Read every page of an existing scoped collection before anything groups, counts or claims empty (UI16-03).
 * A failed page, duplicate identifiers, a total or page size that changes between pages, inconsistent pagination or
 * more rows than the safety cap make the whole collection unavailable; it is never returned truncated as complete.
 */
export async function collectComplete<T>(read: (page: number) => Promise<Result<CollectionPage<T>>>, key: (row: T) => string,
  { maxItems = 1000 }: { maxItems?: number } = {}): Promise<Result<T[]>> {
  const rows: T[] = [];
  const seen = new Set<string>();
  let expected: { total: number; pageSize: number; pageCount: number } | undefined;
  for (let page = 1; ; page++) {
    const result = await read(page);
    if (result.status !== 'available') return result as Failure;
    const part = result.data;
    if (part.page !== page || !Number.isSafeInteger(part.total) || part.total < 0 || part.pageSize < 1
      || part.pageCount !== Math.ceil(part.total / part.pageSize)) return malformed;
    if (expected && (expected.total !== part.total || expected.pageSize !== part.pageSize || expected.pageCount !== part.pageCount)) return malformed;
    expected = { total: part.total, pageSize: part.pageSize, pageCount: part.pageCount };
    if (part.total > maxItems) return malformed;
    const remaining = part.total - (page - 1) * part.pageSize;
    if (part.rows.length !== Math.max(0, Math.min(part.pageSize, remaining))) return malformed;
    for (const row of part.rows) {
      const id = key(row);
      if (seen.has(id)) return malformed;
      seen.add(id);
      rows.push(row);
    }
    if (page >= part.pageCount) return rows.length === part.total ? { status: 'available', data: rows } : malformed;
  }
}
