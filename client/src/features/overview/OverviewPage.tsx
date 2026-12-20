import { useEffect, useState } from 'react';
import { fetchDailyReport, isAbortError, userMessage } from '../../lib/api';
import { formatDisplayDate, kolkataToday } from '../../lib/dates';
import { navigate } from '../../lib/navigation';
import { SLOT_LABELS, TIME_SLOTS, type DailyReport, type Reading } from '../../lib/types';
import { useDataRevision } from '../../app/dataRevisionContext';
import { ChevronRightIcon, PencilIcon, PlusIcon, SlotIcon } from '../../components/icons';
import { ErrorState, Skeleton } from '../../components/states';
import { addReadingHref, editReadingHref } from '../readings/readingLinks';

function summaryMetric(value: number | string | null) {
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

export function OverviewPage() {
  const { revision } = useDataRevision();
  const today = kolkataToday();
  const [report, setReport] = useState<DailyReport | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('Couldn’t load your readings. Try again.');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchDailyReport(today, controller.signal)
      .then((daily) => {
        if (controller.signal.aborted) return;
        setReport(daily);
        setStatus('ready');
      })
      .catch((reason: unknown) => {
        if (isAbortError(reason) || controller.signal.aborted) return;
        setError(userMessage(reason, 'Couldn’t load your readings. Try again.'));
        setStatus('error');
      });
    return () => controller.abort();
  }, [today, revision, attempt]);

  const bySlot = new Map<string, Reading>();
  if (report) {
    for (const item of report.items) {
      bySlot.set(item.timeSlot, item);
    }
  }
  const recorded = report?.count ?? 0;
  const complete = recorded === 4;
  const returnTo = '/';

  return (
    <main className="page overview-page">
      <header className="page-header">
        <div>
          <h1>Overview</h1>
          <p className="page-date">
            <time dateTime={today}>{formatDisplayDate(today)}</time>
          </p>
        </div>
        {status === 'ready' && report && report.count === 0 ? null : (
          <a
            className="button button-primary"
            href={addReadingHref({ date: today, returnTo })}
            onClick={(event) => {
              event.preventDefault();
              navigate(addReadingHref({ date: today, returnTo }));
            }}
          >
            <PlusIcon size={18} />
            Add reading
          </a>
        )}
      </header>

      {status === 'loading' ? <Skeleton rows={4} label="Loading today’s readings" /> : null}
      {status === 'error' ? (
        <ErrorState
          title="Couldn’t load your readings"
          message={error}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      ) : null}

      {status === 'ready' && report ? (
        <div className="overview-layout">
          <section className="today-section overview-card" aria-labelledby="today-heading">
            <div className="overview-card-header">
              <div className="section-header">
                <h2 id="today-heading">Today’s readings</h2>
                <p className="progress-text" aria-live="polite">
                  {complete ? '4 of 4 recorded' : `${recorded} of 4 readings recorded`}
                </p>
              </div>
              <div className="progress-track" aria-hidden="true">
                <span style={{ width: `${(recorded / 4) * 100}%` }} />
              </div>
            </div>
            <ul className="slot-list">
              {TIME_SLOTS.map((slot) => {
                const reading = bySlot.get(slot);
                return (
                  <li key={slot} className={reading ? 'slot-row is-recorded' : 'slot-row'}>
                    <span className="slot-row-icon">
                      <SlotIcon slot={slot} size={18} />
                    </span>
                    <span className="slot-row-label">{SLOT_LABELS[slot]}</span>
                    {reading ? (
                      <>
                        <span className="slot-row-value">
                          <span className="numeric">{reading.glucoseMgDl}</span>
                          <span className="unit">{'\u00a0'}mg/dL</span>
                        </span>
                        <a
                          className="text-link row-action"
                          href={editReadingHref(reading.id, returnTo)}
                          aria-label={`Edit ${SLOT_LABELS[slot]} reading, ${reading.glucoseMgDl} mg/dL`}
                          onClick={(event) => {
                            event.preventDefault();
                            navigate(editReadingHref(reading.id, returnTo));
                          }}
                        >
                          <PencilIcon size={15} />
                          Edit
                        </a>
                      </>
                    ) : (
                      <>
                        <span className="slot-row-value is-empty">
                          <span className="visually-hidden">Not recorded</span>
                        </span>
                        <a
                          className="text-link row-action"
                          href={addReadingHref({ date: today, slot, returnTo })}
                          aria-label={`Add ${SLOT_LABELS[slot]} reading`}
                          onClick={(event) => {
                            event.preventDefault();
                            navigate(addReadingHref({ date: today, slot, returnTo }));
                          }}
                        >
                          <PlusIcon size={15} />
                          Add
                        </a>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="summary-panel" aria-labelledby="summary-heading">
            <div className="section-header">
              <h2 id="summary-heading">Today’s summary</h2>
              <p>
                {report.count} {report.count === 1 ? 'reading' : 'readings'}
              </p>
            </div>
            <dl className="summary-metrics">
              <div className="summary-average">
                <dt>Average</dt>
                <dd>{summaryMetric(report.average)}</dd>
              </div>
              <div className="summary-secondary">
                <div>
                  <dt>Highest</dt>
                  <dd>{summaryMetric(report.highest)}</dd>
                </div>
                <div>
                  <dt>Lowest</dt>
                  <dd>{summaryMetric(report.lowest)}</dd>
                </div>
              </div>
            </dl>
            {report.count === 0 ? (
              <p className="summary-empty">No readings recorded today.</p>
            ) : null}
            <div className="summary-actions">
              <a
                href="/reports"
                className="text-link summary-report-link"
                onClick={(event) => {
                  event.preventDefault();
                  navigate('/reports');
                }}
              >
                View reports
                <ChevronRightIcon size={15} />
              </a>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
