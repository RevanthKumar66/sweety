import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

afterEach(() => {
  vi.restoreAllMocks();
});

function Broken(): never {
  throw new Error('Render failed during test');
}

describe('error boundary', () => {
  it('renders children when no rendering error occurs', () => {
    render(
      <ErrorBoundary>
        <p>Healthy content</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Healthy content')).toBeTruthy();
  });

  it('shows a reload action and still reports the rendering error', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Something went wrong/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeTruthy();
    expect(
      logged.mock.calls.some((call) =>
        call.some((item) => item instanceof Error && item.message === 'Render failed during test'),
      ),
    ).toBe(true);
  });
});
