import { useEffect, useState, type KeyboardEvent } from 'react';
import {
  fetchDailyReport,
  fetchRangeReport,
  isAbortError,
  userMessage,
  ApiError,
} from '../../lib/api';
import {
  formatDisplayDate,
  formatDisplayRange,
  isCalendarDate,
  kolkataToday,
} from '../../lib/dates';
import { navigate, useLocation } from '../../lib/navigation';
import {
  SLOT_LABELS,
  TIME_SLOTS,
  type DailyReport,
  type RangeReport,
  type ReportType,
} from '../../lib/types';
import { MESSAGES } from '../../lib/validation';
import { useDataRevision } from '../../app/dataRevisionContext';
import { PlusIcon, SlotIcon } from '../../components/icons';
import { EmptyState, ErrorState, Skeleton } from '../../components/states';
import { addReadingHref } from '../readings/readingLinks';
import { DailyBarChart, PeriodScatterChart } from './ReportCharts';

const REPORT_TYPES: Array<{ id: ReportType; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'month-to-date', label: 'Month to date' },
  { id: 'monthly', label: 'Previous month' },
];

type LoadedReport = { kind: 'daily'; report: DailyReport } | { kind: 'range'; report: RangeReport };

function parseType(value: string | null): ReportType {
  if (value === 'month-to-date' || value === 'monthly' || value === 'daily') return value;
  return 'daily';
}

function reportUrl(type: ReportType, date: string): string {
  const params = new URLSearchParams();
  if (type !== 'daily') params.set('type', type);
  params.set('date', date);
  return `/reports?${params.toString()}`;
}

function emptyReportTitle(type: ReportType): string {
  if (type === 'daily') return 'No readings for this day';
  if (type === 'month-to-date') return 'No readings so far this month';
  return 'No readings for the previous month';
}

function emptyReportReadingDate(
  type: ReportType,
  date: string,
  loaded: LoadedReport | null,
  today: string,
): string | undefined {
  if (!isCalendarDate(date) || date > today) return undefined;
  if (type === 'monthly') {
    if (loaded?.kind === 'range' && isCalendarDate(loaded.report.to) && loaded.report.to <= today) {
      return loaded.report.to;
    }
    return undefined;
  }
  return date;
}

function metric(value: number | string | null) {
  if (value === null) {
    return (
      <>
        <span aria-hidden="true">—</span>
        <span className="visually-hidden">No value</span>
      </>
    );
  }
  return (
    <>
      <span className="numeric">{value}</span>
      <span className="unit">{'\u00a0'}mg/dL</span>
    </>
  );
}

export function ReportsPage({ searchOverride }: { searchOverride?: string } = {}) {
  const location = useLocation();
  const search = searchOverride ?? location.search;
  const params = new URLSearchParams(search);
  const today = kolkataToday();
  const type = parseType(params.get('type'));
  const dateParam = params.get('date');
  const date = dateParam ?? today;
  const { revision } = useDataRevision();
  const [loaded, setLoaded] = useState<LoadedReport | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorKey, setErrorKey] = useState('');
  const [error, setError] = useState('Couldn’t load this report. Try again.');
  const [attempt, setAttempt] = useState(0);
  const [dateError, setDateError] = useState<string | null>(null);
  const returnTo = `/reports${search}`;

  const invalidDate = !isCalendarDate(date)
    ? MESSAGES.dateInvalid
    : date > today
      ? MESSAGES.dateFuture
      : null;
  const requestKey = `${type}|${date}|${revision}|${attempt}`;

  useEffect(() => {
    if (invalidDate) {
      return;
    }
    const controller = new AbortController();
    const key = requestKey;

    const request =
      type === 'daily'
        ? fetchDailyReport(date, controller.signal).then((report): LoadedReport => ({
            kind: 'daily',
            report,
          }))
        : fetchRangeReport(type, date, controller.signal).then((report): LoadedReport => ({
            kind: 'range',
            report,
          }));

    request
      .then((result) => {
        if (controller.signal.aborted) return;
        setLoaded(result);
        setLoadedKey(key);
        setStatus('ready');
      })
      .catch((reason: unknown) => {
        if (isAbortError(reason) || controller.signal.aborted) return;
        if (reason instanceof ApiError && reason.status === 400) {
          setDateError(reason.message);
        }
        setError(userMessage(reason, 'Couldn’t load this report. Try again.'));
        setErrorKey(key);
        setStatus('error');
      });

    return () => controller.abort();
  }, [requestKey, invalidDate, type, date]);

  function changeType(next: ReportType) {
    setDateError(null);
    navigate(reportUrl(next, date), { replace: true });
  }

  function onTypeKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = REPORT_TYPES.findIndex((item) => item.id === type);
    let nextIndex: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % REPORT_TYPES.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + REPORT_TYPES.length) % REPORT_TYPES.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = REPORT_TYPES.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const next = REPORT_TYPES[nextIndex];
    if (!next) return;
    changeType(next.id);
    requestAnimationFrame(() => {
      document.getElementById(`report-type-${next.id}`)?.focus();
    });
  }

  function changeDate(next: string) {
    setDateError(null);
    if (next === '') {
      setDateError(MESSAGES.dateInvalid);
      return;
    }
    navigate(reportUrl(type, next), { replace: true });
  }

  const currentMatches =
    loaded !== null &&
    loadedKey === requestKey &&
    ((type === 'daily' && loaded.kind === 'daily') ||
      (type !== 'daily' && loaded.kind === 'range'));
  const failed = status === 'error' && errorKey === requestKey;
  const showLoading = !invalidDate && !failed && !currentMatches;
  const statistics = loaded && currentMatches ? loaded.report : null;
  const rangeText =
    loaded && currentMatches
      ? loaded.kind === 'daily'
        ? formatDisplayDate(loaded.report.date)
        : formatDisplayRange(loaded.report.from, loaded.report.to)
      : null;

  const dailyItems = loaded?.kind === 'daily' && currentMatches ? loaded.report.items : [];

  return (
    <main className="page reports-page">
      <header className="page-header">
        <h1>Reports</h1>
      </header>

      <div className="report-controls">
        <div className="segmented" role="group" aria-label="Report type" onKeyDown={onTypeKeyDown}>
          {REPORT_TYPES.map((item) => (
            <button
              key={item.id}
              id={`report-type-${item.id}`}
              type="button"
              className={type === item.id ? 'segment is-selected' : 'segment'}
              aria-pressed={type === item.id}
              onClick={() => changeType(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="field report-date">
          <label htmlFor="report-date">Date</label>
          <input
            id="report-date"
            type="date"
            value={isCalendarDate(date) ? date : ''}
            max={today}
            min="0100-01-01"
            aria-invalid={invalidDate || dateError ? true : undefined}
            aria-describedby={invalidDate || dateError ? 'report-date-error' : undefined}
            onChange={(event) => changeDate(event.target.value)}
          />
          {invalidDate || dateError ? (
            <p className="field-error" id="report-date-error" role="alert">
              {invalidDate ?? dateError}
            </p>
          ) : null}
        </div>
      </div>

      <section className="report-region" aria-labelledby="report-range" aria-busy={showLoading}>
        <h2 id="report-range" className="report-range">
          {rangeText ? `Showing ${rangeText}` : 'Report results'}
        </h2>
        {type === 'monthly' ? (
          <p className="supporting">Full calendar month before the selected date.</p>
        ) : null}

        {invalidDate ? null : showLoading && !currentMatches ? (
          <Skeleton rows={3} label="Loading report" />
        ) : null}

        {!invalidDate && failed ? (
          <ErrorState
            title="Couldn’t load this report"
            message={error}
            onRetry={() => setAttempt((value) => value + 1)}
          />
        ) : null}

        {!invalidDate && status === 'ready' && currentMatches && statistics ? (
          statistics.count === 0 ? (
            <EmptyState
              kind="report"
              compact
              className="report-empty-state"
              title={emptyReportTitle(type)}
              message={
                type === 'daily'
                  ? 'Add a reading for this day, or choose another date.'
                  : 'Choose another date, or add a reading within this period.'
              }
              action={
                <>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => document.getElementById('report-date')?.focus()}
                  >
                    Change date
                  </button>
                  <a
                    className="button button-tertiary"
                    href={addReadingHref({
                      date: emptyReportReadingDate(type, date, loaded, today),
                      returnTo,
                    })}
                    onClick={(event) => {
                      event.preventDefault();
                      navigate(
                        addReadingHref({
                          date: emptyReportReadingDate(type, date, loaded, today),
                          returnTo,
                        }),
                      );
                    }}
                  >
                    <PlusIcon size={18} />
                    Add reading
                  </a>
                </>
              }
            />
          ) : (
            <>
              <dl className="metric-grid report-metrics">
                <div className="metric">
                  <dt>Highest</dt>
                  <dd>{metric(statistics.highest)}</dd>
                </div>
                <div className="metric">
                  <dt>Lowest</dt>
                  <dd>{metric(statistics.lowest)}</dd>
                </div>
                <div className="metric">
                  <dt>Average</dt>
                  <dd>{metric(statistics.average)}</dd>
                </div>
                <div className="metric metric-count">
                  <dt>Readings</dt>
                  <dd>
                    <span className="numeric">{statistics.count}</span>
                  </dd>
                </div>
              </dl>

              {type !== 'daily' && loaded?.kind === 'range' ? (
                <section className="period-chart" aria-label="Recorded values over the period">
                  <PeriodScatterChart
                    from={loaded.report.from}
                    to={loaded.report.to}
                    items={loaded.report.items}
                  />
                </section>
              ) : null}

              {type === 'daily' && loaded?.kind === 'daily' ? (
                <div className="daily-report-layout">
                  <section className="daily-chart-panel" aria-label="Daily glucose chart">
                    <DailyBarChart items={dailyItems} />
                  </section>
                  <section
                    className="daily-details daily-details-card"
                    aria-labelledby="daily-slots-heading"
                  >
                    <h3 id="daily-slots-heading">Readings for this day</h3>
                    <ul className="slot-list">
                      {TIME_SLOTS.map((slot) => {
                        const reading = dailyItems.find((item) => item.timeSlot === slot);
                        return (
                          <li key={slot} className={reading ? 'slot-row is-recorded' : 'slot-row'}>
                            <span className="slot-row-icon">
                              <SlotIcon slot={slot} size={18} />
                            </span>
                            <span className="slot-row-label">{SLOT_LABELS[slot]}</span>
                            <span
                              className={reading ? 'slot-row-value' : 'slot-row-value is-empty'}
                            >
                              {reading ? (
                                <>
                                  <span className="numeric">{reading.glucoseMgDl}</span>
                                  <span className="unit">{'\u00a0'}mg/dL</span>
                                </>
                              ) : (
                                'Not recorded'
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                </div>
              ) : null}
            </>
          )
        ) : null}
      </section>
    </main>
  );
}
