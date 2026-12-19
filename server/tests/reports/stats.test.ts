import { describe, expect, it } from 'vitest';
import {
  formatStoredAverage,
  roundAverageHalfUp,
  statisticsFromGlucoseValues,
} from '../../src/reports/stats.js';

describe('report statistics', () => {
  it('returns empty statistics without zero-filled extrema', () => {
    expect(statisticsFromGlucoseValues([])).toEqual({
      count: 0,
      highest: null,
      lowest: null,
      average: null,
    });
  });

  it('weights individual readings and rounds half-up to one decimal', () => {
    expect(statisticsFromGlucoseValues([100, 101, 101, 101])).toEqual({
      count: 4,
      highest: 101,
      lowest: 100,
      average: '100.8',
    });
    expect(statisticsFromGlucoseValues([100, 100, 100, 101]).average).toBe('100.3');
    expect(statisticsFromGlucoseValues([100, 120, 150])).toEqual({
      count: 3,
      highest: 150,
      lowest: 100,
      average: '123.3',
    });
    expect(statisticsFromGlucoseValues([112, 140]).average).toBe('126.0');
    expect(statisticsFromGlucoseValues([40])).toEqual({
      count: 1,
      highest: 40,
      lowest: 40,
      average: '40.0',
    });
    expect(statisticsFromGlucoseValues([600, 600])).toEqual({
      count: 2,
      highest: 600,
      lowest: 600,
      average: '600.0',
    });
  });

  it('rounds halfway tenths away from zero using integer arithmetic', () => {
    expect(roundAverageHalfUp(403, 4)).toBe('100.8');
    expect(roundAverageHalfUp(401, 4)).toBe('100.3');
    expect(roundAverageHalfUp(201, 2)).toBe('100.5');
  });

  it('keeps a stored average as one-decimal text', () => {
    expect(formatStoredAverage('126.0')).toBe('126.0');
    expect(formatStoredAverage('126')).toBe('126.0');
    expect(formatStoredAverage(null)).toBeNull();
  });
});
