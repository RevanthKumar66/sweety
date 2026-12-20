import { describe, expect, it } from 'vitest';
import { resolveProxyPort } from '../vite.config';

describe('Vite API proxy', () => {
  it('sends development requests to the development API on port 3010', () => {
    expect(resolveProxyPort({})).toBe('3010');
    expect(resolveProxyPort({ PORT: '3000', SWEETY_RUNTIME_MODE: 'development' })).toBe('3010');
    expect(resolveProxyPort({ PORT: '3011' })).toBe('3010');
  });

  it('sends isolated verification requests to the isolated API on port 3011', () => {
    expect(resolveProxyPort({ SWEETY_RUNTIME_MODE: 'isolated', PORT: '3010' })).toBe('3011');
  });
});
