import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { AlertIcon, CloseIcon, EyeIcon, EyeOffIcon } from '../../components/icons';
import { Dialog } from '../../components/Dialog';
import { ApiError, changePassword, userMessage } from '../../lib/api';
import { navigate, safeReturnPath } from '../../lib/navigation';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { validatePassword } from '../../lib/validation';
import { useAuth } from './authContextValue';

function PasswordInput({
  id,
  label,
  value,
  autoComplete,
  error,
  disabled,
  inputRef,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  autoComplete: string;
  error?: string;
  disabled: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input
          ref={inputRef}
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
        </button>
      </div>
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          <AlertIcon size={16} />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

export function ChangePassword({ search }: { search: string }) {
  const desktop = useMediaQuery('(min-width: 48rem)');
  const titleId = useId();
  const { endSession } = useAuth();
  const returnTo = safeReturnPath(new URLSearchParams(search).get('return'), '/');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const firstInput = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => firstInput.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  function cancel() {
    if (pendingRef.current) return;
    navigate(returnTo, { replace: true });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;

    const submitted = new FormData(event.currentTarget);
    const submittedCurrent = String(submitted.get('current-password') ?? currentPassword);
    const submittedNew = String(submitted.get('new-password') ?? newPassword);
    const submittedConfirmation = String(submitted.get('confirm-password') ?? confirmation);
    if (submittedCurrent !== currentPassword) setCurrentPassword(submittedCurrent);
    if (submittedNew !== newPassword) setNewPassword(submittedNew);
    if (submittedConfirmation !== confirmation) setConfirmation(submittedConfirmation);

    const next: Record<string, string> = {};
    if (submittedCurrent === '') next.currentPassword = 'Current password is required.';
    const newError = validatePassword(submittedNew, true);
    if (newError) next.newPassword = newError.replace(/^Password/, 'New password');
    if (submittedConfirmation === '') next.confirmPassword = 'Confirm your new password.';
    else if (submittedConfirmation !== submittedNew) {
      next.confirmPassword = 'New passwords do not match.';
    }
    setFields(next);
    setFormError(null);
    if (Object.keys(next).length > 0) {
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }

    pendingRef.current = true;
    setPending(true);
    try {
      await changePassword({ currentPassword: submittedCurrent, newPassword: submittedNew });
      endSession('Password changed. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        endSession('Your session has expired. Sign in again.');
        navigate('/login', { replace: true });
        return;
      }
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        setFields(error.fields);
      } else {
        setFormError(userMessage(error, 'Couldn’t change your password. Try again.'));
      }
      requestAnimationFrame(() => {
        const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        const alert = formRef.current?.querySelector<HTMLElement>('[data-form-error]');
        (invalid ?? alert)?.focus();
      });
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <Dialog
      open
      labelledBy={titleId}
      onRequestClose={cancel}
      className={desktop ? 'password-dialog' : 'password-dialog password-dialog-page'}
      modal={desktop}
    >
      <div className="form-surface">
        <div className="form-heading">
          <h1 id={titleId}>Change password</h1>
          <button
            type="button"
            className="button button-tertiary dialog-close"
            aria-label="Close"
            onClick={cancel}
            disabled={pending}
          >
            <CloseIcon size={18} />
          </button>
        </div>
        <p className="supporting password-intro">
          After your password changes, you’ll sign in again. Other signed-in sessions will end.
        </p>
        <form ref={formRef} className="password-form" onSubmit={onSubmit} noValidate>
          {formError ? (
            <p className="form-error" role="alert" tabIndex={-1} data-form-error>
              <AlertIcon size={16} />
              <span>{formError}</span>
            </p>
          ) : null}
          <PasswordInput
            id="current-password"
            label="Current password"
            value={currentPassword}
            autoComplete="current-password"
            error={fields.currentPassword}
            disabled={pending}
            inputRef={firstInput}
            onChange={(value) => {
              setCurrentPassword(value);
              setFields((current) => ({ ...current, currentPassword: '' }));
            }}
          />
          <PasswordInput
            id="new-password"
            label="New password"
            value={newPassword}
            autoComplete="new-password"
            error={fields.newPassword}
            disabled={pending}
            onChange={(value) => {
              setNewPassword(value);
              setFields((current) => ({ ...current, newPassword: '' }));
            }}
          />
          <PasswordInput
            id="confirm-password"
            label="Confirm new password"
            value={confirmation}
            autoComplete="new-password"
            error={fields.confirmPassword}
            disabled={pending}
            onChange={(value) => {
              setConfirmation(value);
              setFields((current) => ({ ...current, confirmPassword: '' }));
            }}
          />
          <div className="form-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={cancel}
              disabled={pending}
            >
              Cancel
            </button>
            <button type="submit" className="button button-primary" disabled={pending}>
              {pending ? 'Changing password…' : 'Change password'}
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
