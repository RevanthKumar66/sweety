import pg from 'pg';

const DATE_OID = 1082;
const TIMESTAMP_OID = 1114;
const TIMESTAMPTZ_OID = 1184;
const INT8_OID = 20;
const NUMERIC_OID = 1700;

let configured = false;

export function configurePgTypes(): void {
  if (configured) {
    return;
  }

  pg.types.setTypeParser(DATE_OID, (value) => value);
  pg.types.setTypeParser(TIMESTAMP_OID, (value) => value);
  pg.types.setTypeParser(TIMESTAMPTZ_OID, (value) => value);
  pg.types.setTypeParser(INT8_OID, (value) => value);
  pg.types.setTypeParser(NUMERIC_OID, (value) => value);
  configured = true;
}

export function parseCount(value: string): number {
  if (!/^[0-9]+$/.test(value)) {
    throw new Error('Count value is not a non-negative integer string.');
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error('Count value exceeds the safe integer range.');
  }

  return parsed;
}

export function parseNumeric(value: string): string {
  if (!/^-?[0-9]+(\.[0-9]+)?$/.test(value)) {
    throw new Error('Numeric value is not a decimal string.');
  }

  return value;
}
