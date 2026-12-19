export interface ParsedDatabaseUrl {
  host: string;
  port: string;
  database: string;
  user: string;
}

export function parseDatabaseUrl(value: string): ParsedDatabaseUrl {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Database URL is invalid.');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('Database URL must use the postgresql protocol.');
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const user = decodeURIComponent(parsed.username);
  if (!parsed.hostname || !database || !user) {
    throw new Error('Database URL must include a host, database name, and user.');
  }

  return {
    host: parsed.hostname.toLowerCase(),
    port: parsed.port || '5432',
    database,
    user,
  };
}

export function databaseTargetsMatch(left: string, right: string): boolean {
  const first = parseDatabaseUrl(left);
  const second = parseDatabaseUrl(right);
  return (
    first.host === second.host && first.port === second.port && first.database === second.database
  );
}
