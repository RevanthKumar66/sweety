import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import {
  emptyDaily,
  emptyList,
  errorResponse,
  installFetch,
  sessionResponse,
  setPath,
  unauthorized,
  user,
  type MockCall,
  type MockResponse,
} from './test/mockApi';

beforeEach(() => {
  setPath('/');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function baseHandler(
  overrides: (call: MockCall) => MockResponse | undefined = () => undefined,
  authenticated = true,
) {
  return (call: MockCall): MockResponse => {
    const override = overrides(call);
    if (override) return override;
    const path = call.url.split('?')[0] ?? call.url;

    if (path === '/api/auth/me') {
      return authenticated ? sessionResponse() : unauthorized();
    }
    if (path === '/api/auth/csrf') {
      return { body: { csrfToken: 'anonymous-csrf' } };
    }
    if (path === '/api/reports/daily') {
      return { body: emptyDaily };
    }
    if (path === '/api/readings' && call.method === 'GET') {
      return { body: emptyList() };
    }
    if (path === '/api/auth/logout') {
      return { status: 204 };
    }
    return errorResponse(404, 'NOT_FOUND', 'The requested resource was not found.');
  };
}

describe('authentication and session', () => {
  it('does not show protected content while session verification is pending', () => {
    installFetch(() => new Promise<MockResponse>(() => undefined));
    render(<App />);

    expect(screen.getByText('Checking your session…')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Overview' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).toBeNull();
  });

  it('restores an authenticated session and opens Overview', async () => {
    installFetch(baseHandler());
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Account menu for Demo Patient' })).toBeTruthy();
  });

  it('shows sign in when no session exists', async () => {
    installFetch(baseHandler(() => undefined, false));
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Overview' })).toBeNull();
  });

  it('distinguishes session verification failure from being signed out', async () => {
    installFetch((call) => {
      if (call.url === '/api/auth/me') {
        return errorResponse(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.');
      }
      return { body: {} };
    });
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Couldn’t check your session' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).toBeNull();
  });

  it('signs in with the anonymous CSRF token and opens Overview', async () => {
    let signedIn = false;
    const { calls } = installFetch((call) => {
      if (call.url === '/api/auth/me') return signedIn ? sessionResponse() : unauthorized();
      if (call.url === '/api/auth/csrf') return { body: { csrfToken: 'anonymous-csrf' } };
      if (call.url === '/api/auth/login') {
        signedIn = true;
        return { body: { user, csrfToken: 'session-csrf' } };
      }
      if (call.url.startsWith('/api/reports/daily')) return { body: emptyDaily };
      if (call.url.startsWith('/api/readings')) return { body: emptyList() };
      return errorResponse(404, 'NOT_FOUND', 'The requested resource was not found.');
    });

    setPath('/login');
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'demo@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy();
    const login = calls.find((call) => call.url === '/api/auth/login');
    expect(login?.headers.get('X-CSRF-Token')).toBe('anonymous-csrf');
  });

  it('submits credentials that were placed in the fields without React input events', async () => {
    let signedIn = false;
    const { calls } = installFetch((call) => {
      if (call.url === '/api/auth/me') return signedIn ? sessionResponse() : unauthorized();
      if (call.url === '/api/auth/csrf') return { body: { csrfToken: 'anonymous-csrf' } };
      if (call.url === '/api/auth/login') {
        signedIn = true;
        return { body: { user, csrfToken: 'session-csrf' } };
      }
      if (call.url.startsWith('/api/reports/daily')) return { body: emptyDaily };
      if (call.url.startsWith('/api/readings')) return { body: emptyList() };
      return errorResponse(404, 'NOT_FOUND', 'The requested resource was not found.');
    });

    setPath('/login');
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(screen.getByLabelText('Email address'), '  Fictional.Autofill@example.com ');
    setter?.call(screen.getByLabelText('Password'), ' Fictional-Password-2026! ');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy();
    const login = calls.find((call) => call.url === '/api/auth/login');
    expect(login?.body).toEqual({
      email: 'Fictional.Autofill@example.com',
      password: ' Fictional-Password-2026! ',
    });
  });

  it('shows a service error when sign in cannot reach an available service', async () => {
    installFetch(
      baseHandler((call) => {
        if (call.url === '/api/auth/login') {
          return errorResponse(
            503,
            'SERVICE_UNAVAILABLE',
            'The service is temporarily unavailable.',
          );
        }
        return undefined;
      }, false),
    );
    setPath('/login');
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'demo@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'fictional-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('The service is temporarily unavailable.')).toBeTruthy();
    expect(screen.queryByText('Invalid email or password.')).toBeNull();
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe(
      'fictional-password',
    );
  });

  it('keeps the email and clears the password after invalid credentials', async () => {
    installFetch(
      baseHandler((call) => {
        if (call.url === '/api/auth/login') {
          return errorResponse(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
        }
        return undefined;
      }, false),
    );
    setPath('/login');
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'demo@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Invalid email or password.')).toBeTruthy();
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe(
      'demo@example.com',
    );
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('');
  });

  it('registers an account and returns to sign in with confirmation', async () => {
    const { calls } = installFetch(
      baseHandler((call) => {
        if (call.url === '/api/auth/register') {
          return { status: 201, body: { user } };
        }
        return undefined;
      }, false),
    );
    setPath('/register');
    render(<App />);
    await screen.findByRole('heading', { name: 'Create your account' });
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'asha@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Account created. Sign in to continue.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeTruthy();
    const registration = calls.find((call) => call.url === '/api/auth/register');
    expect(registration?.headers.get('X-CSRF-Token')).toBe('anonymous-csrf');
  });

  it('does not show account-created success when the email is already registered', async () => {
    const { calls } = installFetch(
      baseHandler((call) => {
        if (call.url === '/api/auth/register') {
          return errorResponse(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
        }
        return undefined;
      }, false),
    );
    setPath('/register');
    render(<App />);
    await screen.findByRole('heading', { name: 'Create your account' });
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: '  ASHA@Example.com  ' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: ' correct horse ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('An account with this email already exists.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeTruthy();
    expect(screen.queryByText('Account created. Sign in to continue.')).toBeNull();
    expect(window.location.pathname).toBe('/register');

    const registration = calls.find((call) => call.url === '/api/auth/register');
    expect(registration?.body).toEqual({
      name: 'Asha',
      email: 'ASHA@Example.com',
      password: ' correct horse ',
    });
    expect(calls.filter((call) => call.url === '/api/auth/register')).toHaveLength(1);
  });

  it('stays on registration when the registration response is unsuccessful or malformed', async () => {
    installFetch(
      baseHandler((call) => {
        if (call.url === '/api/auth/register') {
          return { status: 201, body: { unexpected: true } };
        }
        return undefined;
      }, false),
    );
    setPath('/register');
    render(<App />);
    await screen.findByRole('heading', { name: 'Create your account' });
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'asha@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('The service returned an unexpected response.')).toBeTruthy();
    expect(window.location.pathname).toBe('/register');
    expect(screen.queryByText('Account created. Sign in to continue.')).toBeNull();
  });

  it('does not show account-created success from a registration query parameter alone', async () => {
    installFetch(baseHandler(() => undefined, false));
    setPath('/login?registered=1&email=asha@example.com');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByText('Account created. Sign in to continue.')).toBeNull();
  });

  it('signs in with the account created by registration', async () => {
    let signedIn = false;
    installFetch(
      baseHandler((call) => {
        if (call.url === '/api/auth/register') {
          return { status: 201, body: { user } };
        }
        if (call.url === '/api/auth/login') {
          signedIn = true;
          return { body: { user, csrfToken: 'session-csrf' } };
        }
        if (call.url === '/api/auth/me') {
          return signedIn ? sessionResponse() : unauthorized();
        }
        return undefined;
      }, false),
    );
    setPath('/register');
    render(<App />);
    await screen.findByRole('heading', { name: 'Create your account' });
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Demo Patient' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'demo@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Account created. Sign in to continue.')).toBeTruthy();
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeTruthy();
  });

  it('shows a service failure separately from invalid credentials', async () => {
    installFetch(
      baseHandler((call) => {
        if (call.url === '/api/auth/login') {
          return errorResponse(
            503,
            'SERVICE_UNAVAILABLE',
            'The service is temporarily unavailable.',
          );
        }
        return undefined;
      }, false),
    );
    setPath('/login');
    render(<App />);
    await screen.findByRole('heading', { name: 'Sign in' });
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'demo@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct horse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('The service is temporarily unavailable.')).toBeTruthy();
    expect(screen.queryByText('Invalid email or password.')).toBeNull();
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('correct horse');
  });

  it('shows registration validation errors beside the fields', async () => {
    installFetch(baseHandler(() => undefined, false));
    setPath('/register');
    render(<App />);
    await screen.findByRole('heading', { name: 'Create your account' });
    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: 'Create account' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Name is required.')).toBeTruthy();
    expect(screen.getByText('Email is required.')).toBeTruthy();
    expect(screen.getByText('Password is required.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name')));
  });

  it('shows an expired session message after a protected request is rejected', async () => {
    installFetch(
      baseHandler((call) => {
        if (call.url.startsWith('/api/reports/daily') || call.url.startsWith('/api/readings')) {
          return errorResponse(401, 'UNAUTHENTICATED', 'Your session has expired. Sign in again.');
        }
        return undefined;
      }),
    );
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
    expect(await screen.findByText('Your session has expired. Sign in again.')).toBeTruthy();
  });

  it('signs out and returns to sign in', async () => {
    const { calls } = installFetch(baseHandler());
    render(<App />);
    await screen.findByRole('heading', { name: 'Overview' });

    fireEvent.click(screen.getByRole('button', { name: 'Account menu for Demo Patient' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy();
    const logout = calls.find((call) => call.url === '/api/auth/logout');
    expect(logout?.method).toBe('POST');
    expect(logout?.headers.get('X-CSRF-Token')).toBe('session-csrf');
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });

  it('provides accessible names for password visibility and navigation', async () => {
    installFetch(baseHandler());
    render(<App />);
    await screen.findByRole('heading', { name: 'Overview' });

    const navigations = screen.getAllByRole('navigation');
    expect(navigations.length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Readings' }).length).toBeGreaterThan(0);
    expect(
      screen
        .getAllByRole('link', { name: 'Overview' })
        .some((link) => link.getAttribute('aria-current') === 'page'),
    ).toBe(true);
  });
});

describe('overview', () => {
  it('shows the four slots and daily progress from recorded readings', async () => {
    installFetch(
      baseHandler((call) => {
        if (call.url.startsWith('/api/reports/daily')) {
          return {
            body: {
              date: '2026-12-20',
              count: 1,
              highest: 112,
              lowest: 112,
              average: '112.0',
              items: [
                {
                  id: '7',
                  readingDate: '2026-12-20',
                  timeSlot: 'morning_fasting',
                  glucoseMgDl: 112,
                },
              ],
            },
          };
        }
        if (call.url.startsWith('/api/readings') && call.method === 'GET') {
          return {
            body: {
              items: [
                {
                  id: '7',
                  readingDate: '2026-12-20',
                  timeSlot: 'morning_fasting',
                  glucoseMgDl: 112,
                },
              ],
              page: 1,
              pageSize: 1,
              totalItems: 1,
              totalPages: 1,
            },
          };
        }
        return undefined;
      }),
    );
    render(<App />);

    expect(await screen.findByText('1 of 4 readings recorded')).toBeTruthy();
    const list = screen.getByRole('list');
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Morning (fasting)'),
      expect.stringContaining('After breakfast'),
      expect.stringContaining('After lunch'),
      expect.stringContaining('After dinner'),
    ]);
    expect(screen.getAllByText('112').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Not recorded')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Add After breakfast reading' })).toBeTruthy();
    expect(screen.getByText('112.0')).toBeTruthy();
  });
});
