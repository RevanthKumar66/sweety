import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { computeAnchoredPosition, type AnchoredPosition } from './anchoredPosition';

interface AnchoredPopoverProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  id: string;
  className: string;
  width: number;
  estimatedHeight: number;
  align?: 'start' | 'end';
  role: 'dialog' | 'menu';
  label: string;
  onDismiss: (restoreFocus: boolean) => void;
  onKeyDown?: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode;
  panelRef: RefObject<HTMLDivElement | null>;
  /** Selector for the element that receives focus once the popover is visible. */
  initialFocus?: string;
}

export function AnchoredPopover({
  open,
  anchorRef,
  id,
  className,
  width,
  estimatedHeight,
  align = 'end',
  role,
  label,
  onDismiss,
  onKeyDown,
  children,
  panelRef,
  initialFocus,
}: AnchoredPopoverProps) {
  const [position, setPosition] = useState<AnchoredPosition | null>(null);
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const panel = panelRef.current;
      const measured = panel ? panel.scrollHeight + 2 : 0;
      setPosition(
        computeAnchoredPosition(anchor.getBoundingClientRect(), {
          width,
          align,
          estimatedHeight: Math.max(estimatedHeight, measured),
        }),
      );
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef, panelRef, width, align, estimatedHeight]);

  const positioned = position !== null;
  const focusedForOpen = useRef(false);

  useEffect(() => {
    if (!open) {
      focusedForOpen.current = false;
      return;
    }
    if (!positioned) return;
    const panel = panelRef.current;
    if (!panel) return;
    if (typeof panel.showPopover === 'function' && !panel.matches(':popover-open')) {
      panel.showPopover();
    }
    if (initialFocus && !focusedForOpen.current) {
      focusedForOpen.current = true;
      panel.querySelector<HTMLElement>(initialFocus)?.focus();
    }
  }, [open, positioned, panelRef, initialFocus]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      dismissRef.current(false);
    };
    const onKeyDownDocument = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismissRef.current(true);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDownDocument);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDownDocument);
    };
  }, [open, anchorRef, panelRef]);

  if (!open) return null;

  const style: CSSProperties = position
    ? {
        left: position.left,
        top: position.top,
        width: position.width,
        maxHeight: position.maxHeight,
        visibility: 'visible',
      }
    : { left: 0, top: 0, width, visibility: 'hidden' };

  return createPortal(
    <div
      ref={panelRef}
      id={id}
      className={`anchored-popover ${className}`}
      role={role}
      aria-label={label}
      popover="manual"
      data-placement={position?.placement}
      style={style}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body,
  );
}
