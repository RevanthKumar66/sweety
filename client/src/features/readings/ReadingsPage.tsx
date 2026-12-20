import { useEffect, useId, useRef, useState } from 'react';
import { deleteReading, isAbortError, listReadings, userMessage } from '../../lib/api';
import { formatDisplayDate, isCalendarDate, kolkataToday } from '../../lib/dates';
import { navigate, useLocation } from '../../lib/navigation';
import {
  isTimeSlot,
  SLOT_LABELS,
  TIME_SLOTS,
  type Reading,
  type ReadingList,
  type TimeSlot,
} from '../../lib/types';
import { MESSAGES } from '../../lib/validation';
import { useDataRevision } from '../../app/dataRevisionContext';
import { useFeedback } from '../../app/feedbackContext';
import { Dialog } from '../../components/Dialog';
import {
  ChevronDownIcon,
  FilterIcon,
  PencilIcon,
  PlusIcon,
  SlotIcon,
  TrashIcon,
} from '../../components/icons';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { ReadingActionsMenu } from './ReadingActionsMenu';
import { Select } from '../../components/Select';
import { EmptyState, ErrorState, Skeleton } from '../../components/states';
import { addReadingHref, editReadingHref } from './readingLinks';

interface Filters {
  from: string;
  to: string;
  timeSlot: TimeSlot | '';
}

function readPage(value: string | null): number {
  if (!value || !/^[1-9][0-9]*$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) ? page : 1;
}

function buildQuery(filters: Filters, page: number): string {
  const params = new URLSearchParams();
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.timeSlot) params.set('timeSlot', filters.timeSlot);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/readings?${query}` : '/readings';
}

function pageItems(current: number, total: number): Array<number | 'gap'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result: Array<number | 'gap'> = [];
  sorted.forEach((page, index) => {
    const previous = sorted[index - 1];
    if (previous !== undefined && page - previous > 1) {
      result.push('gap');
    }
    result.push(page);
  });
  return result;
}

export function ReadingsPage({ searchOverride }: { searchOverride?: string } = {}) {
  const location = useLocation();
  const search = searchOverride ?? location.search;
  const params = new URLSearchParams(search);
  const urlFrom = params.get('from') ?? '';
  const urlTo = params.get('to') ?? '';
  const urlSlot = params.get('timeSlot');
  const filters: Filters = {
    from: urlFrom,
    to: urlTo,
    timeSlot: urlSlot && isTimeSlot(urlSlot) ? urlSlot : '',
  };
  const page = readPage(params.get('page'));
  const { revision, refresh } = useDataRevision();
  const { announce } = useFeedback();
  const today = kolkataToday();
  const deleteTitleId = useId();
  const deleteDescriptionId = useId();

  const [draftState, setDraftState] = useState<{ source: string; filters: Filters }>({
    source: search,
    filters,
  });
  const draft = draftState.source === search ? draftState.filters : filters;
  const setDraft = (update: Filters | ((current: Filters) => Filters)) => {
    setDraftState((current) => {
      const base = current.source === search ? current.filters : filters;
      return {
        source: search,
        filters: typeof update === 'function' ? update(base) : update,
      };
    });
  };
  const [filterError, setFilterError] = useState<string | null>(null);
  const [result, setResult] = useState<ReadingList | null>(null);
  const [resultKey, setResultKey] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorKey, setErrorKey] = useState('');
  const [error, setError] = useState('Couldn’t load your readings. Try again.');
  const [attempt, setAttempt] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<Reading | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletingRef = useRef(false);
  const requestKey = `${search}|${revision}|${attempt}`;
  const mobileLayout = useMediaQuery('(max-width: 47.99rem)');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);
  if (!mobileLayout && openActionsId !== null) {
    setOpenActionsId(null);
  }
  const filtersPanelId = useId();

  const invalidUrlRange =
    (urlFrom !== '' && !isCalendarDate(urlFrom)) ||
    (urlTo !== '' && !isCalendarDate(urlTo)) ||
    (urlFrom !== '' &&
      urlTo !== '' &&
      isCalendarDate(urlFrom) &&
      isCalendarDate(urlTo) &&
      urlFrom > urlTo) ||
    (urlSlot !== null && !isTimeSlot(urlSlot));

  useEffect(() => {
    if (invalidUrlRange) {
      return;
    }
    const controller = new AbortController();
    const key = requestKey;
    listReadings(
      {
        page,
        pageSize: 20,
        from: urlFrom || undefined,
        to: urlTo || undefined,
        timeSlot: urlSlot && isTimeSlot(urlSlot) ? urlSlot : undefined,
      },
      controller.signal,
    )
      .then((list) => {
        if (controller.signal.aborted) return;
        if (list.items.length === 0 && list.totalItems > 0 && list.page > list.totalPages) {
          navigate(
            buildQuery(
              {
                from: urlFrom,
                to: urlTo,
                timeSlot: urlSlot && isTimeSlot(urlSlot) ? urlSlot : '',
              },
              Math.max(1, list.totalPages),
            ),
            { replace: true },
          );
          return;
        }
        setResult(list);
        setResultKey(key);
        setStatus('ready');
      })
      .catch((reason: unknown) => {
        if (isAbortError(reason) || controller.signal.aborted) return;
        setError(userMessage(reason, 'Couldn’t load your readings. Try again.'));
        setErrorKey(key);
        setStatus('error');
      });
    return () => controller.abort();
  }, [requestKey, invalidUrlRange, page, urlFrom, urlTo, urlSlot]);

  const filtersActive = Boolean(urlFrom || urlTo || (urlSlot && isTimeSlot(urlSlot)));
  const appliedFilterCount = [urlFrom, urlTo, urlSlot && isTimeSlot(urlSlot) ? urlSlot : ''].filter(
    Boolean,
  ).length;
  const appliedFilterSummary = [
    urlFrom && isCalendarDate(urlFrom)
      ? `From ${formatDisplayDate(urlFrom)}`
      : urlFrom
        ? `From ${urlFrom}`
        : '',
    urlTo && isCalendarDate(urlTo) ? `To ${formatDisplayDate(urlTo)}` : urlTo ? `To ${urlTo}` : '',
    urlSlot && isTimeSlot(urlSlot) ? SLOT_LABELS[urlSlot] : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const filtersExpanded = filtersOpen || Boolean(filterError) || invalidUrlRange;
  const returnTo = `/readings${search}`;
  const stale = result !== null && resultKey !== requestKey;
  const failed = status === 'error' && errorKey === requestKey;
  const loading = !invalidUrlRange && !failed && resultKey !== requestKey && result === null;
  const listReady = !invalidUrlRange && !failed && result !== null && (status === 'ready' || stale);

  function applyFilters() {
    const nextError =
      (draft.from !== '' && !isCalendarDate(draft.from)) ||
      (draft.to !== '' && !isCalendarDate(draft.to))
        ? MESSAGES.dateInvalid
        : draft.from && draft.to && draft.from > draft.to
          ? MESSAGES.invalidRange
          : null;
    if (nextError) {
      setFilterError(nextError);
      setFiltersOpen(true);
      return;
    }
    setFilterError(null);
    navigate(buildQuery(draft, 1));
  }

  function clearFilters() {
    setDraft({ from: '', to: '', timeSlot: '' });
    setFilterError(null);
    navigate('/readings');
  }

  async function confirmDelete() {
    if (!pendingDelete || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteReading(pendingDelete.id);
      setPendingDelete(null);
      announce('Reading deleted.');
      refresh();
    } catch (reason) {
      setDeleteError(userMessage(reason, 'Couldn’t delete the reading. Try again.'));
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  const groups: Array<{ date: string; items: Reading[] }> = [];
  if (result) {
    for (const item of result.items) {
      const last = groups.at(-1);
      if (last && last.date === item.readingDate) {
        last.items.push(item);
      } else {
        groups.push({ date: item.readingDate, items: [item] });
      }
    }
  }

  const firstItem = result && result.items.length > 0 ? (result.page - 1) * result.pageSize + 1 : 0;
  const lastItem = result ? firstItem + result.items.length - 1 : 0;

  function actions(reading: Reading) {
    return (
      <div className="row-actions">
        <a
          className="button button-tertiary row-action"
          href={editReadingHref(reading.id, returnTo)}
          aria-label={`Edit ${SLOT_LABELS[reading.timeSlot]} reading on ${formatDisplayDate(reading.readingDate)}`}
          onClick={(event) => {
            event.preventDefault();
            navigate(editReadingHref(reading.id, returnTo));
          }}
        >
          <PencilIcon size={16} />
          <span>Edit</span>
        </a>
        <button
          type="button"
          className="button button-tertiary row-action danger-text"
          aria-label={`Delete ${SLOT_LABELS[reading.timeSlot]} reading on ${formatDisplayDate(reading.readingDate)}`}
          onClick={() => {
            setDeleteError(null);
            setPendingDelete(reading);
          }}
        >
          <TrashIcon size={16} />
          <span>Delete</span>
        </button>
      </div>
    );
  }

  return (
    <main className="page readings-page">
      <header className="page-header">
        <h1>Readings</h1>
        {listReady && result && result.totalItems === 0 && !filtersActive ? null : (
          <a
            className="button button-primary"
            href={addReadingHref({ returnTo })}
            onClick={(event) => {
              event.preventDefault();
              navigate(addReadingHref({ returnTo }));
            }}
          >
            <PlusIcon size={18} />
            Add reading
          </a>
        )}
      </header>

      {mobileLayout ? (
        <div className="filters-toggle-row">
          <button
            type="button"
            className={
              filtersActive
                ? 'button button-secondary filters-toggle has-filters'
                : 'button button-secondary filters-toggle'
            }
            aria-expanded={filtersExpanded}
            aria-controls={filtersPanelId}
            onClick={() => setFiltersOpen((value) => !value)}
          >
            <FilterIcon size={16} />
            <span>Filters</span>
            {appliedFilterCount > 0 ? (
              <span className="filters-count" aria-label={`${appliedFilterCount} applied`}>
                {appliedFilterCount}
              </span>
            ) : null}
            <ChevronDownIcon size={16} className="filters-chevron" />
          </button>
          {filtersActive && !filtersExpanded ? (
            <p className="filters-summary">{appliedFilterSummary}</p>
          ) : null}
        </div>
      ) : null}

      <form
        id={filtersPanelId}
        className={mobileLayout && !filtersExpanded ? 'filters is-collapsed' : 'filters'}
        aria-label="Reading filters"
        hidden={mobileLayout && !filtersExpanded}
        onSubmit={(event) => {
          event.preventDefault();
          applyFilters();
          if (mobileLayout) setFiltersOpen(false);
        }}
      >
        <div className="field filter-field">
          <label htmlFor="filter-from">From</label>
          <input
            id="filter-from"
            type="date"
            value={draft.from}
            max={today}
            aria-invalid={filterError ? true : undefined}
            aria-describedby={filterError ? 'filter-error' : undefined}
            onChange={(event) => setDraft((current) => ({ ...current, from: event.target.value }))}
          />
        </div>
        <div className="field filter-field">
          <label htmlFor="filter-to">To</label>
          <input
            id="filter-to"
            type="date"
            value={draft.to}
            max={today}
            aria-invalid={filterError ? true : undefined}
            aria-describedby={filterError ? 'filter-error' : undefined}
            onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))}
          />
        </div>
        <Select<TimeSlot | ''>
          id="filter-slot"
          className="filter-field"
          label="Time slot"
          value={draft.timeSlot}
          options={[
            { value: '', label: 'All slots' },
            ...TIME_SLOTS.map((slot) => ({
              value: slot,
              label: SLOT_LABELS[slot],
              icon: <SlotIcon slot={slot} size={16} />,
            })),
          ]}
          onChange={(value) => {
            setDraft((current) => ({
              ...current,
              timeSlot: value,
            }));
          }}
        />
        <div className="filter-actions">
          <button type="submit" className="button button-secondary">
            Apply filters
          </button>
          {filtersActive || draft.from || draft.to || draft.timeSlot ? (
            <button type="button" className="button button-tertiary" onClick={clearFilters}>
              Clear filters
            </button>
          ) : null}
        </div>
        {filterError || invalidUrlRange ? (
          <p className="field-error filter-error" id="filter-error" role="alert">
            {filterError ??
              (urlFrom && urlTo && urlFrom > urlTo
                ? MESSAGES.invalidRange
                : urlSlot !== null && !isTimeSlot(urlSlot)
                  ? MESSAGES.slotInvalid
                  : MESSAGES.dateInvalid)}
          </p>
        ) : null}
      </form>

      <section
        className={stale && !failed ? 'history-region is-updating' : 'history-region'}
        aria-labelledby="history-heading"
        aria-busy={stale && !failed}
      >
        <h2 id="history-heading" className="visually-hidden">
          Reading history
        </h2>
        {loading ? <Skeleton rows={6} label="Loading readings" /> : null}
        {failed ? (
          <ErrorState
            title="Couldn’t load your readings"
            message={error}
            onRetry={() => setAttempt((value) => value + 1)}
          />
        ) : null}
        {listReady && result && result.totalItems === 0 ? (
          filtersActive ? (
            <EmptyState
              kind="filtered"
              title="No matching readings"
              message="Try a different date range."
              action={
                <button type="button" className="button button-secondary" onClick={clearFilters}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              kind="first"
              title="No readings yet"
              message="Add your first glucose reading."
              action={
                <a
                  className="button button-primary"
                  href={addReadingHref({ returnTo })}
                  onClick={(event) => {
                    event.preventDefault();
                    navigate(addReadingHref({ returnTo }));
                  }}
                >
                  <PlusIcon size={18} />
                  Add reading
                </a>
              }
            />
          )
        ) : null}

        {listReady && result && result.items.length > 0 ? (
          <>
            {stale ? (
              <p className="updating-note" role="status">
                Updating readings…
              </p>
            ) : null}
            <div className="readings-table-wrap">
              <table className="readings-table">
                <caption className="visually-hidden">Reading history</caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Time slot</th>
                    <th scope="col" className="numeric-cell">
                      Value
                    </th>
                    <th scope="col" className="actions-cell">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((reading) => (
                    <tr key={reading.id}>
                      <td>
                        <time dateTime={reading.readingDate}>
                          {formatDisplayDate(reading.readingDate)}
                        </time>
                      </td>
                      <td>{SLOT_LABELS[reading.timeSlot]}</td>
                      <td className="numeric-cell">
                        <span className="numeric">{reading.glucoseMgDl}</span>
                        <span className="unit">{'\u00a0'}mg/dL</span>
                      </td>
                      <td className="actions-cell">{actions(reading)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="readings-mobile-list">
              {groups.map((group) => (
                <section
                  key={group.date}
                  className="mobile-date-group"
                  aria-label={formatDisplayDate(group.date)}
                >
                  <h3>
                    <time dateTime={group.date}>{formatDisplayDate(group.date)}</time>
                  </h3>
                  <ul>
                    {group.items.map((reading) => (
                      <li key={reading.id}>
                        <div className="mobile-reading-main">
                          <span className="mobile-reading-icon" aria-hidden="true">
                            <SlotIcon slot={reading.timeSlot} size={18} />
                          </span>
                          <span className="mobile-reading-slot">
                            {SLOT_LABELS[reading.timeSlot]}
                          </span>
                          <span className="mobile-reading-value">
                            <span className="numeric">{reading.glucoseMgDl}</span>
                            <span className="unit">{'\u00a0'}mg/dL</span>
                          </span>
                          {mobileLayout ? (
                            <ReadingActionsMenu
                              reading={reading}
                              returnTo={returnTo}
                              open={mobileLayout && openActionsId === reading.id}
                              onOpenChange={(next) =>
                                setOpenActionsId((current) =>
                                  next ? reading.id : current === reading.id ? null : current,
                                )
                              }
                              onDelete={(target) => {
                                setDeleteError(null);
                                setPendingDelete(target);
                              }}
                            />
                          ) : (
                            actions(reading)
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <div className="pagination-summary">
              Showing {firstItem}–{lastItem} of {result.totalItems}{' '}
              {result.totalItems === 1 ? 'reading' : 'readings'}
            </div>
            {result.totalPages > 1 ? (
              <nav className="pagination" aria-label="Reading history pages">
                <button
                  type="button"
                  className="button button-secondary pagination-button"
                  aria-label="Previous page"
                  disabled={result.page <= 1 || stale}
                  onClick={() => navigate(buildQuery(filters, result.page - 1))}
                >
                  Previous
                </button>
                <span className="pagination-mobile" aria-current="page">
                  Page {result.page} of {result.totalPages}
                </span>
                <ol className="pagination-pages">
                  {pageItems(result.page, result.totalPages).map((item, index) =>
                    item === 'gap' ? (
                      <li key={`gap-${index}`} aria-hidden="true" className="pagination-gap">
                        …
                      </li>
                    ) : (
                      <li key={item}>
                        <button
                          type="button"
                          className={
                            item === result.page ? 'page-number is-current' : 'page-number'
                          }
                          aria-label={`Page ${item}`}
                          aria-current={item === result.page ? 'page' : undefined}
                          disabled={stale}
                          onClick={() => navigate(buildQuery(filters, item))}
                        >
                          {item}
                        </button>
                      </li>
                    ),
                  )}
                </ol>
                <button
                  type="button"
                  className="button button-secondary pagination-button"
                  aria-label="Next page"
                  disabled={result.page >= result.totalPages || stale}
                  onClick={() => navigate(buildQuery(filters, result.page + 1))}
                >
                  Next
                </button>
              </nav>
            ) : null}
          </>
        ) : null}
      </section>

      <Dialog
        open={pendingDelete !== null}
        labelledBy={deleteTitleId}
        describedBy={deleteDescriptionId}
        onRequestClose={() => {
          if (!deleting) setPendingDelete(null);
        }}
        className="confirm-dialog"
      >
        <h2 id={deleteTitleId}>Delete this reading?</h2>
        <p id={deleteDescriptionId}>
          {pendingDelete
            ? `${formatDisplayDate(pendingDelete.readingDate)}, ${SLOT_LABELS[pendingDelete.timeSlot]}, ${pendingDelete.glucoseMgDl} mg/dL. This cannot be undone.`
            : 'This cannot be undone.'}
        </p>
        {deleteError ? (
          <p className="form-error" role="alert">
            {deleteError}
          </p>
        ) : null}
        <div className="form-actions">
          <button
            type="button"
            className="button button-secondary"
            disabled={deleting}
            onClick={() => setPendingDelete(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button button-danger"
            disabled={deleting}
            onClick={() => void confirmDelete()}
          >
            {deleting ? 'Deleting…' : 'Delete reading'}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
