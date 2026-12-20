import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import {
  errorResponse,
  installFetch,
  sessionResponse,
  setPath,
  type MockCall,
  type MockResponse,
} from '../../test/mockApi';

beforeEach(() => setPath('/reports?date=2026-10-15'));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function handler(overrides: (call: MockCall) => MockResponse | undefined | Promise<MockResponse>) {
  return async (call: MockCall): Promise<MockResponse> => {
    const override = await overrides(call);
    if (override) return override;
    if (call.url === '/api/auth/me') return sessionResponse();
    return errorResponse(404, 'NOT_FOUND', 'The requested resource was not found.');
  };
}

describe('reports', () => {
  it('shows daily statistics with exact average formatting and canonical slots', async () => {
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/reports/daily')) {
          return {
            body: {
              date: '2026-10-15',
              count: 2,
              highest: 140,
              lowest: 112,
              average: '126.0',
              items: [
                {
                  id: '1',
                  readingDate: '2026-10-15',
                  timeSlot: 'morning_fasting',
                  glucoseMgDl: 112,
                },
                {
                  id: '2',
                  readingDate: '2026-10-15',
                  timeSlot: 'after_lunch',
                  glucoseMgDl: 140,
                },
              ],
            },
          };
        }
        return undefined;
      }),
    );
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Showing 15 Oct 2026' })).toBeTruthy();
    expect(screen.getByText('126.0')).toBeTruthy();
    expect(screen.getByText('Highest')).toBeTruthy();
    expect(screen.getByText('Lowest')).toBeTruthy();
    expect(screen.getByText('Average')).toBeTruthy();
    expect(screen.getAllByText('Readings').length).toBeGreaterThan(0);
    const slots = screen.getByRole('heading', { name: 'Readings for this day' }).parentElement;
    expect(slots?.textContent).toContain('Morning (fasting)');
    expect(slots?.textContent).toContain('After breakfast');
    expect(slots?.textContent?.match(/Not recorded/g)).toHaveLength(2);
    expect(
      screen.getByRole('img', { name: /Daily glucose values in mg\/dL/ }).textContent,
    ).toContain('Not recorded');
  });

  it('switches to month-to-date and previous-month ranges returned by the API', async () => {
    const { calls } = installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/reports/daily')) {
          return {
            body: {
              date: '2026-10-15',
              count: 1,
              highest: 120,
              lowest: 120,
              average: '120.0',
              items: [],
            },
          };
        }
        if (call.url.startsWith('/api/reports/month-to-date')) {
          return {
            body: {
              from: '2026-10-01',
              to: '2026-10-15',
              count: 10,
              highest: 180,
              lowest: 90,
              average: '121.4',
              items: [],
            },
          };
        }
        if (call.url.startsWith('/api/reports/monthly')) {
          return {
            body: {
              from: '2026-09-01',
              to: '2026-09-30',
              count: 4,
              highest: 160,
              lowest: 100,
              average: '130.0',
              items: [],
            },
          };
        }
        return undefined;
      }),
    );
    render(<App />);
    await screen.findByText('120.0');

    fireEvent.click(screen.getByRole('button', { name: 'Month to date' }));
    expect(await screen.findByRole('heading', { name: 'Showing 1–15 Oct 2026' })).toBeTruthy();
    expect(screen.getByText('121.4')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Month to date' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('heading', { name: 'Showing 1–30 Sep 2026' })).toBeTruthy();
    expect(screen.getByText('130.0')).toBeTruthy();
    expect(calls.some((call) => call.url === '/api/reports/monthly?date=2026-10-15')).toBe(true);
  });

  it('reloads the report when the reference date changes', async () => {
    const { calls } = installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/reports/daily')) {
          const date = new URL(call.url, 'http://localhost').searchParams.get('date') ?? '';
          return {
            body: {
              date,
              count: 1,
              highest: 101,
              lowest: 101,
              average: '101.0',
              items: [],
            },
          };
        }
        return undefined;
      }),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Showing 15 Oct 2026' });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-10' } });

    expect(await screen.findByRole('heading', { name: 'Showing 10 Oct 2026' })).toBeTruthy();
    expect(calls.some((call) => call.url === '/api/reports/daily?date=2026-10-10')).toBe(true);
  });

  it('shows an empty report without converting null statistics to zero', async () => {
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/reports/daily')) {
          return {
            body: {
              date: '2026-10-15',
              count: 0,
              highest: null,
              lowest: null,
              average: null,
              items: [],
            },
          };
        }
        return undefined;
      }),
    );
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'No readings for this day' })).toBeTruthy();
    expect(screen.queryByText('Highest')).toBeNull();
    expect(screen.queryByText('0.0')).toBeNull();
    const add = screen.getByRole('link', { name: 'Add reading' });
    expect(add.getAttribute('href')).toContain('date=2026-10-15');
    expect(decodeURIComponent(add.getAttribute('href') ?? '')).toContain(
      'return=/reports?date=2026-10-15',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Change date' }));
    expect(document.activeElement).toBe(screen.getByLabelText('Date'));
  });

  it('offers Add reading within an empty previous-month period', async () => {
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/reports/monthly')) {
          return {
            body: {
              from: '2026-09-01',
              to: '2026-09-30',
              count: 0,
              highest: null,
              lowest: null,
              average: null,
              items: [],
            },
          };
        }
        return undefined;
      }),
    );
    setPath('/reports?type=monthly&date=2026-10-15');
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: 'No readings for the previous month' }),
    ).toBeTruthy();
    expect(screen.getByText('Full calendar month before the selected date.')).toBeTruthy();
    const add = screen.getByRole('link', { name: 'Add reading' });
    expect(add.getAttribute('href')).toContain('date=2026-09-30');
    expect(decodeURIComponent(add.getAttribute('href') ?? '')).toContain(
      'return=/reports?type=monthly&date=2026-10-15',
    );
  });

  it('reduces period chart date labels to the space available on a narrow chart', async () => {
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 280,
      height: 97,
      top: 0,
      left: 0,
      right: 280,
      bottom: 97,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const items = Array.from({ length: 20 }, (_, index) => ({
      id: String(index + 1),
      readingDate: `2026-12-${String(index + 1).padStart(2, '0')}`,
      timeSlot: 'morning_fasting',
      glucoseMgDl: 110 + index,
    }));
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/reports/month-to-date')) {
          return {
            body: {
              from: '2026-12-01',
              to: '2026-12-20',
              count: items.length,
              highest: 129,
              lowest: 110,
              average: '119.5',
              items,
            },
          };
        }
        return undefined;
      }),
    );
    setPath('/reports?type=month-to-date&date=2026-12-20');
    render(<App />);
    await waitFor(() => expect(document.querySelector('.chart-svg-period')).toBeTruthy());
    const svg = document.querySelector('.chart-svg-period') as SVGSVGElement;
    await waitFor(() => expect(svg.getAttribute('viewBox')).toBe('0 0 280 250'));
    expect(svg.getAttribute('viewBox')).toBe('0 0 280 250');
    const labels = [...svg.querySelectorAll('text.chart-axis-label')]
      .map((node) => node.textContent ?? '')
      .filter((text) => text.includes('Dec'));
    expect(labels.length).toBeGreaterThanOrEqual(2);
    expect(labels.length).toBeLessThanOrEqual(4);
    expect(labels[0]).toBe('1 Dec');
    expect(labels[labels.length - 1]).toBe('20 Dec');
    expect(svg.querySelectorAll('.chart-point')).toHaveLength(20);
  });

  it('shows a report load failure with retry', async () => {
    let attempts = 0;
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/reports/daily')) {
          attempts += 1;
          if (attempts === 1) {
            return errorResponse(
              503,
              'SERVICE_UNAVAILABLE',
              'The service is temporarily unavailable.',
            );
          }
          return {
            body: {
              date: '2026-10-15',
              count: 1,
              highest: 111,
              lowest: 111,
              average: '111.0',
              items: [],
            },
          };
        }
        return undefined;
      }),
    );
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Couldn’t load this report' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('111.0')).toBeTruthy();
  });

  it('does not let an earlier report response replace a newer selection', async () => {
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/reports/daily')) {
          return {
            delay: 200,
            body: {
              date: '2026-10-15',
              count: 1,
              highest: 111,
              lowest: 111,
              average: '111.0',
              items: [],
            },
          };
        }
        if (call.url.startsWith('/api/reports/month-to-date')) {
          return {
            body: {
              from: '2026-10-01',
              to: '2026-10-15',
              count: 3,
              highest: 150,
              lowest: 90,
              average: '122.3',
              items: [],
            },
          };
        }
        return undefined;
      }),
    );
    render(<App />);
    await screen.findByRole('button', { name: 'Month to date' });
    fireEvent.click(screen.getByRole('button', { name: 'Month to date' }));

    expect(await screen.findByText('122.3')).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByText('111.0')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Showing 1–15 Oct 2026' })).toBeTruthy();
  });

  it('rejects a future reference date', async () => {
    installFetch(handler(() => undefined));
    setPath('/reports?date=2999-01-01');
    render(<App />);
    expect(await screen.findByText('Date cannot be in the future.')).toBeTruthy();
  });

  it('shows a loading status while the report is requested', async () => {
    installFetch(
      handler((call) => {
        if (call.url === '/api/auth/me') return sessionResponse();
        return new Promise<MockResponse>(() => undefined);
      }),
    );
    render(<App />);
    expect(await screen.findByRole('status', { name: 'Loading report' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Reports' })).toBeTruthy());
  });
});
