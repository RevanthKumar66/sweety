import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('application shell', () => {
  it('renders the Sweety shell and reports API process health', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Promise.resolve({
          ok: true,
          json: async () => ({ status: 'ok' }),
        }),
      ),
    );

    render(<App />);

    expect(screen.getByRole('heading', { name: 'Sweety' })).toBeTruthy();
    expect(await screen.findByText('API process is running.')).toBeTruthy();
  });
});
