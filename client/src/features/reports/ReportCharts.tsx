import { useLayoutEffect, useRef, useState } from 'react';
import { formatDisplayDate } from '../../lib/dates';
import { SLOT_LABELS, TIME_SLOTS, type Reading, type TimeSlot } from '../../lib/types';

const AXIS_STEPS = [100, 200, 300, 400, 500, 600];

function axisMaximum(values: number[]): number {
  const highest = Math.max(0, ...values);
  return AXIS_STEPS.find((step) => step >= highest) ?? 600;
}

function slotOrder(slot: TimeSlot): number {
  return TIME_SLOTS.indexOf(slot);
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function shortDate(date: string): string {
  return formatDisplayDate(date).replace(/ \d{4}$/, '');
}

const MARKERS: Record<TimeSlot, 'circle' | 'square' | 'diamond' | 'triangle'> = {
  morning_fasting: 'circle',
  after_breakfast: 'square',
  after_lunch: 'diamond',
  after_dinner: 'triangle',
};

function Marker({ slot, x, y }: { slot: TimeSlot; x: number; y: number }) {
  const shape = MARKERS[slot];
  const className = `chart-point chart-point-${slot}`;
  if (shape === 'square') {
    return <rect className={className} x={x - 4} y={y - 4} width={8} height={8} rx={1} />;
  }
  if (shape === 'diamond') {
    return (
      <polygon
        className={className}
        points={`${x},${y - 5.5} ${x + 5.5},${y} ${x},${y + 5.5} ${x - 5.5},${y}`}
      />
    );
  }
  if (shape === 'triangle') {
    return (
      <polygon
        className={className}
        points={`${x},${y - 5.5} ${x + 5},${y + 4} ${x - 5},${y + 4}`}
      />
    );
  }
  return <circle className={className} cx={x} cy={y} r={4.5} />;
}

export function DailyBarChart({ items }: { items: Reading[] }) {
  const bySlot = new Map(items.map((item) => [item.timeSlot, item]));
  const maximum = axisMaximum(items.map((item) => item.glucoseMgDl));
  const width = 520;
  const height = 300;
  const left = 48;
  const right = 16;
  const top = 28;
  const bottom = 62;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const band = plotWidth / TIME_SLOTS.length;
  const ticks = [0, maximum / 2, maximum];
  const y = (value: number) => top + plotHeight - (value / maximum) * plotHeight;

  return (
    <figure className="report-chart" aria-labelledby="daily-chart-title">
      <figcaption id="daily-chart-title" className="chart-caption">
        <span>Recorded values by time slot</span>
        <span className="chart-unit">mg/dL</span>
      </figcaption>
      <svg
        className="chart-svg chart-svg-daily"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Daily glucose values in mg/dL. ${TIME_SLOTS.map((slot) => {
          const reading = bySlot.get(slot);
          return `${SLOT_LABELS[slot]}: ${reading ? `${reading.glucoseMgDl} mg/dL` : 'not recorded'}`;
        }).join('. ')}.`}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className="chart-gridline"
              x1={left}
              x2={width - right}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text className="chart-axis-label" x={left - 8} y={y(tick) + 4} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {TIME_SLOTS.map((slot, index) => {
          const reading = bySlot.get(slot);
          const center = left + band * index + band / 2;
          const barWidth = Math.min(56, band * 0.5);
          return (
            <g key={slot}>
              {reading ? (
                <>
                  <rect
                    className="chart-bar"
                    x={center - barWidth / 2}
                    y={y(reading.glucoseMgDl)}
                    width={barWidth}
                    height={Math.max(0, y(0) - y(reading.glucoseMgDl))}
                    rx={3}
                  >
                    <title>{`${SLOT_LABELS[slot]}: ${reading.glucoseMgDl} mg/dL`}</title>
                  </rect>
                  <text
                    className="chart-value"
                    x={center}
                    y={y(reading.glucoseMgDl) - 7}
                    textAnchor="middle"
                  >
                    {reading.glucoseMgDl}
                  </text>
                </>
              ) : (
                <text className="chart-missing" x={center} y={y(0) - 8} textAnchor="middle">
                  Not recorded
                </text>
              )}
              <text
                className="chart-axis-label chart-slot-label"
                x={center}
                y={height - bottom + 24}
                textAnchor="middle"
              >
                <tspan className="chart-label-full" x={center}>
                  {SLOT_LABELS[slot]}
                </tspan>
                <tspan className="chart-label-line" x={center}>
                  {slot === 'morning_fasting' ? 'Morning' : 'After'}
                </tspan>
                <tspan className="chart-label-line" x={center} dy="1.2em">
                  {slot === 'morning_fasting'
                    ? '(fasting)'
                    : SLOT_LABELS[slot].replace(/^After /, '')}
                </tspan>
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function PeriodScatterChart({
  from,
  to,
  items,
}: {
  from: string;
  to: string;
  items: Reading[];
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [measuredWidth, setMeasuredWidth] = useState(0);
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const update = () => {
      const next = Math.round(svg.getBoundingClientRect().width);
      if (next > 0) setMeasuredWidth((current) => (current === next ? current : next));
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  const maximum = axisMaximum(items.map((item) => item.glucoseMgDl));
  const width = measuredWidth > 0 ? measuredWidth : 720;
  const height = 250;
  const left = 44;
  const right = 16;
  const top = 24;
  const bottom = 44;
  const plotWidth = Math.max(1, width - left - right);
  const plotHeight = height - top - bottom;
  const singleDay = from === to;
  const span = Math.max(1, daysBetween(from, to));
  const ticks = [0, maximum / 2, maximum];
  const y = (value: number) => top + plotHeight - (value / maximum) * plotHeight;
  const x = (date: string) =>
    singleDay ? left + plotWidth / 2 : left + (daysBetween(from, date) / span) * plotWidth;
  const recordedDays = new Set(items.map((item) => item.readingDate)).size;
  const labelWidth = 52;
  const labelsThatFit = Math.max(2, Math.floor(plotWidth / (labelWidth + 16)) + 1);
  const labelCount = Math.max(2, Math.min(6, span + 1, labelsThatFit));
  const labels = [
    ...new Set(
      Array.from({ length: labelCount }, (_, index) =>
        addDays(from, Math.round((span * index) / Math.max(1, labelCount - 1))),
      ),
    ),
  ];
  const ordered = [...items].sort(
    (a, b) =>
      a.readingDate.localeCompare(b.readingDate) || slotOrder(a.timeSlot) - slotOrder(b.timeSlot),
  );

  return (
    <figure className="report-chart" aria-labelledby="period-chart-title">
      <figcaption id="period-chart-title" className="chart-caption">
        <span>Recorded values over the period</span>
        <span className="chart-unit">mg/dL</span>
      </figcaption>
      <svg
        ref={svgRef}
        className="chart-svg chart-svg-period"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby="period-chart-description"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className="chart-gridline"
              x1={left}
              x2={width - right}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text className="chart-axis-label" x={left - 8} y={y(tick) + 4} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {(singleDay ? [from] : labels).map((date) => (
          <text
            key={date}
            className="chart-axis-label"
            x={singleDay ? left + plotWidth / 2 : x(date)}
            y={height - bottom + 24}
            textAnchor={
              singleDay
                ? 'middle'
                : date === labels[0]
                  ? 'start'
                  : date === labels[labels.length - 1]
                    ? 'end'
                    : 'middle'
            }
          >
            {shortDate(date)}
          </text>
        ))}
        {ordered.map((item) => (
          <g key={item.id}>
            <Marker slot={item.timeSlot} x={x(item.readingDate)} y={y(item.glucoseMgDl)} />
            <title>{`${formatDisplayDate(item.readingDate)}, ${SLOT_LABELS[item.timeSlot]}: ${item.glucoseMgDl} mg/dL`}</title>
          </g>
        ))}
      </svg>
      {recordedDays === 1 && !singleDay ? (
        <p className="chart-note">Readings recorded on 1 day</p>
      ) : null}
      <ul className="chart-legend" aria-label="Time slots">
        {TIME_SLOTS.map((slot) => (
          <li key={slot}>
            <svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true">
              <Marker slot={slot} x={0} y={0} />
            </svg>
            <span>{SLOT_LABELS[slot]}</span>
          </li>
        ))}
      </ul>
      <p id="period-chart-description" className="visually-hidden">
        {`Recorded glucose values from ${formatDisplayDate(from)} to ${formatDisplayDate(to)}, in mg/dL. ${ordered
          .map(
            (item) =>
              `${formatDisplayDate(item.readingDate)}, ${SLOT_LABELS[item.timeSlot]}: ${item.glucoseMgDl} mg/dL`,
          )
          .join('. ')}. Dates without a point have no recorded reading.`}
      </p>
    </figure>
  );
}
