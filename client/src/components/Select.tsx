import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { computeAnchoredPosition, type AnchoredPosition } from './anchoredPosition';
import { CheckIcon, ChevronDownIcon } from './icons';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SelectProps<T extends string> {
  id: string;
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  className?: string;
}

type Position = AnchoredPosition;

export function Select<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  placeholder = 'Select',
  disabled = false,
  loading = false,
  error,
  className,
}: SelectProps<T>) {
  const listId = useId();
  const labelId = `${id}-label`;
  const [openState, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<Position | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [portalTarget, setPortalTarget] = useState<Element | null>(null);
  const typeahead = useRef({ text: '', at: 0 });
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const unavailable = disabled || loading;
  const open = openState && !unavailable;

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const desiredHeight = Math.min(options.length * 40 + 8, 280);
    const next = computeAnchoredPosition(trigger.getBoundingClientRect(), {
      width: 180,
      minWidth: 180,
      matchAnchorWidth: true,
      align: 'start',
      gap: 4,
      margin: 8,
      estimatedHeight: desiredHeight,
    });
    setPosition({ ...next, maxHeight: Math.max(80, Math.min(desiredHeight, next.maxHeight)) });
  }, [options.length]);

  function openList(index = selectedIndex >= 0 ? selectedIndex : 0) {
    if (unavailable) return;
    setActiveIndex(index);
    setPortalTarget(triggerRef.current?.closest('dialog') ?? document.body);
    place();
    setOpen(true);
  }

  function closeList(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    closeList();
  }

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const update = () => place();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (triggerRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const list = listRef.current;
    if (typeof list.showPopover === 'function' && !list.matches(':popover-open')) {
      list.showPopover();
    }
    const active = list.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    if (!active) return;
    if (active.offsetTop < list.scrollTop) {
      list.scrollTop = active.offsetTop;
    } else if (active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = active.offsetTop + active.offsetHeight - list.clientHeight;
    }
  }, [open, activeIndex]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (unavailable) return;
    const last = options.length - 1;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        openList(
          event.key === 'ArrowUp'
            ? selectedIndex >= 0
              ? selectedIndex
              : last
            : selectedIndex >= 0
              ? selectedIndex
              : 0,
        );
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeList();
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => Math.min(last, index + 1));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(last);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(activeIndex);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      const previous = now - typeahead.current.at < 600 ? typeahead.current.text : '';
      const text = `${previous}${event.key}`.toLowerCase();
      typeahead.current = { text, at: now };
      const start = text.length === 1 ? activeIndex + 1 : activeIndex;
      for (let offset = 0; offset < options.length; offset += 1) {
        const index = (start + offset) % options.length;
        if (options[index]?.label.toLowerCase().startsWith(text)) {
          setActiveIndex(index);
          break;
        }
      }
    }
  }

  const optionId = (index: number) => `${listId}-option-${index}`;

  return (
    <div className={className ? `field select-field ${className}` : 'field select-field'}>
      <label id={labelId} htmlFor={id}>
        {label}
      </label>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        className={open ? 'select-trigger is-open' : 'select-trigger'}
        aria-labelledby={`${labelId} ${id}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optionId(activeIndex) : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-busy={loading || undefined}
        disabled={unavailable}
        onClick={() => (open ? closeList(false) : openList())}
        onKeyDown={onKeyDown}
      >
        <span className="select-value">
          {selected?.icon ? <span className="select-icon">{selected.icon}</span> : null}
          <span className={selected ? undefined : 'select-placeholder'}>
            {loading ? 'Loading…' : (selected?.label ?? placeholder)}
          </span>
        </span>
        <ChevronDownIcon size={16} className="select-chevron" />
      </button>
      {error ? (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
      {open && position && portalTarget
        ? createPortal(
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-labelledby={labelId}
              popover="manual"
              className={`select-listbox is-${position.placement}`}
              style={{
                left: position.left,
                top: position.top,
                width: position.width,
                maxHeight: position.maxHeight,
              }}
              onMouseDown={(event) => event.preventDefault()}
            >
              {options.map((option, index) => {
                const isSelected = option.value === value;
                return (
                  <li
                    key={option.value}
                    id={optionId(index)}
                    data-index={index}
                    role="option"
                    aria-selected={isSelected}
                    className={[
                      'select-option',
                      index === activeIndex ? 'is-active' : '',
                      isSelected ? 'is-selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(index)}
                  >
                    {option.icon ? <span className="select-icon">{option.icon}</span> : null}
                    <span className="select-option-label">{option.label}</span>
                    {isSelected ? <CheckIcon size={16} className="select-check" /> : null}
                  </li>
                );
              })}
            </ul>,
            portalTarget,
          )
        : null}
    </div>
  );
}
