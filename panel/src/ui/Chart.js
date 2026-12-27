import { useEffect, useRef, useState } from 'react';
import { num } from './format';

const HEIGHT = 200;
const TOP = 10;
const BASE = 172;
const LEFT = 44;
const LABEL = 78; // the room one label under the chart needs

/** A round step that gives a scale at most five lines. */
export const scaleOf = (most) => {
  if (!(most > 0)) return { step: 1, top: 1 };
  const rough = most / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough);
  return { step, top: Math.ceil(most / step - 1e-9) * step };
};

const useWidth = () => {
  const box = useRef();
  const [width, setWidth] = useState(720);
  useEffect(() => {
    if (!window.ResizeObserver) return undefined;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width || 720));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return [box, width];
};

/**
 * One measure over time, from left to right in every language. `series` are `{ name, color }`;
 * `rows` are `{ label, title, values }`, a value for each series. Bars stand on each other; with
 * `line` the one series is a line.
 */
const Chart = ({ label, series, rows, line }) => {
  const [box, width] = useWidth();
  const sum = ({ values }) => values.reduce((all, value) => all + value, 0);
  const { step, top } = scaleOf(Math.max(...rows.map(sum), 0));
  const decimals = Math.max(0, Math.min(3, -Math.floor(Math.log10(step) + 1e-9)));
  const lines = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const y = (value) => BASE - (value / top) * (BASE - TOP);
  const slot = (width - LEFT) / Math.max(1, rows.length);
  const middle = (i) => LEFT + slot * (i + 0.5);
  const bar = Math.max(1, Math.min(24, slot * 0.7));
  const every = Math.max(1, Math.ceil(LABEL / slot));

  return (
    <div ref={box} className="chart-box">
      {series.length > 1 && (
        <p className="legend">
          {series.map(({ name, color }) => (
            <span key={name}>
              <i style={{ background: color }} />
              {name}
            </span>
          ))}
        </p>
      )}
      <svg
        className="chart"
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-label={label}
      >
        {lines.map((value) => (
          <g key={value}>
            <line x1={LEFT} x2={width} y1={y(value)} y2={y(value)} stroke="#dcdcd7" />
            <text x={LEFT - 8} y={y(value) + 4} textAnchor="end">
              {num(value, decimals)}
            </text>
          </g>
        ))}
        {line && (
          <polyline
            pathLength="1"
            fill="none"
            stroke={series[0].color}
            strokeWidth="2"
            points={rows.map((row, i) => `${middle(i)},${y(sum(row))}`).join(' ')}
          />
        )}
        {rows.map((row, i) => {
          let from = 0;
          return (
            <g key={i} className="hit" style={{ animationDelay: `${i * 12}ms` }}>
              <title>{row.title}</title>
              <rect x={middle(i) - slot / 2} y={0} width={slot} height={BASE} fill="transparent" />
              {!line &&
                row.values.map((value, part) => {
                  const bottom = y(from) - (from > 0 ? 2 : 0);
                  from += value;
                  return (
                    <rect
                      key={series[part].name}
                      x={middle(i) - bar / 2}
                      y={Math.min(y(from), bottom)}
                      width={bar}
                      height={Math.max(0, bottom - y(from))}
                      fill={series[part].color}
                    />
                  );
                })}
            </g>
          );
        })}
        {rows.map(
          (row, i) =>
            i % every === 0 &&
            middle(i) + LABEL / 2 <= width + slot && (
              <text key={i} x={middle(i)} y={HEIGHT - 8} textAnchor="middle">
                {row.label}
              </text>
            )
        )}
      </svg>
    </div>
  );
};

export default Chart;
