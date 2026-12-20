import { useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AnchoredPopover } from '../components/AnchoredPopover';
import { ChevronDownIcon, KeyIcon, LogoutIcon } from '../components/icons';
import { userMessage } from '../lib/api';
import { navigate } from '../lib/navigation';
import { useAuth } from '../features/auth/authContextValue';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = Array.from(parts[0] ?? '')[0] ?? '';
  const last = parts.length > 1 ? (Array.from(parts.at(-1) ?? '')[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
}

export function ProfileMenu({ onChangePassword }: { onChangePassword: () => void }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  async function onLogout() {
    if (signingOut) return;
    setSigningOut(true);
    setError(null);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (reason) {
      setError(userMessage(reason, 'Couldn’t sign out. Try again.'));
    } finally {
      setSigningOut(false);
    }
  }

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = [...(panelRef.current?.querySelectorAll<HTMLElement>('[data-menu-item]') ?? [])];
    if (items.length === 0) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next = 0;
    if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length;
    if (event.key === 'ArrowUp') next = index <= 0 ? items.length - 1 : index - 1;
    if (event.key === 'End') next = items.length - 1;
    items[next]?.focus();
  }

  if (!user) return null;

  return (
    <div className="profile-menu">
      <button
        ref={triggerRef}
        type="button"
        className={open ? 'profile-trigger is-open' : 'profile-trigger'}
        aria-label={`Account menu for ${user.name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (open) close(false);
          else {
            setError(null);
            setOpen(true);
          }
        }}
        onKeyDown={(event) => {
          if (!open && event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="profile-avatar" aria-hidden="true">
          {initials(user.name)}
        </span>
        <ChevronDownIcon size={14} className="profile-chevron" />
      </button>
      <AnchoredPopover
        open={open}
        anchorRef={triggerRef}
        panelRef={panelRef}
        id={panelId}
        className="profile-popover"
        width={272}
        estimatedHeight={160}
        align="end"
        role="dialog"
        label="Account"
        onDismiss={close}
        onKeyDown={onMenuKeyDown}
        initialFocus="[data-menu-item]"
      >
        <div className="profile-identity">
          <span className="profile-avatar profile-avatar-large" aria-hidden="true">
            {initials(user.name)}
          </span>
          <div className="profile-identity-text">
            <p className="profile-name" title={user.name}>
              {user.name}
            </p>
            <p className="profile-email" title={user.email}>
              {user.email.split(/(?<=[.@_-])/).map((part, index) => (
                <span key={`${index}-${part}`}>
                  {part}
                  <wbr />
                </span>
              ))}
            </p>
          </div>
        </div>
        <div className="profile-actions">
          <button
            type="button"
            className="profile-action"
            data-menu-item
            onClick={() => {
              setOpen(false);
              onChangePassword();
            }}
          >
            <KeyIcon size={17} />
            <span>Change password</span>
          </button>
          <button
            type="button"
            className="profile-action profile-action-danger"
            data-menu-item
            disabled={signingOut}
            onClick={() => void onLogout()}
          >
            <LogoutIcon size={17} />
            <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </div>
        {error ? (
          <p className="profile-error" role="alert">
            {error}
          </p>
        ) : null}
      </AnchoredPopover>
    </div>
  );
}
