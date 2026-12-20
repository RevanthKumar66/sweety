import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { ApiError, userMessage } from '../../lib/api';
import {
  navigate,
  readAuthEmailFromHistory,
  replaceAuthEmailInHistory,
  safeReturnPath,
  useLocation,
} from '../../lib/navigation';
import { AuthBackground } from './AuthBackground';
import { validateEmail, validateName, validatePassword } from '../../lib/validation';
import { AlertIcon, BrandMark, EyeIcon, EyeOffIcon } from '../../components/icons';
import { useAuth } from './authContextValue';
import {
  clearRegistrationCompleted,
  markRegistrationCompleted,
  registrationWasCompleted,
} from './registrationNotice';

function PasswordField({
  id,
  label,
  value,
  autoComplete,
  error,
  hint,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  autoComplete: string;
  error?: string;
  hint?: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ');
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          placeholder="Enter your password"
          aria-describedby={describedBy || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
        </button>
      </div>
      {hint ? (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          <AlertIcon size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

function TextField({
  id,
  label,
  type,
  value,
  autoComplete,
  error,
  placeholder,
  inputRef,
  onChange,
}: {
  id: string;
  label: string;
  type: string;
  value: string;
  autoComplete: string;
  error?: string;
  placeholder?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        ref={inputRef}
        id={id}
        name={id}
        type={type}
        value={value}
        autoComplete={autoComplete}
        inputMode={type === 'email' ? 'email' : undefined}
        placeholder={placeholder}
        autoCapitalize={type === 'email' ? 'none' : undefined}
        spellCheck={type === 'email' ? false : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          <AlertIcon size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

function useAnonymousCsrf() {
  const { prepareAnonymousCsrf } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    attempt: number;
    ready: boolean;
    error: string | null;
  }>({ attempt: -1, ready: false, error: null });

  useEffect(() => {
    let cancelled = false;
    prepareAnonymousCsrf()
      .then(() => {
        if (!cancelled) {
          setResult({ attempt, ready: true, error: null });
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setResult({
            attempt,
            ready: false,
            error: userMessage(reason, 'The service is temporarily unavailable.'),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [prepareAnonymousCsrf, attempt]);

  const current = result.attempt === attempt;
  return {
    ready: current && result.ready,
    error: current ? result.error : null,
    retry: () => setAttempt((value) => value + 1),
  };
}

function initialAuthEmail(search: string): string {
  const legacy = new URLSearchParams(search).get('email');
  if (legacy) return legacy;
  return readAuthEmailFromHistory();
}

function keepAuthEmail(email: string): void {
  replaceAuthEmailInHistory(email);
}

function useRestoreAuthEmailOnHistory(setEmail: (email: string) => void): void {
  useEffect(() => {
    const onPopState = () => {
      if (!new URLSearchParams(window.location.search).has('email')) {
        setEmail(readAuthEmailFromHistory());
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [setEmail]);
}

function useRemoveEmailFromUrl(search: string, pathname: string): void {
  useEffect(() => {
    const params = new URLSearchParams(search);
    if (!params.has('email')) return;
    const email = params.get('email') ?? '';
    params.delete('email');
    const query = params.toString();
    const next = `${pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    const current: unknown = window.history.state;
    const state =
      current && typeof current === 'object' ? { ...(current as Record<string, unknown>) } : {};
    if (email) state.sweetyAuthEmail = email;
    window.history.replaceState(state, '', next);
  }, [search, pathname]);
}

function focusFirstInvalid(form: HTMLFormElement): void {
  const invalid = form.querySelector<HTMLElement>('[aria-invalid="true"]');
  invalid?.focus();
}

export function LoginPage() {
  const { login, notice, setNotice } = useAuth();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const csrf = useAnonymousCsrf();
  const [email, setEmail] = useState(() => initialAuthEmail(location.search));
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [showRegistered, setShowRegistered] = useState(() => registrationWasCompleted());

  useRemoveEmailFromUrl(location.search, location.pathname);

  useEffect(() => {
    clearRegistrationCompleted();
  }, []);

  useRestoreAuthEmailOnHistory(setEmail);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    setShowRegistered(false);
    const submitted = new FormData(event.currentTarget);
    const submittedEmail = String(submitted.get('email') ?? email);
    const submittedPassword = String(submitted.get('password') ?? password);
    if (submittedEmail !== email) setEmail(submittedEmail);
    if (submittedPassword !== password) setPassword(submittedPassword);
    const nextFields: Record<string, string> = {};
    const emailError = validateEmail(submittedEmail);
    const passwordError = validatePassword(submittedPassword, false);
    if (emailError) nextFields.email = emailError;
    if (passwordError) nextFields.password = passwordError;
    setFields(nextFields);
    setFormError(null);
    if (Object.keys(nextFields).length > 0) {
      requestAnimationFrame(() => {
        if (formRef.current) focusFirstInvalid(formRef.current);
      });
      return;
    }

    setPending(true);
    try {
      if (!csrf.ready) {
        await csrf.retry();
      }
      await login(submittedEmail.trim(), submittedPassword);
      replaceAuthEmailInHistory(undefined);
      const destination = safeReturnPath(params.get('next'), '/');
      navigate(destination, { replace: true });
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        setFields(error.fields);
      }
      if (error instanceof ApiError && error.code === 'INVALID_CREDENTIALS') {
        setPassword('');
        setFormError(error.message);
      } else {
        setFormError(userMessage(error, 'Couldn’t sign in. Try again.'));
      }
      requestAnimationFrame(() => {
        if (formRef.current) {
          const invalid = formRef.current.querySelector<HTMLElement>('[aria-invalid="true"]');
          const alert = formRef.current.querySelector<HTMLElement>('[data-form-error]');
          (invalid ?? alert)?.focus();
        }
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <AuthBackground />
      <section className="auth-panel" aria-labelledby="login-title">
        <div className="brand brand-auth">
          <BrandMark size={26} />
          <span className="wordmark">Sweety</span>
        </div>
        <h1 id="login-title">Sign in</h1>
        {showRegistered && !notice && !formError && !csrf.error ? (
          <p className="notice notice-success" role="status">
            Account created. Sign in to continue.
          </p>
        ) : null}
        {notice && !formError && !csrf.error ? (
          <p className="notice notice-info" role="status">
            {notice}
          </p>
        ) : null}
        {csrf.error ? (
          <div className="notice notice-error" role="alert">
            <p>{csrf.error}</p>
            <button type="button" className="button button-secondary" onClick={csrf.retry}>
              Try again
            </button>
          </div>
        ) : null}
        <form ref={formRef} onSubmit={onSubmit} noValidate>
          {formError ? (
            <p className="form-error" role="alert" tabIndex={-1} data-form-error>
              <AlertIcon size={16} />
              <span>{formError}</span>
            </p>
          ) : null}
          <TextField
            id="email"
            label="Email address"
            type="email"
            value={email}
            autoComplete="username"
            placeholder="you@example.com"
            error={fields.email}
            onChange={(value) => {
              setEmail(value);
              keepAuthEmail(value);
              setNotice(null);
            }}
          />
          <PasswordField
            id="password"
            label="Password"
            value={password}
            autoComplete="current-password"
            error={fields.password}
            onChange={setPassword}
          />
          <button
            className="button button-primary button-block"
            type="submit"
            disabled={pending || !csrf.ready}
          >
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="auth-switch">
          New to Sweety?{' '}
          <a
            href="/register"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              const entered = String(
                formRef.current ? (new FormData(formRef.current).get('email') ?? email) : email,
              ).trim();
              keepAuthEmail(entered);
              navigate('/register', { authEmail: entered });
            }}
          >
            Create account
          </a>
        </p>
      </section>
    </main>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const location = useLocation();
  const csrf = useAnonymousCsrf();
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => initialAuthEmail(location.search));
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useRemoveEmailFromUrl(location.search, location.pathname);
  useRestoreAuthEmailOnHistory(setEmail);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const submitted = new FormData(event.currentTarget);
    const submittedName = String(submitted.get('name') ?? name);
    const submittedEmail = String(submitted.get('email') ?? email);
    const submittedPassword = String(submitted.get('password') ?? password);
    if (submittedName !== name) setName(submittedName);
    if (submittedEmail !== email) setEmail(submittedEmail);
    if (submittedPassword !== password) setPassword(submittedPassword);
    const nextFields: Record<string, string> = {};
    const nameError = validateName(submittedName);
    const emailError = validateEmail(submittedEmail);
    const passwordError = validatePassword(submittedPassword, true);
    if (nameError) nextFields.name = nameError;
    if (emailError) nextFields.email = emailError;
    if (passwordError) nextFields.password = passwordError;
    setFields(nextFields);
    setFormError(null);
    if (Object.keys(nextFields).length > 0) {
      requestAnimationFrame(() => {
        if (formRef.current) focusFirstInvalid(formRef.current);
      });
      return;
    }

    setPending(true);
    try {
      await register(submittedName.trim(), submittedEmail.trim(), submittedPassword);
      markRegistrationCompleted();
      navigate('/login', { replace: true, authEmail: submittedEmail.trim() });
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        setFields(error.fields);
      }
      if (error instanceof ApiError && error.code === 'EMAIL_TAKEN') {
        setFields((current) => ({ ...current, email: error.message }));
      } else if (!(error instanceof ApiError && Object.keys(error.fields).length > 0)) {
        setFormError(userMessage(error, 'Couldn’t create your account. Try again.'));
      }
      requestAnimationFrame(() => {
        if (formRef.current) {
          const invalid = formRef.current.querySelector<HTMLElement>('[aria-invalid="true"]');
          const alert = formRef.current.querySelector<HTMLElement>('[data-form-error]');
          (invalid ?? alert)?.focus();
        }
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-page">
      <AuthBackground />
      <section className="auth-panel" aria-labelledby="register-title">
        <div className="brand brand-auth">
          <BrandMark size={26} />
          <span className="wordmark">Sweety</span>
        </div>
        <h1 id="register-title">Create your account</h1>
        {csrf.error ? (
          <div className="notice notice-error" role="alert">
            <p>{csrf.error}</p>
            <button type="button" className="button button-secondary" onClick={csrf.retry}>
              Try again
            </button>
          </div>
        ) : null}
        <form ref={formRef} onSubmit={onSubmit} noValidate>
          {formError ? (
            <p className="form-error" role="alert" tabIndex={-1} data-form-error>
              <AlertIcon size={16} />
              <span>{formError}</span>
            </p>
          ) : null}
          <TextField
            id="name"
            label="Name"
            type="text"
            value={name}
            autoComplete="name"
            error={fields.name}
            onChange={setName}
          />
          <TextField
            id="email"
            label="Email address"
            type="email"
            value={email}
            autoComplete="email"
            placeholder="you@example.com"
            error={fields.email}
            onChange={(value) => {
              setEmail(value);
              keepAuthEmail(value);
            }}
          />
          <PasswordField
            id="password"
            label="Password"
            value={password}
            autoComplete="new-password"
            hint="Use 8 or more characters, up to 72 bytes."
            error={fields.password}
            onChange={setPassword}
          />
          <button
            className="button button-primary button-block"
            type="submit"
            disabled={pending || !csrf.ready}
          >
            {pending ? 'Creating account…' : 'Create account'}
          </button>
        </form>
        <p className="auth-switch">
          Already have an account?{' '}
          <a
            href="/login"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              const entered = String(
                formRef.current ? (new FormData(formRef.current).get('email') ?? email) : email,
              ).trim();
              keepAuthEmail(entered);
              navigate('/login', { authEmail: entered });
            }}
          >
            Sign in
          </a>
        </p>
      </section>
    </main>
  );
}
