// Types for backup-tables.mjs, so the tests can import it from TypeScript.

export const TABLES: string[];
export const RECEIPTS_BUCKET: string;
export const INSERTABLE_COLUMNS_SQL: string;
export function selectAllSql(table: string): string;
export function insertSql(table: string, columns: string[]): string;
export function insertBackup(
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>,
  tables: Record<string, unknown[]>,
  log?: (line: string) => void,
): Promise<void>;
export function requireEnv(names: string[]): void;
export function pgConfig(): { connectionString: string | undefined; ssl: { rejectUnauthorized: boolean } };
