import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  ApiError,
  createReading,
  listReadings,
  updateReading,
  userMessage,
  isAbortError,
  getReading,
} from '../../lib/api';
import { isCalendarDate, kolkataToday } from '../../lib/dates';
import {
  navigate,
  safeReturnPath,
  syncLocationFromBrowser,
  useLocation,
} from '../../lib/navigation';
import { isTimeSlot, SLOT_LABELS, TIME_SLOTS, type Reading, type TimeSlot } from '../../lib/types';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { validateGlucose, validateReadingDate, MESSAGES } from '../../lib/validation';
import { AlertIcon, CloseIcon, SlotIcon } from '../../components/icons';
import { Dialog } from '../../components/Dialog';
import { ErrorState, Skeleton } from '../../components/states';
import { useDataRevision } from '../../app/dataRevisionContext';
import { useFeedback } from '../../app/feedbackContext';
import { editReadingHref } from './readingLinks';

interface ReadingFormProps {
  mode: 'create' | 'edit';
  readingId?: string;
}

type AvailabilityState =
  | { status: 'loading' }
  | { status: 'ready'; readings: Reading[] }
  | { status: 'error'; message: string };

export function ReadingForm({ mode, readingId }: ReadingFormProps) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const desktop = useMediaQuery('(min-width: 48rem)');
  const titleId = useId();
  const { refresh } = useDataRevision();
  const { announce } = useFeedback();
  const today = kolkataToday();
  const requestedDate = params.get('date');
  const requestedSlot = params.get('slot');
  const returnTo = safeReturnPath(params.get('return'), mode === 'edit' ? '/readings' : '/');

  const [date, setDate] = useState(
    requestedDate && isCalendarDate(requestedDate) ? requestedDate : today,
  );
  const [slot, setSlot] = useState<TimeSlot | ''>(
    requestedSlot && isTimeSlot(requestedSlot) ? requestedSlot : '',
  );
  const [glucose, setGlucose] = useState('');
  const [initial, setInitial] = useState({ date, slot, glucose: '' });
  const [loadedReading, setLoadedReading] = useState<Reading | null>(null);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>(
    mode === 'edit' ? 'loading' : 'ready',
  );
  const [loadError, setLoadError] = useState('Couldn’t load this reading. Try again.');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [availabilityResult, setAvailabilityResult] = useState<{
    key: string;
    state: AvailabilityState;
  } | null>(null);
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const savingRef = useRef(false);
  const leaveConfirmed = useRef(false);
  const dirtyRef = useRef(false);
  const formUrl = useRef(`${window.location.pathname}${window.location.search}`);

  useEffect(() => {
    const onNavigate = (event: NavigateEvent) => {
      if (!dirtyRef.current || leaveConfirmed.current || savingRef.current) return;
      if (event.navigationType !== 'traverse' || !event.cancelable) return;
      const destination = new URL(event.destination.url);
      if (destination.origin !== window.location.origin) return;
      const next = `${destination.pathname}${destination.search}`;
      if (next === formUrl.current) return;
      event.preventDefault();
      pendingNavigation.current = next;
      setDiscardOpen(true);
    };
    const onPopState = () => {
      if (!dirtyRef.current || leaveConfirmed.current || savingRef.current) {
        return;
      }
      const destination = `${window.location.pathname}${window.location.search}`;
      if (destination === formUrl.current) {
        return;
      }
      window.history.pushState(window.history.state, '', formUrl.current);
      syncLocationFromBrowser();
      pendingNavigation.current = destination;
      setDiscardOpen(true);
    };
    const onClick = (event: MouseEvent) => {
      if (!dirtyRef.current || leaveConfirmed.current || savingRef.current) return;
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.closest('.slot-option')) return;
      const destination = new URL(anchor.href, window.location.origin);
      if (destination.origin !== window.location.origin) return;
      const next = `${destination.pathname}${destination.search}`;
      if (next === formUrl.current) return;
      event.preventDefault();
      event.stopPropagation();
      pendingNavigation.current = next;
      setDiscardOpen(true);
    };

    // Capture phase runs before the location store updates and unmounts this form.
    window.addEventListener('popstate', onPopState, true);
    if ('navigation' in window) {
      window.navigation.addEventListener('navigate', onNavigate);
    }
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('popstate', onPopState, true);
      if ('navigation' in window) {
        window.navigation.removeEventListener('navigate', onNavigate);
      }
      document.removeEventListener('click', onClick, true);
    };
  }, []);
  const pendingNavigation = useRef<string | null>(null);

  const dirty = date !== initial.date || slot !== initial.slot || glucose !== initial.glucose;

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    if (mode !== 'edit' || !readingId) {
      return;
    }
    const controller = new AbortController();
    setLoadStatus('loading');
    getReading(readingId, controller.signal)
      .then((reading) => {
        setLoadedReading(reading);
        setDate(reading.readingDate);
        setSlot(reading.timeSlot);
        setGlucose(String(reading.glucoseMgDl));
        setInitial({
          date: reading.readingDate,
          slot: reading.timeSlot,
          glucose: String(reading.glucoseMgDl),
        });
        setLoadStatus('ready');
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 404) {
          setLoadStatus('missing');
          return;
        }
        setLoadError(userMessage(error, 'Couldn’t load this reading. Try again.'));
        setLoadStatus('error');
      });
    return () => controller.abort();
  }, [mode, readingId, loadAttempt]);

  const availabilityKey = `${date}|${availabilityAttempt}`;
  const availability: AvailabilityState =
    !isCalendarDate(date) || date > today
      ? { status: 'ready', readings: [] }
      : availabilityResult?.key === availabilityKey
        ? availabilityResult.state
        : { status: 'loading' };

  useEffect(() => {
    if (!isCalendarDate(date) || date > today) {
      return;
    }
    const controller = new AbortController();
    const key = availabilityKey;
    listReadings({ from: date, to: date, page: 1, pageSize: 4 }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setAvailabilityResult({ key, state: { status: 'ready', readings: result.items } });
        }
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) return;
        setAvailabilityResult({
          key,
          state: {
            status: 'error',
            message: userMessage(error, 'Couldn’t load slot availability. Try again.'),
          },
        });
      });
    return () => controller.abort();
  }, [date, today, availabilityAttempt, availabilityKey]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty && !leaveConfirmed.current && !savingRef.current) {
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const occupied = new Map<TimeSlot, Reading>();
  if (availability.status === 'ready') {
    for (const reading of availability.readings) {
      occupied.set(reading.timeSlot, reading);
    }
  }

  function isCurrentRecordSlot(candidate: TimeSlot): boolean {
    return (
      mode === 'edit' &&
      loadedReading !== null &&
      loadedReading.readingDate === date &&
      loadedReading.timeSlot === candidate
    );
  }

  function slotUnavailable(candidate: TimeSlot): boolean {
    if (availability.status !== 'ready') return true;
    if (isCurrentRecordSlot(candidate)) return false;
    return occupied.has(candidate);
  }

  const allRecorded =
    availability.status === 'ready' &&
    TIME_SLOTS.every((candidate) => occupied.has(candidate) && !isCurrentRecordSlot(candidate));

  function closeForm() {
    if (dirty && !leaveConfirmed.current) {
      setDiscardOpen(true);
      return;
    }
    navigate(returnTo);
  }

  function confirmDiscard() {
    leaveConfirmed.current = true;
    setDiscardOpen(false);
    const destination = pendingNavigation.current ?? returnTo;
    pendingNavigation.current = null;
    navigate(destination, { replace: destination !== returnTo });
  }

  function focusError() {
    requestAnimationFrame(() => {
      const form = formRef.current;
      if (!form) return;
      const invalid = form.querySelector<HTMLElement>('[aria-invalid="true"]');
      const alert = form.querySelector<HTMLElement>('[data-form-error]');
      (invalid ?? alert)?.focus();
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    if (mode === 'create' && allRecorded) return;

    const nextFields: Record<string, string> = {};
    const dateError = validateReadingDate(date, today);
    const glucoseError = validateGlucose(glucose);
    if (dateError) nextFields.readingDate = dateError;
    if (glucoseError) nextFields.glucoseMgDl = glucoseError;
    if (slot === '') {
      nextFields.timeSlot = MESSAGES.slotRequired;
    } else if (slotUnavailable(slot) && availability.status === 'ready') {
      nextFields.timeSlot = `A reading already exists for ${SLOT_LABELS[slot]} on this date.`;
    }
    setFields(nextFields);
    setFormError(null);
    if (Object.keys(nextFields).length > 0 || slot === '') {
      focusError();
      return;
    }
    if (availability.status === 'loading') {
      setFormError('Slot availability is still loading. Try again in a moment.');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    const input = {
      readingDate: date,
      timeSlot: slot,
      glucoseMgDl: Number(glucose.trim()),
    };

    try {
      if (mode === 'edit' && readingId) {
        await updateReading(readingId, input);
        announce('Changes saved.');
      } else {
        await createReading(input);
        announce('Reading saved.');
      }
      leaveConfirmed.current = true;
      refresh();
      navigate(returnTo, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (Object.keys(error.fields).length > 0) {
          setFields(error.fields);
        }
        if (error.code === 'DUPLICATE_SLOT') {
          setFields((current) => ({ ...current, timeSlot: error.message }));
          setAvailabilityAttempt((value) => value + 1);
        } else if (error.code === 'DAILY_LIMIT') {
          setFormError(error.message);
          setAvailabilityAttempt((value) => value + 1);
        } else if (error.status === 404) {
          setFormError('This reading is no longer available.');
        } else if (Object.keys(error.fields).length === 0) {
          setFormError(
            error.status >= 500 || error.code === 'SERVICE_UNAVAILABLE'
              ? 'Couldn’t save the reading. Your changes are still here.'
              : userMessage(error, 'Couldn’t save the reading. Your changes are still here.'),
          );
        }
      } else {
        setFormError('Couldn’t save the reading. Your changes are still here.');
      }
      focusError();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  useEffect(() => {
    if (loadStatus !== 'ready') return;
    const frame = requestAnimationFrame(() => {
      document.getElementById('reading-date')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [loadStatus]);

  const title = mode === 'edit' ? 'Edit reading' : 'Add reading';

  let body;
  if (loadStatus === 'loading') {
    body = <Skeleton rows={4} label="Loading reading" />;
  } else if (loadStatus === 'missing') {
    body = <ErrorState title="Reading not found" message="This reading is no longer available." />;
  } else if (loadStatus === 'error') {
    body = (
      <ErrorState
        title="Couldn’t load this reading"
        message={loadError}
        onRetry={() => setLoadAttempt((value) => value + 1)}
      />
    );
  } else {
    body = (
      <form ref={formRef} className="reading-form" onSubmit={onSubmit} noValidate>
        {formError ? (
          <p className="form-error" role="alert" tabIndex={-1} data-form-error>
            <AlertIcon size={16} />
            <span>{formError}</span>
          </p>
        ) : null}

        <div className="field">
          <label htmlFor="reading-date">Date</label>
          <input
            id="reading-date"
            type="date"
            autoFocus
            value={date}
            max={today}
            min="0100-01-01"
            aria-invalid={fields.readingDate ? true : undefined}
            aria-describedby={fields.readingDate ? 'reading-date-error' : undefined}
            onChange={(event) => {
              setDate(event.target.value);
              setFields((current) => {
                const next = { ...current };
                delete next.readingDate;
                delete next.timeSlot;
                return next;
              });
            }}
          />
          {fields.readingDate ? (
            <p className="field-error" id="reading-date-error">
              <AlertIcon size={16} />
              <span>{fields.readingDate}</span>
            </p>
          ) : null}
        </div>

        <fieldset
          className="slot-fieldset"
          aria-describedby={fields.timeSlot ? 'reading-slot-error' : 'slot-availability-status'}
        >
          <legend>Time slot</legend>
          {availability.status === 'loading' || availability.status === 'error' ? (
            <p id="slot-availability-status" className="supporting" aria-live="polite">
              {availability.status === 'loading'
                ? 'Checking which slots are available…'
                : availability.message}
            </p>
          ) : (
            <span id="slot-availability-status" className="visually-hidden">
              {allRecorded && mode === 'edit' ? 'All four slots are recorded for this date.' : ''}
            </span>
          )}
          {availability.status === 'error' ? (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setAvailabilityAttempt((value) => value + 1)}
            >
              Try again
            </button>
          ) : null}
          {mode === 'create' && allRecorded ? (
            <ul className="slot-options completed-slot-list" aria-label="Recorded time slots">
              {TIME_SLOTS.map((candidate) => {
                const existing = occupied.get(candidate);
                if (!existing) return null;
                return (
                  <li key={candidate} className="slot-option is-unavailable completed-slot">
                    <div className="slot-option-choice completed-slot-content">
                      <span className="slot-option-icon">
                        <SlotIcon slot={candidate} />
                      </span>
                      <span className="slot-option-label">{SLOT_LABELS[candidate]}</span>
                      <span className="slot-option-value">
                        <span className="numeric">{existing.glucoseMgDl}</span>
                        <span className="unit">{'\u00a0'}mg/dL</span>
                      </span>
                    </div>
                    <a
                      className="slot-edit-link"
                      href={editReadingHref(existing.id, returnTo)}
                      aria-label={`Edit ${SLOT_LABELS[candidate]} reading`}
                      onClick={(event) => {
                        event.preventDefault();
                        if (dirty) {
                          setDiscardOpen(true);
                          pendingNavigation.current = editReadingHref(existing.id, returnTo);
                          return;
                        }
                        leaveConfirmed.current = true;
                        navigate(editReadingHref(existing.id, returnTo), { replace: true });
                      }}
                    >
                      Edit
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="slot-options">
              {TIME_SLOTS.map((candidate) => {
                const existing = occupied.get(candidate);
                const current = isCurrentRecordSlot(candidate);
                const unavailable =
                  availability.status === 'ready' && Boolean(existing) && !current;
                const selected = slot === candidate;
                let status = '';
                if (current) status = 'Current reading';
                else if (unavailable) status = 'Already recorded';
                const disabled = availability.status !== 'ready' || unavailable;
                return (
                  <div
                    key={candidate}
                    className={[
                      'slot-option',
                      selected ? 'is-selected' : '',
                      unavailable ? 'is-unavailable' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <label className="slot-option-choice">
                      <input
                        type="radio"
                        name="timeSlot"
                        value={candidate}
                        checked={selected}
                        disabled={disabled}
                        aria-invalid={fields.timeSlot && selected ? true : undefined}
                        onChange={() => {
                          setSlot(candidate);
                          setFields((fieldsCurrent) => {
                            const next = { ...fieldsCurrent };
                            delete next.timeSlot;
                            return next;
                          });
                        }}
                      />
                      <span className="slot-option-icon">
                        <SlotIcon slot={candidate} />
                      </span>
                      <span className="slot-option-label">{SLOT_LABELS[candidate]}</span>
                      {status ? <span className="slot-option-status">{status}</span> : null}
                      {unavailable && existing ? (
                        <span className="slot-option-value">
                          <span className="numeric">{existing.glucoseMgDl}</span>
                          <span className="unit">{'\u00a0'}mg/dL</span>
                        </span>
                      ) : null}
                    </label>
                    {unavailable && existing ? (
                      <a
                        className="slot-edit-link"
                        href={editReadingHref(existing.id, returnTo)}
                        aria-label={`Edit ${SLOT_LABELS[candidate]} reading`}
                        onClick={(event) => {
                          event.preventDefault();
                          if (dirty) {
                            setDiscardOpen(true);
                            pendingNavigation.current = editReadingHref(existing.id, returnTo);
                            return;
                          }
                          leaveConfirmed.current = true;
                          navigate(editReadingHref(existing.id, returnTo), { replace: true });
                        }}
                      >
                        Edit
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
          {fields.timeSlot ? (
            <p className="field-error" id="reading-slot-error">
              <AlertIcon size={16} />
              <span>{fields.timeSlot}</span>
            </p>
          ) : null}
        </fieldset>

        {allRecorded && mode === 'create' ? (
          <p className="notice notice-info" role="status">
            All four slots are recorded for this date. Choose another date or edit a reading.
          </p>
        ) : null}

        {mode === 'create' && allRecorded ? null : (
          <div className="field">
            <label htmlFor="glucose-value">Glucose value</label>
            <div className="unit-control">
              <input
                id="glucose-value"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={glucose}
                aria-invalid={fields.glucoseMgDl ? true : undefined}
                aria-describedby={
                  fields.glucoseMgDl ? 'glucose-value-error glucose-unit' : 'glucose-unit'
                }
                onChange={(event) => {
                  setGlucose(event.target.value);
                  setFields((current) => {
                    if (!current.glucoseMgDl) return current;
                    const next = { ...current };
                    delete next.glucoseMgDl;
                    return next;
                  });
                }}
              />
              <span id="glucose-unit" className="unit-label">
                mg/dL
              </span>
            </div>
            {fields.glucoseMgDl ? (
              <p className="field-error" id="glucose-value-error">
                <AlertIcon size={16} />
                <span>{fields.glucoseMgDl}</span>
              </p>
            ) : null}
          </div>
        )}

        <div className="form-actions reading-form-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={closeForm}
            disabled={saving}
          >
            Cancel
          </button>
          {mode === 'create' && allRecorded ? null : (
            <button type="submit" className="button button-primary" disabled={saving}>
              {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Save reading'}
            </button>
          )}
        </div>
      </form>
    );
  }

  const content = (
    <div className="form-surface">
      <div className="form-heading">
        <h1 id={titleId}>{title}</h1>
        <button
          type="button"
          className="button button-tertiary dialog-close"
          aria-label="Close"
          onClick={closeForm}
          disabled={saving}
        >
          <CloseIcon size={18} />
        </button>
      </div>
      {body}
      {loadStatus === 'missing' || loadStatus === 'error' ? (
        <button
          type="button"
          className="button button-secondary"
          onClick={() => navigate(returnTo)}
        >
          Go back
        </button>
      ) : null}
    </div>
  );

  return (
    <>
      <Dialog
        open
        labelledBy={titleId}
        onRequestClose={closeForm}
        className={desktop ? 'reading-dialog' : 'reading-dialog reading-dialog-page'}
        modal={desktop}
      >
        {content}
      </Dialog>
      <Dialog
        open={discardOpen}
        labelledBy="discard-title"
        describedBy="discard-description"
        onRequestClose={() => {
          pendingNavigation.current = null;
          setDiscardOpen(false);
        }}
        className="confirm-dialog"
      >
        <h2 id="discard-title">Discard unsaved changes?</h2>
        <p id="discard-description">Your changes to this reading have not been saved.</p>
        <div className="form-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              pendingNavigation.current = null;
              setDiscardOpen(false);
            }}
          >
            Keep editing
          </button>
          <button type="button" className="button button-danger" onClick={confirmDiscard}>
            Discard changes
          </button>
        </div>
      </Dialog>
    </>
  );
}
