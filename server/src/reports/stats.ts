export interface ReportStatistics {
  count: number;
  highest: number | null;
  lowest: number | null;
  average: string | null;
}

export function emptyStatistics(): ReportStatistics {
  return { count: 0, highest: null, lowest: null, average: null };
}

export function roundAverageHalfUp(sum: number, count: number): string {
  if (!Number.isInteger(sum) || !Number.isInteger(count) || count <= 0) {
    throw new Error('Average rounding requires a positive integer count.');
  }

  const scaled = sum * 10;
  let tenths = Math.trunc(scaled / count);
  const remainder = scaled % count;
  if (remainder * 2 >= count) {
    tenths += 1;
  }

  const whole = Math.trunc(tenths / 10);
  const decimal = tenths % 10;
  return `${whole}.${decimal}`;
}

export function statisticsFromGlucoseValues(values: number[]): ReportStatistics {
  if (values.length === 0) {
    return emptyStatistics();
  }

  let highest = values[0] ?? 0;
  let lowest = values[0] ?? 0;
  let sum = 0;
  for (const value of values) {
    if (value > highest) {
      highest = value;
    }
    if (value < lowest) {
      lowest = value;
    }
    sum += value;
  }

  return {
    count: values.length,
    highest,
    lowest,
    average: roundAverageHalfUp(sum, values.length),
  };
}

export function formatStoredAverage(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  if (!/^[0-9]+(\.[0-9])?$/.test(value)) {
    throw new Error('Average value is not a one-decimal numeric string.');
  }
  return value.includes('.') ? value : `${value}.0`;
}
