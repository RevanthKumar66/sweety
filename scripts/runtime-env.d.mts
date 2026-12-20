export const DEVELOPMENT_API_PORT: string;
export const DEVELOPMENT_ORIGIN: string;
export const ISOLATED_API_PORT: string;
export const ISOLATED_ORIGIN: string;
export const ISOLATED_FRONTEND_PORT: string;

export function readEnvFile(filePath: string): Record<string, string>;
export function describeTarget(connectionString: string): string;

export interface PreparedEnvironment {
  env: NodeJS.ProcessEnv;
  databaseUrl?: string;
  testDatabaseUrl?: string;
}

export function developmentEnvironment(
  root: string,
  inherited?: NodeJS.ProcessEnv,
): PreparedEnvironment & { databaseUrl: string };

export function isolatedEnvironment(
  root: string,
  inherited?: NodeJS.ProcessEnv,
): PreparedEnvironment & { testDatabaseUrl: string };
