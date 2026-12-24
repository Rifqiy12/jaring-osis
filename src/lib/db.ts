import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";
import { getDatabaseUrl, isProduction } from "./env";

declare global {
  // eslint-disable-next-line no-var
  var __jaringOsisPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!global.__jaringOsisPool) {
    const connectionString = getDatabaseUrl();
    const useSsl =
      isProduction() ||
      connectionString.includes("supabase.co") ||
      connectionString.includes("sslmode=require");

    global.__jaringOsisPool = new Pool({
      connectionString,
      max: 15,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    });
  }
  return global.__jaringOsisPool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export const MEMBER_QUOTA_ADVISORY_LOCK_KEY = 740100;
