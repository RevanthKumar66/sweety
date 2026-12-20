import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { installFetch, setPath, unauthorized, user, type MockCall } from '../../test/mockApi';

beforeEach(() => {
  window.history.replaceState(null, '', '/login');
  setPath('/login');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function anonymous(overrides: (call: MockCall) => { status?: number; body?: unknown } | undefined) {
  return installFetch((call) => {
    const override = overrides(call);
    if (override) return override;
    if (call.url === '/api/auth/me') return unauthorized();
    if (call.url === '/api/auth/csrf') return { body: { csrfToken: 'anonymous-csrf' } };
    return { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found.' } } };
  });
}

describe('authentication refinement', () => {
  it('uses an integrated password visibility control and keeps the entered password', async () => {
    anonymous(() => undefined);
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    const password = screen.getByLabelText('Password') as HTMLInputElement;
    fireEvent.change(password, { target: { value: 'fictional password' } });
    expect(password.type).toBe('password');
    expect(password.autocomplete).toBe('current-password');

    const toggle = screen.getByRole('button', { name: 'Show password' });
    expect(toggle.textContent?.trim()).toBe('');
    expect(toggle.closest('.password-control')).toBe(password.closest('.password-control'));
    fireEvent.click(toggle);
    expect(password.type).toBe('text');
    expect(password.value).toBe('fictional password');
    const hide = screen.getByRole('button', { name: 'Hide password' });
    expect(hide.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(hide);
    expect(password.type).toBe('password');
    expect(screen.getByLabelText('Email address').getAttribute('autocomplete')).toBe('username');
    expect(document.querySelector('.auth-background')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('carries the email to registration without putting it in the URL', async () => {
    anonymous(() => undefined);
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'transfer@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'do-not-transfer' } });
    const link = screen.getByRole('link', { name: 'Create account' });
    expect(link.getAttribute('href')).toBe('/register');
    fireEvent.click(link);

    await screen.findByRole('heading', { name: 'Create your account' });
    expect(window.location.pathname).toBe('/register');
    expect(window.location.search).toBe('');
    expect(window.location.href).not.toContain('transfer');
    expect(window.location.href).not.toContain('do-not-transfer');
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe(
      'transfer@example.com',
    );
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
    expect(screen.getByLabelText('Password').getAttribute('autocomplete')).toBe('new-password');
    expect(screen.getByLabelText('Password').getAttribute('aria-describedby')).toContain(
      'password-hint',
    );
    expect(screen.getByText('Use 8 or more characters, up to 72 bytes.')).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(window.location.search).toBe('');
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe(
      'transfer@example.com',
    );
  });

  it('keeps the entered email when browser history returns to sign in', async () => {
    anonymous(() => undefined);
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'back.navigation@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'private-password' } });
    fireEvent.click(screen.getByRole('link', { name: 'Create account' }));
    await screen.findByRole('heading', { name: 'Create your account' });
    window.history.back();

    await screen.findByRole('heading', { name: 'Sign in' });
    await waitFor(() =>
      expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe(
        'back.navigation@example.com',
      ),
    );

    window.history.forward();
    await screen.findByRole('heading', { name: 'Create your account' });
    await waitFor(() =>
      expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe(
        'back.navigation@example.com',
      ),
    );
    window.history.back();
    await screen.findByRole('heading', { name: 'Sign in' });
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
    expect(window.location.href).not.toContain('navigation');
    expect(window.location.href).not.toContain('private-password');
    expect(Object.keys(localStorage)).toHaveLength(0);
    expect(Object.keys(sessionStorage)).toHaveLength(0);
  });

  it('removes a legacy email query parameter and keeps the email in the field', async () => {
    anonymous(() => undefined);
    setPath('/login?email=legacy%40example.com&next=%2Freadings');
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    await waitFor(() => expect(window.location.search).not.toContain('email'));
    expect(window.location.search).toContain('next=%2Freadings');
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe(
      'legacy@example.com',
    );
  });

  it('returns from successful registration with the email outside the URL', async () => {
    anonymous((call) => {
      if (call.url === '/api/auth/register') return { status: 201, body: { user } };
      return undefined;
    });
    setPath('/register');
    render(<App />);
    await screen.findByRole('heading', { name: 'Create your account' });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Fictional Person' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'registered@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fictional-pass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Account created. Sign in to continue.')).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
    expect(window.location.search).toBe('');
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe(
      'registered@example.com',
    );
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
  });

  it('shows password validation beside the registration password field', async () => {
    anonymous(() => undefined);
    setPath('/register');
    render(<App />);
    await screen.findByRole('heading', { name: 'Create your account' });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Fictional Person' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'short@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    const error = await screen.findByText('Password must be at least 8 characters.');
    expect(error.closest('.field')).toBe(screen.getByLabelText('Password').closest('.field'));
  });
});
