import { useEffect, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  labelledBy: string;
  describedBy?: string;
  onRequestClose: () => void;
  className?: string;
  children: ReactNode;
  modal?: boolean;
}

export function Dialog({
  open,
  labelledBy,
  describedBy,
  onRequestClose,
  className,
  children,
  modal = true,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const openedAsModal = useRef<boolean | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (open && dialog.open && openedAsModal.current !== modal) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
    if (open && !dialog.open) {
      restoreFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (modal && typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else if (!modal && typeof dialog.show === 'function') {
        dialog.show();
      } else {
        dialog.setAttribute('open', '');
      }
      openedAsModal.current = modal;
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
      const target = restoreFocus.current;
      if (target && document.contains(target)) {
        target.focus();
      }
    }
  }, [open, modal]);

  useEffect(() => {
    return () => {
      const target = restoreFocus.current;
      if (target && document.contains(target)) {
        target.focus();
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const dialog = ref.current;
      if (!dialog?.open) return;
      const openDialogs = [...document.querySelectorAll('dialog[open]')];
      if (openDialogs.at(-1) !== dialog) return;
      event.preventDefault();
      onRequestClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onRequestClose]);

  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault();
        onRequestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && modal) {
          const rect = event.currentTarget.getBoundingClientRect();
          const inside =
            event.clientX >= rect.left &&
            event.clientX <= rect.right &&
            event.clientY >= rect.top &&
            event.clientY <= rect.bottom;
          if (!inside) {
            onRequestClose();
          }
        }
      }}
    >
      {children}
    </dialog>
  );
}
