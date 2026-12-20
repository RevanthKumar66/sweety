import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import {
  emptyList,
  errorResponse,
  installFetch,
  sessionResponse,
  setPath,
  type MockCall,
  type MockResponse,
} from '../../test/mockApi';
import { kolkataToday } from '../../lib/dates';

beforeEach(() => setPath('/'));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const reading = (id: string, date: string, slot: string, value: number) => ({
  id,
  readingDate: date,
  timeSlot: slot,
  glucoseMgDl: value,
});

function handler(overrides: (call: MockCall) => MockResponse | Promise<MockResponse> | undefined) {
  return async (call: MockCall): Promise<MockResponse> => {
    const override = await overrides(call);
    if (override) return override;
    if (call.url === '/api/auth/me') return sessionResponse();
    if (call.url.startsWith('/api/readings') && call.method === 'GET') return { body: emptyList() };
    if (call.url.startsWith('/api/reports/')) {
      return {
        body: {
          date: kolkataToday(),
          from: kolkataToday(),
          to: kolkataToday(),
          count: 0,
          highest: null,
          lowest: null,
          average: null,
          items: [],
        },
      };
    }
    return errorResponse(404, 'NOT_FOUND', 'The requested resource was not found.');
  };
}

async function openCreateForm() {
  setPath('/readings/new?return=%2Freadings');
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Add reading' })).toBeTruthy();
  await screen.findByRole('radio', { name: /After breakfast/ });
}

async function fillAndSave(value: string) {
  const lunch = screen.getByRole('radio', { name: /After lunch/ });
  if (!(lunch as HTMLInputElement).disabled) {
    fireEvent.click(lunch);
  }
  fireEvent.change(screen.getByLabelText('Glucose value'), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Save reading' }));
}

describe('reading form validation', () => {
  it.each([
    ['', 'Value is required.'],
    ['112.5', 'Value must be a whole number between 40 and 600.'],
    ['abc', 'Value must be a whole number between 40 and 600.'],
    ['39', 'Value must be a whole number between 40 and 600.'],
    ['601', 'Value must be a whole number between 40 and 600.'],
  ])('rejects glucose input %j', async (value, message) => {
    const { calls } = installFetch(handler(() => undefined));
    await openCreateForm();
    await fillAndSave(value);

    expect(await screen.findByText(message)).toBeTruthy();
    expect((screen.getByLabelText('Glucose value') as HTMLInputElement).value).toBe(value);
    expect(calls.some((call) => call.method === 'POST' && call.url === '/api/readings')).toBe(
      false,
    );
  });

  it.each(['40', '600'])('accepts boundary glucose value %s', async (value) => {
    const { calls } = installFetch(
      handler((call) => {
        if (call.url === '/api/readings' && call.method === 'POST') {
          return {
            status: 201,
            body: reading('9', kolkataToday(), 'after_lunch', Number(value)),
          };
        }
        return undefined;
      }),
    );
    await openCreateForm();
    await fillAndSave(value);

    expect(await screen.findByText('Reading saved.')).toBeTruthy();
    const created = calls.find((call) => call.method === 'POST' && call.url === '/api/readings');
    expect(created?.body).toMatchObject({ glucoseMgDl: Number(value), timeSlot: 'after_lunch' });
    expect(created?.headers.get('X-CSRF-Token')).toBe('session-csrf');
  });

  it('rejects a future date', async () => {
    installFetch(handler(() => undefined));
    await openCreateForm();
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2999-01-01' } });
    fireEvent.click(screen.getByRole('radio', { name: /Morning/ }));
    fireEvent.change(screen.getByLabelText('Glucose value'), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save reading' }));

    expect(await screen.findByText('Date cannot be in the future.')).toBeTruthy();
  });

  it('requires a time slot', async () => {
    installFetch(handler(() => undefined));
    await openCreateForm();
    fireEvent.change(screen.getByLabelText('Glucose value'), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save reading' }));
    expect(await screen.findByText('Select a time slot.')).toBeTruthy();
  });

  it('marks recorded slots unavailable', async () => {
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          return {
            body: {
              items: [reading('3', kolkataToday(), 'after_breakfast', 130)],
              page: 1,
              pageSize: 4,
              totalItems: 1,
              totalPages: 1,
            },
          };
        }
        return undefined;
      }),
    );
    await openCreateForm();
    const breakfast = await screen.findByRole('radio', { name: /After breakfast/ });
    await waitFor(() => expect((breakfast as HTMLInputElement).disabled).toBe(true));
    const card = breakfast.closest('.slot-option') as HTMLElement;
    expect(within(card).getByText('Already recorded')).toBeTruthy();
    expect(card.querySelector('.slot-option-value')?.textContent).toMatch(/130\s*mg\/dL/);
    const edit = within(card).getByRole('link', { name: 'Edit After breakfast reading' });
    expect(edit.getAttribute('href')).toContain('/readings/3/edit');
    expect(edit.closest('label')).toBeNull();
  });

  it('shows a completion state without unusable controls and restores the form on another date', async () => {
    const full = ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner'].map(
      (slot, index) => reading(String(index + 1), kolkataToday(), slot, 100 + index),
    );
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          const requested = new URL(call.url, 'http://localhost').searchParams;
          const from = requested.get('from');
          const items = from === null || from === kolkataToday() ? full : [];
          return {
            body: {
              items,
              page: 1,
              pageSize: 4,
              totalItems: items.length,
              totalPages: 1,
            },
          };
        }
        return undefined;
      }),
    );
    setPath('/readings/new?return=%2Freadings');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Add reading' })).toBeTruthy();
    expect(
      await screen.findByText(
        'All four slots are recorded for this date. Choose another date or edit a reading.',
      ),
    ).toBeTruthy();
    await waitFor(() => expect(screen.queryAllByRole('radio')).toHaveLength(0));
    expect(screen.queryByLabelText('Glucose value')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save reading' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /^Edit / })).toHaveLength(4);
    expect((screen.getByLabelText('Date') as HTMLInputElement).disabled).toBe(false);

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-11-02' } });
    expect(await screen.findByLabelText('Glucose value')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Save reading' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    fireEvent.change(screen.getByLabelText('Glucose value'), { target: { value: '118' } });
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: kolkataToday() } });
    await waitFor(() => expect(screen.queryByLabelText('Glucose value')).toBeNull());
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-11-02' } });
    expect(((await screen.findByLabelText('Glucose value')) as HTMLInputElement).value).toBe('118');
  });

  it('keeps the current slot selectable while editing', async () => {
    installFetch(
      handler((call) => {
        if (call.url === '/api/readings/5') {
          return { body: reading('5', '2026-12-01', 'after_lunch', 140) };
        }
        if (call.url.startsWith('/api/readings?') && call.method === 'GET') {
          return {
            body: {
              items: [
                reading('5', '2026-12-01', 'after_lunch', 140),
                reading('6', '2026-12-01', 'after_dinner', 150),
              ],
              page: 1,
              pageSize: 4,
              totalItems: 2,
              totalPages: 1,
            },
          };
        }
        return undefined;
      }),
    );
    setPath('/readings/5/edit?return=%2Freadings');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Edit reading' })).toBeTruthy();
    const lunch = await screen.findByRole('radio', { name: /After lunch/ });
    await waitFor(() => expect((lunch as HTMLInputElement).disabled).toBe(false));
    expect((lunch as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('radio', { name: /After dinner/ }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect((screen.getByLabelText('Glucose value') as HTMLInputElement).value).toBe('140');
  });

  it('shows a duplicate-slot conflict and preserves entered values', async () => {
    installFetch(
      handler((call) => {
        if (call.method === 'POST') {
          return errorResponse(
            409,
            'DUPLICATE_SLOT',
            'A reading already exists for After lunch on this date.',
          );
        }
        return undefined;
      }),
    );
    await openCreateForm();
    await fillAndSave('145');

    expect(
      await screen.findByText('A reading already exists for After lunch on this date.'),
    ).toBeTruthy();
    expect((screen.getByLabelText('Glucose value') as HTMLInputElement).value).toBe('145');
  });

  it('shows the daily limit conflict', async () => {
    installFetch(
      handler((call) => {
        if (call.method === 'POST') {
          return errorResponse(409, 'DAILY_LIMIT', 'Maximum four readings per day.');
        }
        return undefined;
      }),
    );
    await openCreateForm();
    await fillAndSave('145');
    expect(await screen.findByText('Maximum four readings per day.')).toBeTruthy();
    expect((screen.getByLabelText('Glucose value') as HTMLInputElement).value).toBe('145');
  });

  it('preserves values when saving fails and prevents duplicate submissions', async () => {
    let posts = 0;
    let release: (() => void) | undefined;
    installFetch(
      handler((call) => {
        if (call.method === 'POST') {
          posts += 1;
          return new Promise<MockResponse>((resolve) => {
            release = () =>
              resolve(
                errorResponse(
                  503,
                  'SERVICE_UNAVAILABLE',
                  'The service is temporarily unavailable.',
                ),
              );
          });
        }
        return undefined;
      }),
    );
    await openCreateForm();
    fireEvent.click(screen.getByRole('radio', { name: /After lunch/ }));
    fireEvent.change(screen.getByLabelText('Glucose value'), { target: { value: '133' } });
    const save = screen.getByRole('button', { name: 'Save reading' });
    fireEvent.click(save);
    fireEvent.click(screen.getByRole('button', { name: 'Saving…' }));

    await waitFor(() => expect(posts).toBe(1));
    release?.();
    expect(
      await screen.findByText('Couldn’t save the reading. Your changes are still here.'),
    ).toBeTruthy();
    expect((screen.getByLabelText('Glucose value') as HTMLInputElement).value).toBe('133');
    expect(posts).toBe(1);
    expect(screen.queryByText('Reading saved.')).toBeNull();
  });

  it('asks before discarding unsaved changes and keeps the entered value', async () => {
    installFetch(handler(() => undefined));
    await openCreateForm();
    fireEvent.change(screen.getByLabelText('Glucose value'), { target: { value: '126' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    const confirmation = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Keep editing' }));

    expect((screen.getByLabelText('Glucose value') as HTMLInputElement).value).toBe('126');
    expect(window.location.pathname).toBe('/readings/new');
  });

  it('keeps an unsaved form open when browser history moves away', async () => {
    installFetch(handler(() => undefined));
    await openCreateForm();
    fireEvent.change(screen.getByLabelText('Glucose value'), { target: { value: '128' } });

    window.history.pushState(null, '', '/');
    fireEvent.popState(window);

    expect(await screen.findByRole('dialog', { name: 'Discard unsaved changes?' })).toBeTruthy();
    expect(window.location.pathname).toBe('/readings/new');
    expect((screen.getByLabelText('Glucose value') as HTMLInputElement).value).toBe('128');
  });
});

describe('reading history', () => {
  const history = [
    reading('1', '2026-12-19', 'morning_fasting', 112),
    reading('2', '2026-12-18', 'after_lunch', 140),
  ];

  function listBody(items = history, page = 1, totalItems = items.length, totalPages = 1) {
    return { items, page, pageSize: 20, totalItems, totalPages };
  }

  it('renders history and supports edit and delete actions', async () => {
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          return { body: listBody() };
        }
        return undefined;
      }),
    );
    setPath('/readings');
    render(<App />);

    expect((await screen.findAllByText('19 Dec 2026')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Morning (fasting)').length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('link', { name: 'Edit Morning (fasting) reading on 19 Dec 2026' }).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Showing 1–2 of 2 readings/)).toBeTruthy();
  });

  it('shows the first-use empty state', async () => {
    installFetch(handler(() => undefined));
    setPath('/readings');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'No readings yet' })).toBeTruthy();
    expect(screen.getByText('Add your first glucose reading.')).toBeTruthy();
  });

  it('shows a filtered empty state and can clear filters', async () => {
    installFetch(handler(() => undefined));
    setPath('/readings?from=2026-01-01&to=2026-01-02');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'No matching readings' })).toBeTruthy();
    fireEvent.click(
      within(
        screen.getByRole('heading', { name: 'No matching readings' }).parentElement as HTMLElement,
      ).getByRole('button', { name: 'Clear filters' }),
    );
    await waitFor(() => expect(window.location.search).toBe(''));
    expect(await screen.findByRole('heading', { name: 'No readings yet' })).toBeTruthy();
  });

  it('applies filters through the server query and resets to page 1', async () => {
    const { calls } = installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          return { body: listBody() };
        }
        return undefined;
      }),
    );
    setPath('/readings?page=2');
    render(<App />);
    await screen.findByText(/Showing/);

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('combobox', { name: /Time slot/ }));
    fireEvent.click(screen.getByRole('option', { name: 'After lunch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => {
      expect(
        calls.some(
          (call) =>
            call.url.includes('from=2026-12-01') &&
            call.url.includes('timeSlot=after_lunch') &&
            call.url.includes('page=1'),
        ),
      ).toBe(true);
    });
    expect(window.location.search).not.toContain('page=2');
  });

  it('rejects an invalid filter range without requesting it', async () => {
    const { calls } = installFetch(handler(() => undefined));
    setPath('/readings');
    render(<App />);
    await screen.findByRole('heading', { name: 'No readings yet' });
    const before = calls.length;

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-10' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(
      await screen.findByText('The start date must be on or before the end date.'),
    ).toBeTruthy();
    expect(calls.length).toBe(before);
  });

  it('paginates with server totals and disables boundary controls', async () => {
    const { calls } = installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          const page = new URL(call.url, 'http://localhost').searchParams.get('page') ?? '1';
          return {
            body: listBody(
              [reading(page, '2026-12-19', 'morning_fasting', 100 + Number(page))],
              Number(page),
              45,
              3,
            ),
          };
        }
        return undefined;
      }),
    );
    setPath('/readings');
    render(<App />);

    expect(await screen.findByText('Page 1 of 3')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Previous page' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Page 2' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

    expect(await screen.findByText('Page 2 of 3')).toBeTruthy();
    expect(calls.some((call) => call.url.includes('page=2'))).toBe(true);
    expect(screen.getByText(/Showing 21–21 of 45 readings/)).toBeTruthy();
  });

  it('confirms deletion, identifies the reading, and deletes it', async () => {
    let deleted = false;
    const { calls } = installFetch(
      handler((call) => {
        if (call.method === 'DELETE') {
          deleted = true;
          return { status: 204 };
        }
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          return { body: deleted ? emptyList() : listBody([history[0]!]) };
        }
        return undefined;
      }),
    );
    setPath('/readings');
    render(<App />);
    const deleteButtons = await screen.findAllByRole('button', {
      name: 'Delete Morning (fasting) reading on 19 Dec 2026',
    });
    fireEvent.click(deleteButtons[0]!);

    const dialog = await screen.findByRole('dialog', { name: 'Delete this reading?' });
    expect(within(dialog).getByText(/19 Dec 2026, Morning \(fasting\), 112 mg\/dL/)).toBeTruthy();
    expect(within(dialog).getByText(/This cannot be undone/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete reading' }));

    expect(await screen.findByText('Reading deleted.')).toBeTruthy();
    expect(calls.some((call) => call.method === 'DELETE' && call.url === '/api/readings/1')).toBe(
      true,
    );
    expect(await screen.findByRole('heading', { name: 'No readings yet' })).toBeTruthy();
  });

  it('returns to the previous page after deleting the last item on a later page', async () => {
    let deleted = false;
    installFetch(
      handler((call) => {
        if (call.method === 'DELETE') {
          deleted = true;
          return { status: 204 };
        }
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          const page = Number(
            new URL(call.url, 'http://localhost').searchParams.get('page') ?? '1',
          );
          if (deleted && page === 2) {
            return { body: listBody([], 2, 20, 1) };
          }
          if (page === 2) {
            return { body: listBody([history[0]!], 2, 21, 2) };
          }
          return { body: listBody(history, 1, deleted ? 20 : 21, deleted ? 1 : 2) };
        }
        return undefined;
      }),
    );
    setPath('/readings?page=2');
    render(<App />);
    const deleteButtons = await screen.findAllByRole('button', {
      name: 'Delete Morning (fasting) reading on 19 Dec 2026',
    });
    fireEvent.click(deleteButtons[0]!);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete reading' }));

    await waitFor(() => expect(window.location.search).not.toContain('page=2'));
    expect((await screen.findAllByText('18 Dec 2026')).length).toBeGreaterThan(0);
  });

  it('ignores a stale list response after filters change', async () => {
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          if (call.url.includes('from=2026-12-01')) {
            return { body: listBody([reading('8', '2026-12-02', 'after_dinner', 180)]) };
          }
          return {
            delay: 150,
            body: listBody([reading('1', '2026-12-19', 'morning_fasting', 112)]),
          };
        }
        return undefined;
      }),
    );
    setPath('/readings');
    render(<App />);
    await screen.findByLabelText('From');

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect((await screen.findAllByText('180')).length).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(screen.queryByText('112')).toBeNull();
  });

  it('restores focus after cancelling delete confirmation', async () => {
    installFetch(
      handler((call) => {
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          return { body: listBody([history[0]!]) };
        }
        return undefined;
      }),
    );
    setPath('/readings');
    render(<App />);
    const buttons = await screen.findAllByRole('button', {
      name: 'Delete Morning (fasting) reading on 19 Dec 2026',
    });
    const trigger = buttons.find((button) => button.offsetParent !== null) ?? buttons[0]!;
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });
});
