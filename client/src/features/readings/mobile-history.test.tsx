import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import {
  installFetch,
  sessionResponse,
  setPath,
  type MockCall,
  type MockResponse,
} from '../../test/mockApi';

beforeEach(() => setPath('/readings'));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function dispatchTab(element: HTMLElement, shiftKey = false): boolean {
  const event = createEvent.keyDown(element, { key: 'Tab', shiftKey });
  fireEvent(element, event);
  return event.defaultPrevented;
}

function mockViewport(mobile: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: mobile && query.includes('47.99rem'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

const items = [
  { id: '1', readingDate: '2026-12-19', timeSlot: 'morning_fasting', glucoseMgDl: 112 },
  { id: '2', readingDate: '2026-12-19', timeSlot: 'after_lunch', glucoseMgDl: 140 },
];

function handler(call: MockCall): MockResponse {
  if (call.url === '/api/auth/me') return sessionResponse();
  if (call.url.startsWith('/api/readings') && call.method === 'GET') {
    return { body: { items, page: 1, pageSize: 20, totalItems: 2, totalPages: 1 } };
  }
  return { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } };
}

describe('mobile reading history', () => {
  it('uses a contextual action menu and opens delete confirmation from it', async () => {
    mockViewport(true);
    installFetch(handler);
    render(<App />);

    const trigger = await screen.findByRole('button', {
      name: 'Actions for Morning (fasting) reading on 19 Dec 2026',
    });
    expect(screen.getAllByRole('region', { name: '19 Dec 2026' })).toHaveLength(1);
    expect(document.querySelector('.readings-mobile-list .mobile-reading-icon svg')).toBeTruthy();

    fireEvent.click(trigger);
    const menu = await screen.findByRole('menu', {
      name: 'Actions for Morning (fasting) reading on 19 Dec 2026',
    });
    expect(
      within(menu).getByRole('menuitem', {
        name: 'Edit Morning (fasting) reading on 19 Dec 2026',
      }),
    ).toBeTruthy();
    const remove = within(menu).getByRole('menuitem', {
      name: 'Delete Morning (fasting) reading on 19 Dec 2026',
    });
    expect(remove.className).toContain('reading-actions-item-danger');

    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.click(remove);

    const dialog = await screen.findByRole('dialog', { name: 'Delete this reading?' });
    expect(within(dialog).getByText(/19 Dec 2026, Morning \(fasting\), 112 mg\/dL/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Delete this reading?' })).toBeNull(),
    );
    expect(document.activeElement).toBe(trigger);
  });

  it('opens editing from the mobile action menu and keeps the return location', async () => {
    mockViewport(true);
    installFetch(handler);
    render(<App />);

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Actions for After lunch reading on 19 Dec 2026',
      }),
    );
    fireEvent.click(
      await screen.findByRole('menuitem', {
        name: 'Edit After lunch reading on 19 Dec 2026',
      }),
    );

    await waitFor(() => expect(window.location.pathname).toBe('/readings/2/edit'));
    expect(window.location.search).toContain('return=%2Freadings');
  });

  it('collapses mobile filters and keeps applied filters visible', async () => {
    mockViewport(true);
    installFetch(handler);
    setPath('/readings?from=2026-12-16&timeSlot=after_dinner');
    render(<App />);

    const toggle = await screen.findByRole('button', { name: /^Filters\s*2/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('From 16 Dec 2026 · After dinner')).toBeTruthy();
    expect(screen.getByLabelText('From').closest('form')?.hasAttribute('hidden')).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByLabelText('From').closest('form')?.hasAttribute('hidden')).toBe(false);
    expect(screen.getByRole('button', { name: 'Apply filters' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
    expect((screen.getByLabelText('From') as HTMLInputElement).value).toBe('2026-12-16');
  });

  it('closes the action menu with Escape, Tab and an outside interaction, restoring focus', async () => {
    mockViewport(true);
    installFetch(handler);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<App />);
    const trigger = await screen.findByRole('button', {
      name: 'Actions for Morning (fasting) reading on 19 Dec 2026',
    });

    fireEvent.click(trigger);
    const menu = await screen.findByRole('menu');
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(menu).getByRole('menuitem', {
          name: 'Edit Morning (fasting) reading on 19 Dec 2026',
        }),
      ),
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    const reopened = await screen.findByRole('menu');
    expect(dispatchTab(within(reopened).getAllByRole('menuitem')[0] as HTMLElement)).toBe(false);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    const shiftMenu = await screen.findByRole('menu');
    expect(dispatchTab(within(shiftMenu).getAllByRole('menuitem')[0] as HTMLElement, true)).toBe(
      false,
    );
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    await screen.findByRole('menu');
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(errors).not.toHaveBeenCalled();
  });

  it('does not reopen a menu after the layout unmounts it and returns to mobile', async () => {
    let mobile = true;
    const listeners = new Set<() => void>();
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        get matches() {
          return mobile && query.includes('47.99rem');
        },
        media: query,
        onchange: null,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    installFetch(handler);
    render(<App />);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Actions for Morning (fasting) reading on 19 Dec 2026',
      }),
    );
    await screen.findByRole('menu');

    mobile = false;
    listeners.forEach((listener) => listener());
    window.dispatchEvent(new Event('resize'));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

    mobile = true;
    listeners.forEach((listener) => listener());
    window.dispatchEvent(new Event('resize'));
    const trigger = await screen.findByRole('button', {
      name: 'Actions for Morning (fasting) reading on 19 Dec 2026',
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('keeps desktop filters visible and desktop row actions inline', async () => {
    mockViewport(false);
    installFetch(handler);
    render(<App />);

    expect(
      (
        await screen.findAllByRole('link', {
          name: 'Edit Morning (fasting) reading on 19 Dec 2026',
        })
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Filters/ })).toBeNull();
    expect(screen.getByLabelText('From').closest('form')?.hasAttribute('hidden')).toBe(false);
    expect(
      screen.queryByRole('button', {
        name: 'Actions for Morning (fasting) reading on 19 Dec 2026',
      }),
    ).toBeNull();
    const table = document.querySelector('.readings-table');
    expect(
      within(table as HTMLElement).getByRole('button', {
        name: 'Delete Morning (fasting) reading on 19 Dec 2026',
      }),
    ).toBeTruthy();
  });
});
