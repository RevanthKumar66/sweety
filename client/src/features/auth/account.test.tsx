import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import {
  emptyDaily,
  errorResponse,
  installFetch,
  sessionResponse,
  setPath,
  type MockCall,
  type MockResponse,
} from '../../test/mockApi';

beforeEach(() => setPath('/'));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function handler(overrides: (call: MockCall) => MockResponse | undefined = () => undefined) {
  return async (call: MockCall): Promise<MockResponse> => {
    const override = overrides(call);
    if (override) return override;
    if (call.url === '/api/auth/me') return sessionResponse();
    if (call.url.startsWith('/api/reports/daily')) return { body: emptyDaily };
    if (call.url === '/api/auth/csrf') return { body: { csrfToken: 'anonymous-csrf' } };
    return errorResponse(404, 'NOT_FOUND', 'The requested resource was not found.');
  };
}

describe('account menu and password change', () => {
  it('shows the signed-in name and email in the account menu', async () => {
    installFetch(handler());
    render(<App />);
    const trigger = await screen.findByRole('button', { name: 'Account menu for Demo Patient' });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Account' });
    expect(dialog.textContent).toContain('Demo Patient');
    expect(dialog.textContent).toContain('demo@example.com');
    expect(screen.getByRole('button', { name: 'Change password' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Account' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes the account menu after an outside interaction', async () => {
    installFetch(handler());
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Account menu for Demo Patient' }));
    expect(screen.getByRole('dialog', { name: 'Account' })).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog', { name: 'Account' })).toBeNull();
  });

  it('validates password confirmation before sending a request', async () => {
    const { calls } = installFetch(handler());
    setPath('/account/password?return=%2F');
    render(<App />);

    fireEvent.change(await screen.findByLabelText('Current password'), {
      target: { value: 'correct horse' },
    });
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'new battery staple' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'different password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('New passwords do not match.')).toBeTruthy();
    expect(calls.some((call) => call.url === '/api/auth/password')).toBe(false);
  });

  it('shows the server error for an incorrect current password', async () => {
    installFetch(
      handler((call) => {
        if (call.url === '/api/auth/password') {
          return errorResponse(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect.', {
            currentPassword: 'Current password is incorrect.',
          });
        }
        return undefined;
      }),
    );
    setPath('/account/password');
    render(<App />);

    fireEvent.change(await screen.findByLabelText('Current password'), {
      target: { value: 'wrong password' },
    });
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'new battery staple' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'new battery staple' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('Current password is incorrect.')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('New password').value).toBe(
      'new battery staple',
    );
  });

  it('returns to sign in with a success message after the server confirms the change', async () => {
    const { calls } = installFetch(
      handler((call) => {
        if (call.url === '/api/auth/password') return { status: 204 };
        return undefined;
      }),
    );
    setPath('/account/password');
    render(<App />);

    fireEvent.change(await screen.findByLabelText('Current password'), {
      target: { value: 'correct horse' },
    });
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'new battery staple' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'new battery staple' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(screen.getByText('Password changed. Sign in with your new password.')).toBeTruthy();
    const change = calls.find((call) => call.url === '/api/auth/password');
    expect(change?.method).toBe('POST');
    expect(change?.headers.get('X-CSRF-Token')).toBe('session-csrf');
    expect(change?.body).toEqual({
      currentPassword: 'correct horse',
      newPassword: 'new battery staple',
    });
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
  });
});
