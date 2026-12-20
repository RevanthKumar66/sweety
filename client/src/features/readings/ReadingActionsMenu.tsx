import { useId, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AnchoredPopover } from '../../components/AnchoredPopover';
import { MoreIcon, PencilIcon, TrashIcon } from '../../components/icons';
import { formatDisplayDate } from '../../lib/dates';
import { navigate } from '../../lib/navigation';
import { SLOT_LABELS, type Reading } from '../../lib/types';
import { editReadingHref } from './readingLinks';

interface ReadingActionsMenuProps {
  reading: Reading;
  returnTo: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: (reading: Reading) => void;
}

export function ReadingActionsMenu({
  reading,
  returnTo,
  open,
  onOpenChange,
  onDelete,
}: ReadingActionsMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const description = `${SLOT_LABELS[reading.timeSlot]} reading on ${formatDisplayDate(reading.readingDate)}`;
  const editHref = editReadingHref(reading.id, returnTo);

  function close(focusTrigger: boolean) {
    onOpenChange(false);
    if (focusTrigger) triggerRef.current?.focus();
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      // Close the menu and let the browser continue Tab or Shift+Tab from the trigger.
      triggerRef.current?.focus();
      onOpenChange(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = [...(panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    if (items.length === 0) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next = 0;
    if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length;
    if (event.key === 'ArrowUp') next = index <= 0 ? items.length - 1 : index - 1;
    if (event.key === 'End') next = items.length - 1;
    items[next]?.focus();
  }

  return (
    <div className="reading-actions-menu">
      <button
        ref={triggerRef}
        type="button"
        className={open ? 'reading-actions-trigger is-open' : 'reading-actions-trigger'}
        aria-label={`Actions for ${description}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => onOpenChange(!open)}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            onOpenChange(true);
          }
        }}
      >
        <MoreIcon size={20} />
      </button>
      <AnchoredPopover
        open={open}
        anchorRef={triggerRef}
        panelRef={panelRef}
        id={menuId}
        className="reading-actions-popover"
        width={176}
        estimatedHeight={100}
        align="end"
        role="menu"
        label={`Actions for ${description}`}
        onDismiss={(focus) => close(focus)}
        onKeyDown={onKeyDown}
        initialFocus='[role="menuitem"]'
      >
        <a
          role="menuitem"
          className="reading-actions-item"
          href={editHref}
          aria-label={`Edit ${description}`}
          tabIndex={-1}
          onClick={(event) => {
            event.preventDefault();
            onOpenChange(false);
            navigate(editHref);
          }}
        >
          <PencilIcon size={16} />
          <span>Edit</span>
        </a>
        <button
          type="button"
          role="menuitem"
          className="reading-actions-item reading-actions-item-danger"
          aria-label={`Delete ${description}`}
          tabIndex={-1}
          onClick={() => {
            onOpenChange(false);
            triggerRef.current?.focus();
            onDelete(reading);
          }}
        >
          <TrashIcon size={16} />
          <span>Delete</span>
        </button>
      </AnchoredPopover>
    </div>
  );
}
